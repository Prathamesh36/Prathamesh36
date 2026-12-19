import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const CONFIG_PATH = resolve(__dirname, "config.json");
const OUT_PATH = resolve(__dirname, "data", "github.json");
const GRAPHQL_ENDPOINT = "https://api.github.com/graphql";

const token = process.env.GITHUB_TOKEN?.trim();
if (!token) {
  console.log("No GITHUB_TOKEN set; skipping GitHub API fetch and leaving sample fallback in place.");
  process.exit(0);
}

const config = JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
const login = config.username;
const excludedLanguages = new Set(
  (config.excludedLanguages ?? []).map((name) => String(name).trim().toLowerCase())
);

async function graphql(query, variables = {}) {
  const res = await fetch(GRAPHQL_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": `${login}-profile-cards`,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body.slice(0, 400)}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

const CORE_QUERY = `
  query CoreProfile($login: String!) {
    user(login: $login) {
      login
      name
      followers {
        totalCount
      }
      pullRequests(states: [OPEN, CLOSED, MERGED]) {
        totalCount
      }
      issues(states: [OPEN, CLOSED]) {
        totalCount
      }
      contributionsCollection {
        contributionYears
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalRepositoryContributions
        contributionCalendar {
          totalContributions
          weeks {
            firstDay
            contributionDays {
              date
              contributionCount
              contributionLevel
              weekday
            }
          }
        }
      }
    }
  }
`;

const REPOS_QUERY = `
  query PublicRepos($login: String!, $cursor: String) {
    user(login: $login) {
      repositories(
        first: 100
        after: $cursor
        ownerAffiliations: OWNER
        isFork: false
        privacy: PUBLIC
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          stargazerCount
          primaryLanguage {
            name
            color
          }
          languages(first: 15, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

async function fetchYearlyCommits(years) {
  if (!years.length) return 0;
  const fields = years
    .map((year) => {
      const from = `${year}-01-01T00:00:00Z`;
      const to = `${year}-12-31T23:59:59Z`;
      return `y${year}: contributionsCollection(from: "${from}", to: "${to}") { totalCommitContributions }`;
    })
    .join("\n      ");

  const query = `
    query YearlyCommits($login: String!) {
      user(login: $login) {
        ${fields}
      }
    }
  `;

  const data = await graphql(query, { login });
  let total = 0;
  for (const year of years) {
    total += data.user[`y${year}`]?.totalCommitContributions ?? 0;
  }
  return total;
}

async function fetchAllRepos() {
  const nodes = [];
  let cursor = null;
  let totalCount = 0;

  while (true) {
    const data = await graphql(REPOS_QUERY, { login, cursor });
    const connection = data.user.repositories;
    totalCount = connection.totalCount;
    nodes.push(...connection.nodes);
    if (!connection.pageInfo.hasNextPage) break;
    cursor = connection.pageInfo.endCursor;
  }

  return { totalCount, nodes };
}

function computeStreaks(days) {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let longest = { length: 0, start: null, end: null };
  let runLen = 0;
  let runStart = null;

  for (const day of sorted) {
    if (day.contributionCount > 0) {
      if (runLen === 0) runStart = day.date;
      runLen += 1;
      if (runLen >= longest.length) {
        longest = { length: runLen, start: runStart, end: day.date };
      }
    } else {
      runLen = 0;
      runStart = null;
    }
  }

  // Current streak: walk backwards from the latest day. If today has 0 commits,
  // allow the streak ending yesterday so it doesn't drop to 0 every morning.
  let currentLen = 0;
  let currentEnd = null;
  let currentStart = null;
  let idx = sorted.length - 1;
  if (idx >= 0 && sorted[idx].contributionCount === 0) {
    idx -= 1;
  }
  while (idx >= 0 && sorted[idx].contributionCount > 0) {
    if (currentLen === 0) currentEnd = sorted[idx].date;
    currentStart = sorted[idx].date;
    currentLen += 1;
    idx -= 1;
  }

  return {
    current: { length: currentLen, start: currentStart, end: currentEnd },
    longest,
  };
}

async function main() {
  console.log(`Fetching public GitHub data for ${login}...`);
  const core = await graphql(CORE_QUERY, { login });
  const user = core.user;
  if (!user) {
    throw new Error(`GitHub user "${login}" not found.`);
  }

  const contrib = user.contributionsCollection;
  const years = contrib.contributionYears ?? [];
  const [totalCommits, repoResult] = await Promise.all([
    fetchYearlyCommits(years),
    fetchAllRepos(),
  ]);

  let totalStars = 0;
  const languageMap = new Map();
  const repoLanguages = {};

  for (const repo of repoResult.nodes) {
    totalStars += repo.stargazerCount ?? 0;
    if (repo.primaryLanguage?.name) {
      repoLanguages[repo.name] = repo.primaryLanguage;
    }
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node.name;
      if (excludedLanguages.has(name.toLowerCase())) continue;
      const existing = languageMap.get(name) ?? {
        name,
        color: edge.node.color ?? null,
        size: 0,
      };
      existing.size += edge.size;
      if (!existing.color && edge.node.color) existing.color = edge.node.color;
      languageMap.set(name, existing);
    }
  }

  const languages = [...languageMap.values()].sort((a, b) => b.size - a.size);
  const calendar = contrib.contributionCalendar;
  const allDays = calendar.weeks.flatMap((week) => week.contributionDays);
  const streaks = computeStreaks(allDays);

  const payload = {
    source: "github-graphql",
    fetchedAt: new Date().toISOString(),
    login: user.login,
    stats: {
      commits: Math.max(totalCommits, contrib.totalCommitContributions ?? 0),
      commitsLastYear: contrib.totalCommitContributions ?? 0,
      pullRequests: user.pullRequests?.totalCount ?? contrib.totalPullRequestContributions ?? 0,
      issues: user.issues?.totalCount ?? contrib.totalIssueContributions ?? 0,
      stars: totalStars,
      repos: repoResult.totalCount,
      followers: user.followers?.totalCount ?? 0,
    },
    languages,
    repoLanguages,
    calendar: {
      totalContributions: calendar.totalContributions,
      weeks: calendar.weeks,
    },
    streaks,
  };

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(
    `Saved GitHub data to ${relative(ROOT, OUT_PATH)}: ${payload.stats.commits} commits, ${payload.stats.repos} repos, ${payload.stats.stars} stars, ${payload.calendar.totalContributions} contributions.`
  );
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
