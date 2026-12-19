import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as simpleIcons from "simple-icons";
import subsetFont from "subset-font";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const CONFIG_PATH = resolve(__dirname, "config.json");
const DATA_PATH = resolve(__dirname, "data", "github.json");
const CARDS_DIR = resolve(__dirname, "cards");
const README_PATH = resolve(ROOT, "README.md");

const FONT_400_PATH = resolve(
  ROOT,
  "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2"
);
const FONT_700_PATH = resolve(
  ROOT,
  "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2"
);

const FONT_400_BUF = readFileSync(FONT_400_PATH);
const FONT_700_BUF = readFileSync(FONT_700_PATH);
const fontCache = new Map();

const config = JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
const excludedLanguages = new Set(
  (config.excludedLanguages ?? []).map((name) => String(name).trim().toLowerCase())
);

// Standard GitHub language colors for the small project language square indicator.
const LANGUAGE_COLORS = {
  Java: "#B07219",
  JavaScript: "#F1E05A",
  TypeScript: "#3178C6",
  Python: "#3572A5",
  HTML: "#E34C26",
  CSS: "#663399",
  SCSS: "#C6538C",
  Shell: "#89E051",
  Dockerfile: "#384D54",
  SQL: "#E38C00",
  Go: "#00ADD8",
  Rust: "#DEA584",
  Kotlin: "#A97BFF",
  C: "#555555",
  "C++": "#F34B7D",
};

// Simple crisp 24x24 line icons when simple-icons doesn't ship a logo.
const LINE_ICONS = {
  "spring-ai": `
    <path d="M12 3.2l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4L6 9.2l4.4-1.6L12 3.2z" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M18.2 14.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z" fill="none" stroke="COLOR" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M5.4 15.8l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6.6-1.6z" fill="none" stroke="COLOR" stroke-width="1.4" stroke-linejoin="round"/>
  `,
  linkedin: `
    <rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="COLOR" stroke-width="1.8"/>
    <circle cx="8" cy="8.2" r="1.15" fill="COLOR"/>
    <path d="M8 11.2v5.8" fill="none" stroke="COLOR" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M12 17v-5.8M12 13.4c.7-1.5 1.8-2.2 3.1-2.2 1.6 0 2.4 1.1 2.4 2.8V17" fill="none" stroke="COLOR" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  mail: `
    <rect x="2.8" y="5" width="18.4" height="14" rx="2.6" fill="none" stroke="COLOR" stroke-width="1.8"/>
    <path d="M3.6 6.4l8.4 6.5 8.4-6.5" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  pin: `
    <rect x="6" y="3.5" width="12" height="12" rx="3.5" fill="none" stroke="COLOR" stroke-width="2"/>
    <rect x="10" y="7.5" width="4" height="4" rx="1" fill="COLOR"/>
    <path d="M12 15.5v5" fill="none" stroke="COLOR" stroke-width="2" stroke-linecap="round"/>
  `,
  repo: `
    <rect x="4" y="3" width="16" height="18" rx="2.8" fill="none" stroke="COLOR" stroke-width="1.9"/>
    <path d="M8 3v18M11 8h5M11 12h4" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round"/>
  `,
  arrow: `
    <path d="M7 17L17 7M9 7h8v8" fill="none" stroke="COLOR" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  `,
};

// Map simple-icons slugs cleanly from config.json icon names.
const SIMPLE_ICON_MAP = new Map();
for (const value of Object.values(simpleIcons)) {
  if (value && typeof value === "object" && value.slug && value.path) {
    SIMPLE_ICON_MAP.set(value.slug, value);
  }
}

// 5x7 crisp square-grid pixel font.
const PIXEL_FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "01010", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "11100"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "_": ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function fmt(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
}

function formatNumber(n) {
  return Number(n).toLocaleString("en-US");
}

function shortDate(iso) {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function fullDate(iso) {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function seededRandom(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shortHash(text) {
  return createHash("sha1").update(String(text)).digest("hex").slice(0, 7);
}

function wrapText(text, maxChars, maxLines = 3) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  let idx = 0;

  while (idx < words.length) {
    const word = words[idx];
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars) {
      line = candidate;
      idx += 1;
    } else if (lines.length < maxLines - 1) {
      if (line) {
        lines.push(line);
        line = "";
      } else {
        lines.push(`${word.slice(0, maxChars - 1)}…`);
        idx += 1;
      }
    } else {
      const rest = line ? `${line} ${word}` : word;
      lines.push(rest.length > maxChars ? `${rest.slice(0, maxChars - 1).trimEnd()}…` : rest);
      line = "";
      idx = words.length;
      break;
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
  }
  return lines;
}

function mixHex(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1).toUpperCase()}`;
}

function renderIcon(iconName, x, y, size, color) {
  const si = SIMPLE_ICON_MAP.get(iconName);
  if (si) {
    const scale = size / 24;
    return `<g transform="translate(${fmt(x)}, ${fmt(y)}) scale(${scale.toFixed(4)})"><path d="${si.path}" fill="${color}"/></g>`;
  }
  const line = LINE_ICONS[iconName];
  if (line) {
    const scale = size / 24;
    return `<g transform="translate(${fmt(x)}, ${fmt(y)}) scale(${scale.toFixed(4)})">${line.replaceAll("COLOR", color)}</g>`;
  }
  // Minimal square fallback if an unknown icon slug is added to config.json.
  return `<rect x="${fmt(x + 2)}" y="${fmt(y + 2)}" width="${fmt(size - 4)}" height="${fmt(size - 4)}" rx="4" fill="none" stroke="${color}" stroke-width="2"/>`;
}

// Track exact characters used per font weight so each card embeds the tiniest subsetted font.
class FontCollector {
  constructor() {
    this.byWeight = new Map([
      [400, new Set()],
      [700, new Set()],
    ]);
  }
  add(text, weight = 400) {
    const set = this.byWeight.get(weight >= 600 ? 700 : 400);
    for (const ch of String(text ?? "")) {
      if (ch !== "\n" && ch !== "\r") set.add(ch);
    }
    return text;
  }
  async toFontFaceCss() {
    const rules = [];
    for (const [weight, charsSet] of this.byWeight.entries()) {
      if (!charsSet.size) continue;
      // Sort characters deterministically so repeated renders produce byte-identical SVGs.
      const chars = [...charsSet].sort().join("");
      const key = `${weight}:${chars}`;
      let b64 = fontCache.get(key);
      if (!b64) {
        const srcBuf = weight === 700 ? FONT_700_BUF : FONT_400_BUF;
        const subset = await subsetFont(srcBuf, chars, { targetFormat: "woff2" });
        b64 = Buffer.from(subset).toString("base64");
        fontCache.set(key, b64);
      }
      rules.push(
        `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:${weight};font-display:block;src:url("data:font/woff2;base64,${b64}") format("woff2");}`
      );
    }
    return rules.join("\n");
  }
}

async function wrapSvg({ width, height, title, css, body, fonts, theme, borderDash = "" }) {
  const fontFace = await fonts.toFontFaceCss();
  const fullCss = `
${fontFace}
text{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}
${css}
@media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important;}}
`.trim();
  const dashAttr = borderDash ? ` stroke-dasharray="${borderDash}"` : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style><![CDATA[
${fullCss}
  ]]></style>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="14" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"${dashAttr}/>
${body}
</svg>
`;
}

function sampleDataBadge({ x, y, theme, fonts }) {
  const label = "SAMPLE DATA";
  fonts.add(label, 700);
  const w = 96;
  const h = 22;
  const tint = mixHex(theme.squares[1], theme.card, 0.45);
  return `<g>
    <rect x="${fmt(x - w)}" y="${fmt(y)}" width="${w}" height="${h}" rx="5" fill="${tint}" stroke="${theme.squares[2]}" stroke-width="1"/>
    <rect x="${fmt(x - w + 7)}" y="${fmt(y + 7)}" width="8" height="8" rx="2" fill="${theme.squares[3]}"/>
    <text x="${fmt(x - w + 20)}" y="${fmt(y + 14.5)}" font-size="9.5" font-weight="700" fill="${theme.text}" letter-spacing="0.4">${esc(label)}</text>
  </g>`;
}

function buildSampleData() {
  const rng = seededRandom(`${config.username}-sample-calendar-v1`);
  const end = new Date("2026-12-19T00:00:00Z");
  // Align start to the Sunday 52 full weeks earlier (53 columns).
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (52 * 7 + start.getUTCDay()));

  const weeks = [];
  const allDays = [];
  let totalContributions = 0;

  for (let w = 0; w < 53; w += 1) {
    const days = [];
    let firstDay = null;
    for (let d = 0; d < 7; d += 1) {
      const cur = new Date(start);
      cur.setUTCDate(start.getUTCDate() + w * 7 + d);
      if (cur > end) break;
      const iso = cur.toISOString().slice(0, 10);
      if (!firstDay) firstDay = iso;

      // Deterministic rhythmic activity pattern with a clear sample longest streak.
      const inLongest = w >= 28 && w <= 31 && !(w === 28 && d < 2) && !(w === 31 && d > 2);
      const inCurrent = w === 52 && d >= Math.max(0, end.getUTCDay() - 4);
      const roll = rng();
      let count = 0;
      if (inLongest) {
        count = 2 + Math.floor(rng() * 9);
      } else if (inCurrent) {
        count = 1 + Math.floor(rng() * 5);
      } else if (roll > 0.44) {
        count = roll > 0.9 ? 7 + Math.floor(rng() * 6) : roll > 0.72 ? 3 + Math.floor(rng() * 4) : 1 + Math.floor(rng() * 2);
      }

      let level = "NONE";
      if (count >= 9) level = "FOURTH_QUARTILE";
      else if (count >= 5) level = "THIRD_QUARTILE";
      else if (count >= 3) level = "SECOND_QUARTILE";
      else if (count >= 1) level = "FIRST_QUARTILE";

      const day = { date: iso, contributionCount: count, contributionLevel: level, weekday: d };
      days.push(day);
      allDays.push(day);
      totalContributions += count;
    }
    if (days.length) weeks.push({ firstDay, contributionDays: days });
  }

  let longest = { length: 0, start: null, end: null };
  let runLen = 0;
  let runStart = null;
  for (const day of allDays) {
    if (day.contributionCount > 0) {
      if (runLen === 0) runStart = day.date;
      runLen += 1;
      if (runLen >= longest.length) longest = { length: runLen, start: runStart, end: day.date };
    } else {
      runLen = 0;
      runStart = null;
    }
  }
  let currentLen = 0;
  let currentEnd = null;
  let currentStart = null;
  for (let i = allDays.length - 1; i >= 0; i -= 1) {
    if (allDays[i].contributionCount > 0) {
      if (currentLen === 0) currentEnd = allDays[i].date;
      currentStart = allDays[i].date;
      currentLen += 1;
    } else {
      break;
    }
  }

  return {
    source: "sample",
    isSample: true,
    login: config.username,
    stats: {
      commits: 420,
      commitsLastYear: totalContributions,
      pullRequests: 18,
      issues: 9,
      stars: 12,
      repos: 16,
      followers: 14,
    },
    languages: [
      { name: "Java", color: "#B07219", size: 52 },
      { name: "JavaScript", color: "#F1E05A", size: 24 },
      { name: "HTML", color: "#E34C26", size: 10 },
      { name: "CSS", color: "#663399", size: 7 },
      { name: "Dockerfile", color: "#384D54", size: 4 },
      { name: "Shell", color: "#89E051", size: 3 },
    ],
    repoLanguages: {},
    calendar: {
      totalContributions,
      weeks,
    },
    streaks: {
      current: { length: currentLen, start: currentStart, end: currentEnd },
      longest,
    },
  };
}

function loadGitHubData() {
  if (existsSync(DATA_PATH)) {
    const raw = JSON.parse(readFileSync(DATA_PATH, "utf8"));
    return { ...raw, isSample: false };
  }
  return buildSampleData();
}

// Crop portrait to face, remove uniform studio background via border BFS flood-fill,
// and quantize foreground luminance into 0..6 (0 = darkest shadow, 6 = brightest highlight).
async function buildPortraitGrid() {
  const avatarCfg = config.avatar;
  const imgPath = resolve(ROOT, avatarCfg.path);
  const gridSize = avatarCfg.gridSize ?? 40;
  const meta = await sharp(imgPath).metadata();
  const baseSide = Math.min(meta.width, meta.height);
  const cropSide = Math.max(1, Math.round(baseSide * (avatarCfg.crop?.size ?? 0.6)));
  const cropLeft = Math.max(
    0,
    Math.min(meta.width - cropSide, Math.round(meta.width * (avatarCfg.crop?.left ?? 0.2)))
  );
  const cropTop = Math.max(
    0,
    Math.min(meta.height - cropSide, Math.round(meta.height * (avatarCfg.crop?.top ?? 0.08)))
  );

  const { data, info } = await sharp(imgPath)
    .extract({ left: cropLeft, top: cropTop, width: cropSide, height: cropSide })
    .resize(gridSize, gridSize, { fit: "cover", kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.7 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const idxOf = (x, y) => (y * gridSize + x) * info.channels;

  // Sample top, upper-left, and upper-right border pixels for median background RGB.
  const samplesR = [];
  const samplesG = [];
  const samplesB = [];
  const sideLimit = Math.floor(gridSize * 0.7);
  for (let x = 0; x < gridSize; x += 1) {
    const i = idxOf(x, 0);
    samplesR.push(data[i]);
    samplesG.push(data[i + 1]);
    samplesB.push(data[i + 2]);
  }
  for (let y = 1; y < sideLimit; y += 1) {
    const li = idxOf(0, y);
    const ri = idxOf(gridSize - 1, y);
    samplesR.push(data[li], data[ri]);
    samplesG.push(data[li + 1], data[ri + 1]);
    samplesB.push(data[li + 2], data[ri + 2]);
  }
  const median = (arr) => {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  const bgR = median(samplesR);
  const bgG = median(samplesG);
  const bgB = median(samplesB);
  const threshold = avatarCfg.bgThreshold ?? 32;

  const isBgLike = (x, y) => {
    const i = idxOf(x, y);
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    return dist <= threshold && chroma <= 24;
  };

  // Flood fill from top and upper-side borders so uniform grey studio backdrop becomes empty squares.
  const isBg = new Uint8Array(gridSize * gridSize);
  const queue = [];
  const trySeed = (x, y) => {
    const k = y * gridSize + x;
    if (isBg[k] || !isBgLike(x, y)) return;
    isBg[k] = 1;
    queue.push(k);
  };
  for (let x = 0; x < gridSize; x += 1) trySeed(x, 0);
  for (let y = 1; y < sideLimit; y += 1) {
    trySeed(0, y);
    trySeed(gridSize - 1, y);
  }
  let head = 0;
  while (head < queue.length) {
    const k = queue[head++];
    const x = k % gridSize;
    const y = (k - x) / gridSize;
    if (x > 0) trySeed(x - 1, y);
    if (x < gridSize - 1) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y < gridSize - 1) trySeed(x, y + 1);
  }

  // Compute foreground perceptual luminance values and stretch using percentiles so all 7 shades shine.
  const lums = [];
  const fgLum = [];
  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const i = idxOf(x, y);
      const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      lums.push(lum);
      if (!isBg[y * gridSize + x]) fgLum.push(lum);
    }
  }
  fgLum.sort((a, b) => a - b);
  const lo = fgLum[Math.floor(fgLum.length * 0.04)] ?? 0;
  const hi = fgLum[Math.floor(fgLum.length * 0.97)] ?? 255;
  const span = Math.max(1, hi - lo);
  const contrast = avatarCfg.contrast ?? 1.15;

  const grid = [];
  for (let y = 0; y < gridSize; y += 1) {
    const row = [];
    for (let x = 0; x < gridSize; x += 1) {
      const k = y * gridSize + x;
      if (isBg[k]) {
        row.push(-1);
        continue;
      }
      let norm = (lums[k] - lo) / span;
      norm = Math.max(0, Math.min(1, (norm - 0.5) * contrast + 0.5));
      const level = Math.min(6, Math.max(0, Math.round(norm * 6)));
      row.push(level);
    }
    grid.push(row);
  }
  return { size: gridSize, grid };
}

function buildNameMatrix(name) {
  const clean = String(name).toUpperCase().trim();
  const glyphs = [...clean].map((ch) => PIXEL_FONT[ch] ?? PIXEL_FONT[" "]);
  const textCols = glyphs.length * 5 + Math.max(0, glyphs.length - 1);
  const padX = 2;
  const padY = 2;
  const cols = textCols + padX * 2;
  const rows = 7 + padY * 2;

  const isLetter = Array.from({ length: rows }, () => Array(cols).fill(false));
  let offsetX = padX;
  for (const glyph of glyphs) {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        if (glyph[r][c] === "1") {
          isLetter[r + padY][offsetX + c] = true;
        }
      }
    }
    offsetX += 6;
  }

  return { cols, rows, isLetter, textStartX: padX, textCols };
}

async function renderHeaderCard(mode, theme, portrait) {
  const W = 1280;
  const H = 420;
  const fonts = new FontCollector();
  const eyebrow = `${config.username.toLowerCase()} // profile`;
  const role = config.role;
  const location = config.location;
  const handle = `@${config.username}`;
  const legendLess = "Less";
  const legendMore = "More";

  fonts.add(eyebrow, 400);
  fonts.add(role, 700);
  fonts.add(location, 400);
  fonts.add(handle, 400);
  fonts.add(legendLess, 400);
  fonts.add(legendMore, 400);

  // 40x40 portrait on the left.
  const pSize = portrait.size;
  const pCell = 8.4;
  const pGap = 1.4;
  const pSq = pCell - pGap;
  const pTotal = pSize * pCell - pGap;
  const px0 = 44;
  const py0 = (H - pTotal) / 2;

  const portraitRects = [];
  for (let y = 0; y < pSize; y += 1) {
    for (let x = 0; x < pSize; x += 1) {
      const level = portrait.grid[y][x];
      let fill = theme.squares[0];
      if (level >= 0) {
        // Flip shade order between light and dark so hair/eyes and skin highlights always read as a face.
        fill = mode === "light" ? theme.portrait[6 - level] : theme.portrait[level];
      }
      const bucket = Math.min(19, Math.floor(((x + y) / ((pSize - 1) * 2)) * 20));
      portraitRects.push(
        `<rect class="p d${bucket}" x="${fmt(px0 + x * pCell)}" y="${fmt(py0 + y * pCell)}" width="${fmt(pSq)}" height="${fmt(pSq)}" rx="1.6" fill="${fill}"/>`
      );
    }
  }

  // Name in 5x7 pixel font on a random contribution graph on the right.
  const nameMat = buildNameMatrix(config.name);
  const availW = 804;
  const availH = 200;
  const nCell = Math.min(availW / nameMat.cols, availH / nameMat.rows);
  const nGap = Math.max(2.2, nCell * 0.19);
  const nSq = nCell - nGap;
  const nTotalW = nameMat.cols * nCell - nGap;
  const nTotalH = nameMat.rows * nCell - nGap;
  const nx0 = 430 + (availW - nTotalW) / 2;
  const ny0 = 84 + (availH - nTotalH) / 2;

  const rng = seededRandom(`${config.username}-header-grid-${config.name}`);
  const bgRects = [];
  const letterRects = [];
  const clipRects = [];

  for (let r = 0; r < nameMat.rows; r += 1) {
    for (let c = 0; c < nameMat.cols; c += 1) {
      const rx = nx0 + c * nCell;
      const ry = ny0 + r * nCell;
      const roll = rng();
      const bgLevel = roll > 0.9 ? 2 : roll > 0.62 ? 1 : 0;
      const bgFill = theme.squares[bgLevel];
      // Every cell renders a subtle random graph tile underneath.
      bgRects.push(
        `<rect x="${fmt(rx)}" y="${fmt(ry)}" width="${fmt(nSq)}" height="${fmt(nSq)}" rx="3.2" fill="${bgFill}"/>`
      );
      if (nameMat.isLetter[r][c]) {
        const colNorm = (c - nameMat.textStartX) / Math.max(1, nameMat.textCols - 1);
        const lBucket = Math.min(24, Math.max(0, Math.floor(colNorm * 24)));
        const fillShade = r % 2 === 0 ? theme.squares[3] : theme.squares[4];
        letterRects.push(
          `<rect class="n nb${lBucket}" x="${fmt(rx)}" y="${fmt(ry)}" width="${fmt(nSq)}" height="${fmt(nSq)}" rx="3.2" fill="${fillShade}"/>`
        );
        clipRects.push(
          `<rect x="${fmt(rx)}" y="${fmt(ry)}" width="${fmt(nSq)}" height="${fmt(nSq)}" rx="3.2"/>`
        );
      }
    }
  }

  // Delay classes for portrait (diagonal wave) and name letters (left-to-right).
  const delayCss = [];
  for (let i = 0; i < 20; i += 1) {
    delayCss.push(`.d${i}{animation-delay:${(i * 0.055).toFixed(3)}s}`);
  }
  for (let i = 0; i < 25; i += 1) {
    delayCss.push(`.nb${i}{animation-delay:${(i * 0.048).toFixed(3)}s}`);
  }

  const dur = 12;
  const gleamColor = mode === "dark" ? "#FFFFFF" : "#FFE6E3";
  const css = `
.p{transform-box:fill-box;transform-origin:center;animation:pop ${dur}s cubic-bezier(0.22,1,0.36,1) infinite;}
.n{transform-box:fill-box;transform-origin:center;animation:nameLit ${dur}s ease-in-out infinite;}
.gleam{opacity:0;animation:sweep ${dur}s ease-in-out infinite;}
${delayCss.join("")}
@keyframes pop{
  0%,58%{opacity:1;transform:scale(1);}
  65%,71%{opacity:0.1;transform:scale(0.22);}
  76%{opacity:1;transform:scale(1.06);}
  80%,100%{opacity:1;transform:scale(1);}
}
@keyframes nameLit{
  0%,58%{opacity:1;transform:scale(1);}
  64%,73%{opacity:0;transform:scale(0.25);}
  78%{opacity:1;transform:scale(1.08);}
  82%,100%{opacity:1;transform:scale(1);}
}
@keyframes sweep{
  0%,14%{transform:translateX(${fmt(-nTotalW * 0.45)}px) skewX(-16deg);opacity:0;}
  18%{opacity:0.55;}
  34%{opacity:0.55;}
  38%,100%{transform:translateX(${fmt(nTotalW * 1.25)}px) skewX(-16deg);opacity:0;}
}
`.trim();

  const legendX = 1102;
  const legendY = 352;
  const legendSquares = theme.squares
    .map(
      (c, i) =>
        `<rect x="${fmt(legendX + 34 + i * 13)}" y="${fmt(legendY - 9)}" width="10" height="10" rx="2.2" fill="${c}"/>`
    )
    .join("");

  const body = `
  <defs>
    <clipPath id="name-clip-${mode}">
      ${clipRects.join("")}
    </clipPath>
    <linearGradient id="gleam-grad-${mode}" x1="0%" y1="0%" x2="100%" y2="28%">
      <stop offset="0%" stop-color="${gleamColor}" stop-opacity="0"/>
      <stop offset="45%" stop-color="${gleamColor}" stop-opacity="0.72"/>
      <stop offset="55%" stop-color="${gleamColor}" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="${gleamColor}" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <!-- Left 40x40 portrait grid -->
  <g>
    ${portraitRects.join("")}
  </g>

  <!-- Right eyebrow -->
  <rect x="430" y="48" width="9" height="9" rx="2" fill="${theme.squares[3]}"/>
  <text x="447" y="56.5" font-size="12" font-weight="400" fill="${theme.secondary}" letter-spacing="0.6">${esc(eyebrow)}</text>

  <!-- Name pixel grid over contribution graph -->
  <g>
    ${bgRects.join("")}
    ${letterRects.join("")}
  </g>
  <g clip-path="url(#name-clip-${mode})">
    <rect class="gleam" opacity="0" x="${fmt(nx0)}" y="${fmt(ny0 - 20)}" width="130" height="${fmt(nTotalH + 40)}" fill="url(#gleam-grad-${mode})"/>
  </g>

  <!-- Subtle rule under name -->
  <rect x="430" y="302" width="804" height="1.2" fill="${theme.border}"/>

  <!-- Role and location -->
  <text x="430" y="330" font-size="16.5" font-weight="700" fill="${theme.text}">${esc(role)}</text>
  ${renderIcon("pin", 429, 344, 15, theme.squares[3])}
  <text x="450" y="356" font-size="13" font-weight="400" fill="${theme.secondary}">${esc(location)}  ·  ${esc(handle)}</text>

  <!-- Contribution scale legend -->
  <text x="${legendX}" y="${fmt(legendY)}" font-size="10.5" fill="${theme.secondary}">${esc(legendLess)}</text>
  ${legendSquares}
  <text x="${fmt(legendX + 104)}" y="${fmt(legendY)}" font-size="10.5" fill="${theme.secondary}">${esc(legendMore)}</text>
`;

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.name} — ${config.role} (${config.location})`,
    css,
    body,
    fonts,
    theme,
  });
}

async function renderAboutCard(mode, theme) {
  const W = 1280;
  const rowH = 54;
  const headerH = 48;
  const padB = 26;
  const items = config.about ?? [];
  const H = headerH + 22 + items.length * rowH + padB;
  const fonts = new FontCollector();

  const cmd = "git log --graph --oneline --decorate";
  const countLabel = `${items.length} commits`;
  const headTag = "(HEAD -> main)";
  fonts.add(cmd, 700);
  fonts.add(countLabel, 400);
  fonts.add(headTag, 700);

  const lineX = 56;
  const firstY = headerH + 46;
  const lastY = firstY + Math.max(0, items.length - 1) * rowH;
  const lineLen = Math.max(1, lastY - firstY);

  const rowMarkup = items.map((item, i) => {
    const hash = shortHash(item.message);
    const y = firstY + i * rowH;
    const isHead = i === 0;
    const dateStr = item.date ?? "";
    fonts.add(hash, 700);
    fonts.add(item.message, 400);
    fonts.add(dateStr, 400);

    const hashX = 92;
    const pillW = 114;
    const msgOffset = isHead ? pillW + 14 : 0;
    const headPill = isHead
      ? `<g class="row r${i}">
          <rect x="${hashX + 68}" y="${y - 12}" width="${pillW}" height="22" rx="5" fill="${mixHex(theme.squares[1], theme.card, 0.5)}" stroke="${theme.squares[3]}" stroke-width="1"/>
          <text x="${hashX + 68 + pillW / 2}" y="${y + 3}" font-size="11.5" font-weight="700" fill="${theme.squares[mode === "dark" ? 4 : 3]}" text-anchor="middle">${esc(headTag)}</text>
        </g>`
      : "";

    const halo = isHead
      ? `<rect class="node n${i}" x="${lineX - 10}" y="${y - 10}" width="20" height="20" rx="5" fill="none" stroke="${theme.squares[3]}" stroke-width="1.5" opacity="0.5"/>`
      : "";
    const nodeFill = isHead ? theme.squares[3] : theme.squares[2];
    const rowRule =
      i < items.length - 1
        ? `<line x1="${hashX}" y1="${y + 27}" x2="${W - 40}" y2="${y + 27}" stroke="${theme.border}" stroke-width="1" stroke-dasharray="3 5"/>`
        : "";

    return `
  ${rowRule}
  ${halo}
  <rect class="node n${i}" x="${lineX - 6}" y="${y - 6}" width="12" height="12" rx="2.5" fill="${nodeFill}"/>
  <text class="row r${i}" x="${hashX}" y="${y + 4.5}" font-size="13.5" font-weight="700" fill="${theme.squares[mode === "dark" ? 4 : 3]}">${esc(hash)}</text>
  ${headPill}
  <text class="row r${i}" x="${hashX + 68 + msgOffset}" y="${y + 4.5}" font-size="14.5" font-weight="400" fill="${theme.text}">${esc(item.message)}</text>
  <text class="row r${i}" x="${W - 42}" y="${y + 4.5}" font-size="12.5" font-weight="400" fill="${theme.secondary}" text-anchor="end">${esc(dateStr)}</text>
`;
  });

  const delayRules = items
    .map(
      (_, i) =>
        `.n${i},.r${i}{animation-delay:${(i * 0.24).toFixed(2)}s}`
    )
    .join("");

  const dur = 12;
  const css = `
.branch{stroke-dasharray:${lineLen};stroke-dashoffset:0;animation:drawLine ${dur}s ease-in-out infinite;}
.node{transform-box:fill-box;transform-origin:center;animation:nodePop ${dur}s cubic-bezier(0.22,1,0.36,1) infinite;}
.row{animation:rowIn ${dur}s ease-out infinite;}
${delayRules}
@keyframes drawLine{
  0%,62%{stroke-dashoffset:0;}
  68%,74%{stroke-dashoffset:${lineLen};}
  84%,100%{stroke-dashoffset:0;}
}
@keyframes nodePop{
  0%,60%{opacity:1;transform:scale(1);}
  65%,72%{opacity:0;transform:scale(0.15);}
  77%{opacity:1;transform:scale(1.18);}
  81%,100%{opacity:1;transform:scale(1);}
}
@keyframes rowIn{
  0%,60%{opacity:1;transform:translateX(0);}
  65%,72%{opacity:0;transform:translateX(-10px);}
  78%,100%{opacity:1;transform:translateX(0);}
}
`.trim();

  const sqDots = [theme.squares[4], theme.squares[3], theme.squares[2]]
    .map((c, i) => `<rect x="${30 + i * 16}" y="19" width="10" height="10" rx="2.5" fill="${c}"/>`)
    .join("");

  const body = `
  <!-- Terminal header strip -->
  ${sqDots}
  <text x="90" y="29" font-size="13" font-weight="700" fill="${theme.text}">${esc(cmd)}</text>
  <text x="${W - 42}" y="29" font-size="12" font-weight="400" fill="${theme.secondary}" text-anchor="end">${esc(countLabel)}</text>
  <line x1="0.75" y1="${headerH}" x2="${W - 0.75}" y2="${headerH}" stroke="${theme.border}" stroke-width="1.2"/>

  <!-- Branch line -->
  <line class="branch" x1="${lineX}" y1="${firstY}" x2="${lineX}" y2="${lastY}" stroke="${theme.squares[3]}" stroke-width="2.5" stroke-linecap="round"/>

  <!-- Commits -->
  ${rowMarkup.join("")}
`;

  return wrapSvg({
    width: W,
    height: H,
    title: `About ${config.name} — git log`,
    css,
    body,
    fonts,
    theme,
  });
}

async function renderStackCard(mode, theme) {
  const W = 1280;
  const cols = 8;
  const items = config.stack ?? [];
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const tileSize = 134;
  const gap = 18;
  const gridW = cols * tileSize + (cols - 1) * gap;
  const x0 = (W - gridW) / 2;
  const y0 = 68;
  const H = y0 + rows * tileSize + (rows - 1) * gap + 34;
  const fonts = new FontCollector();

  const heading = "STACK";
  const sub = `${items.length} tools · ${rows} × ${cols}`;
  fonts.add(heading, 700);
  fonts.add(sub, 400);

  const tileBg = mode === "light" ? mixHex(theme.squares[0], theme.card, 0.55) : mixHex(theme.squares[0], theme.card, 0.25);

  const tiles = items.map((item, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = x0 + c * (tileSize + gap);
    const y = y0 + r * (tileSize + gap);
    const labelLines = wrapText(item.name, 14, 2);
    for (const line of labelLines) fonts.add(line, 700);

    const iconSize = 38;
    const iconX = x + (tileSize - iconSize) / 2;
    const iconY = y + (labelLines.length === 2 ? 26 : 33);
    const labelBaseY = y + (labelLines.length === 2 ? 89 : 99);
    const labelSvg = labelLines
      .map(
        (line, li) =>
          `<text x="${fmt(x + tileSize / 2)}" y="${fmt(labelBaseY + li * 16)}" font-size="12.2" font-weight="700" fill="${theme.text}" text-anchor="middle">${esc(line)}</text>`
      )
      .join("");

    const pipColor = theme.squares[1 + ((r * 3 + c) % 4)];

    return `<g class="tile t${idx}">
      <rect x="${fmt(x)}" y="${fmt(y)}" width="${tileSize}" height="${tileSize}" rx="12" fill="${tileBg}" stroke="${theme.border}" stroke-width="1.3"/>
      <rect x="${fmt(x + tileSize - 17)}" y="${fmt(y + 10)}" width="7" height="7" rx="1.8" fill="${pipColor}"/>
      ${renderIcon(item.icon, iconX, iconY, iconSize, theme.text)}
      ${labelSvg}
    </g>`;
  });

  const delayRules = items
    .map((_, idx) => `.t${idx}{animation-delay:${(idx * 0.085).toFixed(3)}s}`)
    .join("");

  const dur = 13;
  const css = `
.tile{transform-box:fill-box;transform-origin:center;animation:flipTile ${dur}s cubic-bezier(0.22,1,0.36,1) infinite;}
${delayRules}
@keyframes flipTile{
  0%,56%{opacity:1;transform:scaleX(1);}
  61%,68%{opacity:0.08;transform:scaleX(0.06);}
  73%{opacity:1;transform:scaleX(1.04);}
  76%,100%{opacity:1;transform:scaleX(1);}
}
`.trim();

  const body = `
  <rect x="${x0}" y="29" width="12" height="12" rx="2.8" fill="${theme.squares[3]}"/>
  <text x="${x0 + 20}" y="40" font-size="14" font-weight="700" fill="${theme.text}" letter-spacing="1.2">${esc(heading)}</text>
  <text x="${W - x0}" y="40" font-size="12" font-weight="400" fill="${theme.secondary}" text-anchor="end">${esc(sub)}</text>
  ${tiles.join("\n  ")}
`;

  return wrapSvg({
    width: W,
    height: H,
    title: `Tech Stack — ${items.map((i) => i.name).join(", ")}`,
    css,
    body,
    fonts,
    theme,
  });
}

async function renderStatsCard(mode, theme, data) {
  const W = 630;
  const H = 350;
  const fonts = new FontCollector();
  const heading = "STATS";
  const caption = data.isSample ? "Log scale · sample placeholder values" : "Log scale · public GitHub totals";
  fonts.add(heading, 700);
  fonts.add(caption, 400);

  const metrics = [
    { label: "Commits", value: data.stats.commits },
    { label: "PRs", value: data.stats.pullRequests },
    { label: "Issues", value: data.stats.issues },
    { label: "Stars", value: data.stats.stars },
    { label: "Repos", value: data.stats.repos },
  ];

  const maxBlocks = 10;
  const blockW = 70;
  const blockH = 14;
  const blockGap = 4;
  const colGap = 36;
  const totalW = metrics.length * blockW + (metrics.length - 1) * colGap;
  const x0 = (W - totalW) / 2;
  const baseBottomY = 274;
  const maxVal = Math.max(...metrics.map((m) => m.value), 10);

  const towers = [];
  const delayRules = [];
  let blockSeq = 0;

  metrics.forEach((m, ci) => {
    const x = x0 + ci * (blockW + colGap);
    const valStr = formatNumber(m.value);
    fonts.add(valStr, 700);
    fonts.add(m.label, 400);

    const filledCount =
      m.value <= 0
        ? 0
        : Math.max(
            1,
            Math.min(maxBlocks, Math.round((Math.log10(m.value + 1) / Math.log10(maxVal + 1)) * maxBlocks))
          );

    // Subtle empty slot only when a metric is 0 so the zero tower remains anchored.
    if (filledCount === 0) {
      const y = baseBottomY - blockH;
      towers.push(
        `<rect x="${fmt(x)}" y="${fmt(y)}" width="${blockW}" height="${blockH}" rx="3.2" fill="none" stroke="${theme.border}" stroke-width="1.2" stroke-dasharray="4 3"/>`
      );
    }

    // Draw active stacked blocks dropping in from above.
    for (let bi = 0; bi < filledCount; bi += 1) {
      const y = baseBottomY - (bi + 1) * blockH - bi * blockGap;
      const shadeIdx = Math.min(4, Math.max(1, 1 + Math.floor((bi / Math.max(1, maxBlocks - 1)) * 3.99)));
      const cls = `b${blockSeq}`;
      delayRules.push(`.${cls}{animation-delay:${(ci * 0.14 + bi * 0.045).toFixed(3)}s}`);
      towers.push(
        `<rect class="blk ${cls}" x="${fmt(x)}" y="${fmt(y)}" width="${blockW}" height="${blockH}" rx="3.2" fill="${theme.squares[shadeIdx]}"/>`
      );
      blockSeq += 1;
    }

    // Numeric value sits cleanly on top of the tower.
    const numY =
      filledCount > 0
        ? baseBottomY - filledCount * (blockH + blockGap) - 8
        : baseBottomY - 8;
    towers.push(
      `<text class="val v${ci}" x="${fmt(x + blockW / 2)}" y="${fmt(numY)}" font-size="15.5" font-weight="700" fill="${theme.text}" text-anchor="middle">${esc(valStr)}</text>`
    );
    towers.push(
      `<text x="${fmt(x + blockW / 2)}" y="${baseBottomY + 24}" font-size="12" font-weight="400" fill="${theme.secondary}" text-anchor="middle">${esc(m.label)}</text>`
    );
    delayRules.push(`.v${ci}{animation-delay:${(ci * 0.14 + 0.36).toFixed(3)}s}`);
  });

  const dur = 11;
  const css = `
.blk{animation:dropIn ${dur}s cubic-bezier(0.22,1,0.36,1) infinite;}
.val{animation:valPop ${dur}s ease-out infinite;}
${delayRules.join("")}
@keyframes dropIn{
  0%,58%{opacity:1;transform:translateY(0);}
  64%,71%{opacity:0;transform:translateY(-28px);}
  77%{opacity:1;transform:translateY(2px);}
  80%,100%{opacity:1;transform:translateY(0);}
}
@keyframes valPop{
  0%,58%{opacity:1;transform:translateY(0);}
  64%,73%{opacity:0;transform:translateY(-6px);}
  79%,100%{opacity:1;transform:translateY(0);}
}
`.trim();

  const badge = data.isSample ? sampleDataBadge({ x: W - 28, y: 24, theme, fonts }) : "";
  const body = `
  <rect x="28" y="29" width="12" height="12" rx="2.8" fill="${theme.squares[3]}"/>
  <text x="48" y="40" font-size="14" font-weight="700" fill="${theme.text}" letter-spacing="1.2">${esc(heading)}</text>
  ${badge}
  ${towers.join("\n  ")}
  <line x1="28" y1="${baseBottomY + 5}" x2="${W - 28}" y2="${baseBottomY + 5}" stroke="${theme.border}" stroke-width="1.2"/>
  <text x="28" y="${H - 20}" font-size="10.5" fill="${theme.secondary}">${esc(caption)}</text>
`;

  return wrapSvg({
    width: W,
    height: H,
    title: `GitHub Stats${data.isSample ? " (Sample data)" : ""}`,
    css,
    body,
    fonts,
    theme,
  });
}

// Allocate top languages (+ Other) to exactly 100 integer squares via largest remainder.
function allocate100Squares(languages) {
  const valid = (languages ?? [])
    .filter((l) => l.size > 0 && !excludedLanguages.has(String(l.name).trim().toLowerCase()))
    .sort((a, b) => b.size - a.size);
  const total = valid.reduce((acc, l) => acc + l.size, 0);
  if (!total) return [];

  const maxSlices = 4;
  const top = valid.slice(0, maxSlices);
  const restSize = valid.slice(maxSlices).reduce((acc, l) => acc + l.size, 0);
  const entries = restSize > 0 ? [...top, { name: "Other", size: restSize }] : top;

  const exact = entries.map((e) => {
    const raw = (e.size / total) * 100;
    const base = Math.floor(raw);
    return { ...e, raw, count: base, frac: raw - base };
  });

  let remaining = 100 - exact.reduce((acc, e) => acc + e.count, 0);
  const byFrac = [...exact].sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < remaining; i += 1) {
    byFrac[i % byFrac.length].count += 1;
  }
  return exact.filter((e) => e.count > 0);
}

async function renderLanguagesCard(mode, theme, data) {
  const W = 630;
  const H = 350;
  const fonts = new FontCollector();
  const heading = "LANGUAGES";
  const caption = data.isSample ? "1 square = 1% · sample breakdown" : "1 square = 1% · by repository bytes";
  fonts.add(heading, 700);
  fonts.add(caption, 400);

  const slices = allocate100Squares(data.languages);
  // Harmonious distinct shades drawn directly from the theme's square palette + neutral Other tone.
  const sliceColors =
    mode === "light"
      ? [
          theme.squares[4], // #9A0B10
          theme.squares[3], // #E1141A
          theme.squares[2], // #F08A80
          theme.squares[1], // #F7C6BF
          "#C9B2AC",
        ]
      : [
          theme.squares[4], // #FF5A5E
          theme.squares[3], // #E1141A
          theme.squares[2], // #9A1218
          theme.squares[1], // #5A0D12
          "#4A3434",
        ];

  const cells = [];
  slices.forEach((slice, si) => {
    const color = slice.name === "Other" ? sliceColors[4] : sliceColors[si % sliceColors.length];
    for (let k = 0; k < slice.count; k += 1) {
      cells.push({ color, sliceIndex: si });
    }
  });

  const sqSize = 20;
  const gap = 4;
  const x0 = 32;
  const y0 = 76;
  const rects = [];
  for (let i = 0; i < 100; i += 1) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const fill = cells[i]?.color ?? theme.squares[0];
    const bucket = Math.min(24, Math.floor(i / 4));
    rects.push(
      `<rect class="sq s${bucket}" x="${fmt(x0 + c * (sqSize + gap))}" y="${fmt(y0 + r * (sqSize + gap))}" width="${sqSize}" height="${sqSize}" rx="4" fill="${fill}"/>`
    );
  }

  // Right legend
  const legX = 310;
  const legW = W - legX - 32;
  const rowStep = 44;
  const legY0 = 90;
  const legendItems = slices.map((slice, si) => {
    const color = slice.name === "Other" ? sliceColors[4] : sliceColors[si % sliceColors.length];
    const y = legY0 + si * rowStep;
    const pctStr = `${slice.count}%`;
    const displayName = slice.name.length > 16 ? `${slice.name.slice(0, 15)}…` : slice.name;
    fonts.add(displayName, 700);
    fonts.add(pctStr, 700);
    const barW = Math.max(4, Math.round((slice.count / 100) * legW));

    return `<g class="leg l${si}">
      <rect x="${legX}" y="${y - 11}" width="13" height="13" rx="3" fill="${color}"/>
      <text x="${legX + 22}" y="${y}" font-size="13.5" font-weight="700" fill="${theme.text}">${esc(displayName)}</text>
      <text x="${legX + legW}" y="${y}" font-size="13.5" font-weight="700" fill="${theme.secondary}" text-anchor="end">${esc(pctStr)}</text>
      <rect x="${legX}" y="${y + 10}" width="${legW}" height="5" rx="2.5" fill="${theme.squares[0]}"/>
      <rect x="${legX}" y="${y + 10}" width="${barW}" height="5" rx="2.5" fill="${color}"/>
    </g>`;
  });

  const delayRules = [];
  for (let i = 0; i < 25; i += 1) {
    delayRules.push(`.s${i}{animation-delay:${(i * 0.048).toFixed(3)}s}`);
  }
  for (let i = 0; i < slices.length; i += 1) {
    delayRules.push(`.l${i}{animation-delay:${(i * 0.14).toFixed(3)}s}`);
  }

  const dur = 12;
  const css = `
.sq{transform-box:fill-box;transform-origin:center;animation:cellPop ${dur}s cubic-bezier(0.22,1,0.36,1) infinite;}
.leg{animation:legFade ${dur}s ease-out infinite;}
${delayRules.join("")}
@keyframes cellPop{
  0%,58%{opacity:1;transform:scale(1);}
  63%,70%{opacity:0.08;transform:scale(0.18);}
  75%{opacity:1;transform:scale(1.08);}
  79%,100%{opacity:1;transform:scale(1);}
}
@keyframes legFade{
  0%,58%{opacity:1;transform:translateX(0);}
  64%,72%{opacity:0;transform:translateX(8px);}
  79%,100%{opacity:1;transform:translateX(0);}
}
`.trim();

  const badge = data.isSample ? sampleDataBadge({ x: W - 28, y: 24, theme, fonts }) : "";
  const body = `
  <rect x="28" y="29" width="12" height="12" rx="2.8" fill="${theme.squares[3]}"/>
  <text x="48" y="40" font-size="14" font-weight="700" fill="${theme.text}" letter-spacing="1.2">${esc(heading)}</text>
  ${badge}
  ${rects.join("\n  ")}
  ${legendItems.join("\n  ")}
  <text x="28" y="${H - 20}" font-size="10.5" fill="${theme.secondary}">${esc(caption)}</text>
`;

  return wrapSvg({
    width: W,
    height: H,
    title: `Top Languages${data.isSample ? " (Sample data)" : ""}`,
    css,
    body,
    fonts,
    theme,
  });
}

function levelIndex(levelStr) {
  switch (levelStr) {
    case "FOURTH_QUARTILE":
      return 4;
    case "THIRD_QUARTILE":
      return 3;
    case "SECOND_QUARTILE":
      return 2;
    case "FIRST_QUARTILE":
      return 1;
    default:
      return 0;
  }
}

async function renderStreakCard(mode, theme, data) {
  const W = 1280;
  const H = 300;
  const fonts = new FontCollector();

  const heading = "STREAK & CONTRIBUTIONS";
  fonts.add(heading, 700);
  fonts.add("MonWedFri", 400);
  fonts.add("LessMore", 400);
  fonts.add("Longest streak", 400);

  const weeks = data.calendar?.weeks ?? [];
  const allDays = weeks.flatMap((w) => w.contributionDays);
  const firstIso = allDays[0]?.date;
  const lastIso = allDays[allDays.length - 1]?.date;
  const yearRange = firstIso && lastIso ? `${fullDate(firstIso)} — ${fullDate(lastIso)}` : "";
  fonts.add(yearRange, 400);

  const cell = 15.1;
  const gap = 2.8;
  const sq = cell - gap;
  const gx = 68;
  const gy = 98;

  // Month labels above columns where month changes.
  const monthLabels = [];
  let prevMonth = -1;
  weeks.forEach((week, wi) => {
    const sampleDay = week.contributionDays[0];
    if (!sampleDay) return;
    const d = new Date(`${sampleDay.date}T00:00:00Z`);
    const m = d.getUTCMonth();
    if (m !== prevMonth) {
      prevMonth = m;
      // Avoid crowding at the far left/right edge.
      if (wi < weeks.length - 1) {
        const label = d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
        fonts.add(label, 400);
        monthLabels.push(
          `<text x="${fmt(gx + wi * cell)}" y="${gy - 10}" font-size="10.5" fill="${theme.secondary}">${esc(label)}</text>`
        );
      }
    }
  });

  const longest = data.streaks?.longest ?? { length: 0, start: null, end: null };
  const current = data.streaks?.current ?? { length: 0, start: null, end: null };
  const longestDates = [];

  const gridRects = [];
  const streakOverlays = [];
  const streakDelayRules = [];

  weeks.forEach((week, wi) => {
    const colBucket = Math.min(26, Math.floor(wi / 2));
    week.contributionDays.forEach((day) => {
      const row = day.weekday ?? new Date(`${day.date}T00:00:00Z`).getUTCDay();
      const x = gx + wi * cell;
      const y = gy + row * cell;
      const lvl = levelIndex(day.contributionLevel);
      const fill = theme.squares[lvl];
      const inLongest =
        longest.start && longest.end && day.date >= longest.start && day.date <= longest.end;

      gridRects.push(
        `<rect class="gc gc${colBucket}" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(sq)}" height="${fmt(sq)}" rx="2.6" fill="${fill}"/>`
      );
      if (inLongest) {
        longestDates.push({ x, y, date: day.date });
      }
    });
  });

  // Sort longest streak cells chronologically and animate them lighting up one day at a time.
  longestDates.sort((a, b) => a.date.localeCompare(b.date));
  const ringColor = mode === "dark" ? "#FFFFFF" : theme.text;
  const maxStepSpan = 1.6;
  const perDay = longestDates.length > 1 ? maxStepSpan / longestDates.length : 0.08;
  longestDates.forEach((pt, idx) => {
    const cls = `st${idx}`;
    streakDelayRules.push(`.${cls}{animation-delay:${(idx * perDay).toFixed(3)}s}`);
    streakOverlays.push(
      `<rect class="st ${cls}" x="${fmt(pt.x - 0.6)}" y="${fmt(pt.y - 0.6)}" width="${fmt(sq + 1.2)}" height="${fmt(sq + 1.2)}" rx="3" fill="${theme.squares[4]}" stroke="${ringColor}" stroke-width="1.4"/>`
    );
  });

  const colDelayRules = [];
  for (let i = 0; i < 27; i += 1) {
    colDelayRules.push(`.gc${i}{animation-delay:${(i * 0.04).toFixed(3)}s}`);
  }

  const dur = 13;
  const css = `
.gc{transform-box:fill-box;transform-origin:center;animation:graphPop ${dur}s ease-out infinite;}
.st{transform-box:fill-box;transform-origin:center;animation:streakLit ${dur}s ease-in-out infinite;}
${colDelayRules.join("")}
${streakDelayRules.join("")}
@keyframes graphPop{
  0%,58%{opacity:1;transform:scale(1);}
  63%,68%{opacity:0.08;transform:scale(0.25);}
  73%,100%{opacity:1;transform:scale(1);}
}
@keyframes streakLit{
  0%,56%{opacity:1;transform:scale(1);}
  62%,74%{opacity:0;transform:scale(0.4);}
  79%{opacity:1;transform:scale(1.22);}
  83%,100%{opacity:1;transform:scale(1);}
}
`.trim();

  // Right metrics column.
  const panelX = 900;
  const panelW = W - panelX - 36;
  const totalStr = formatNumber(data.calendar?.totalContributions ?? 0);
  const currentStr = `${current.length} ${current.length === 1 ? "day" : "days"}`;
  const longestStr = `${longest.length} ${longest.length === 1 ? "day" : "days"}`;
  const currentRange =
    current.start && current.end ? `${shortDate(current.start)} – ${shortDate(current.end)}` : "No active streak";
  const longestRange =
    longest.start && longest.end ? `${shortDate(longest.start)} – ${shortDate(longest.end)}` : "—";

  const metrics = [
    {
      label: "Total contributions",
      value: totalStr,
      sub: yearRange || "Past year",
      accent: theme.squares[2],
      valColor: theme.text,
    },
    {
      label: "Current streak",
      value: currentStr,
      sub: currentRange,
      accent: theme.squares[3],
      valColor: theme.text,
    },
    {
      label: "Longest streak",
      value: longestStr,
      sub: longestRange,
      accent: theme.squares[4],
      valColor: theme.squares[mode === "dark" ? 4 : 3],
    },
  ];

  const metricsSvg = metrics
    .map((m, i) => {
      const y = 78 + i * 70;
      fonts.add(m.label, 400);
      fonts.add(m.value, 700);
      fonts.add(m.sub, 400);
      const divider =
        i < metrics.length - 1
          ? `<line x1="${panelX}" y1="${y + 52}" x2="${panelX + panelW}" y2="${y + 52}" stroke="${theme.border}" stroke-width="1"/>`
          : "";
      return `
  <rect x="${panelX}" y="${y}" width="10" height="36" rx="3" fill="${m.accent}"/>
  <text x="${panelX + 20}" y="${y + 11}" font-size="11.5" fill="${theme.secondary}">${esc(m.label)}</text>
  <text x="${panelX + 20}" y="${y + 34}" font-size="22" font-weight="700" fill="${m.valColor}">${esc(m.value)}</text>
  <text x="${panelX + panelW}" y="${y + 31}" font-size="10.5" fill="${theme.secondary}" text-anchor="end">${esc(m.sub)}</text>
  ${divider}`;
    })
    .join("");

  const legendY = 238;
  const legendSwatches = theme.squares
    .map(
      (c, i) =>
        `<rect x="${gx + 36 + i * 15}" y="${legendY - 10}" width="11.5" height="11.5" rx="2.4" fill="${c}"/>`
    )
    .join("");

  const badge = data.isSample ? sampleDataBadge({ x: W - 32, y: 24, theme, fonts }) : "";

  const body = `
  <rect x="32" y="29" width="12" height="12" rx="2.8" fill="${theme.squares[3]}"/>
  <text x="52" y="40" font-size="14" font-weight="700" fill="${theme.text}" letter-spacing="1.2">${esc(heading)}</text>
  <text x="274" y="40" font-size="11.5" fill="${theme.secondary}">${esc(yearRange)}</text>
  ${badge}

  <!-- Month & weekday labels -->
  ${monthLabels.join("\n  ")}
  <text x="34" y="${fmt(gy + 1 * cell + 9.5)}" font-size="10" fill="${theme.secondary}">Mon</text>
  <text x="34" y="${fmt(gy + 3 * cell + 9.5)}" font-size="10" fill="${theme.secondary}">Wed</text>
  <text x="34" y="${fmt(gy + 5 * cell + 9.5)}" font-size="10" fill="${theme.secondary}">Fri</text>

  <!-- 53x7 contribution graph -->
  ${gridRects.join("")}
  ${streakOverlays.join("")}

  <!-- Graph legend -->
  <text x="${gx}" y="${legendY}" font-size="10.5" fill="${theme.secondary}">Less</text>
  ${legendSwatches}
  <text x="${gx + 116}" y="${legendY}" font-size="10.5" fill="${theme.secondary}">More</text>
  <rect x="${gx + 178}" y="${legendY - 10}" width="11.5" height="11.5" rx="2.4" fill="${theme.squares[4]}" stroke="${ringColor}" stroke-width="1.3"/>
  <text x="${gx + 196}" y="${legendY}" font-size="10.5" fill="${theme.secondary}">Longest streak</text>

  <!-- Divider & streak summary -->
  <line x1="${panelX - 24}" y1="74" x2="${panelX - 24}" y2="${H - 32}" stroke="${theme.border}" stroke-width="1.2"/>
  ${metricsSvg}
`;

  return wrapSvg({
    width: W,
    height: H,
    title: `Contribution Streak${data.isSample ? " (Sample data)" : ""} — ${totalStr} contributions`,
    css,
    body,
    fonts,
    theme,
  });
}

async function renderProjectsHeaderCard(mode, theme) {
  const W = 1280;
  const H = 74;
  const fonts = new FontCollector();
  const heading = "PROJECTS";
  const count = `${config.projects.length} repositories · click any card to open`;
  fonts.add(heading, 700);
  fonts.add(count, 400);

  const squares = [];
  const delayRules = [];
  const pipCount = 16;
  for (let i = 0; i < pipCount; i += 1) {
    const fill = theme.squares[1 + (i % 4)];
    squares.push(
      `<rect class="hp hp${i}" x="${fmt(186 + i * 16)}" y="31" width="11" height="11" rx="2.5" fill="${fill}"/>`
    );
    delayRules.push(`.hp${i}{animation-delay:${(i * 0.08).toFixed(2)}s}`);
  }

  const dur = 11;
  const css = `
.hp{transform-box:fill-box;transform-origin:center;animation:pipWave ${dur}s ease-in-out infinite;}
${delayRules.join("")}
@keyframes pipWave{
  0%,58%{opacity:1;transform:scale(1);}
  64%,72%{opacity:0.15;transform:scale(0.3);}
  78%,100%{opacity:1;transform:scale(1);}
}
`.trim();

  const body = `
  <rect x="32" y="29" width="16" height="16" rx="3.5" fill="${theme.squares[mode === "dark" ? 4 : 3]}"/>
  <text x="58" y="42" font-size="16" font-weight="700" fill="${theme.text}" letter-spacing="1.6">${esc(heading)}</text>
  ${squares.join("")}
  <text x="${W - 32}" y="41" font-size="12" fill="${theme.secondary}" text-anchor="end">${esc(count)}</text>
`;

  return wrapSvg({
    width: W,
    height: H,
    title: "Projects",
    css,
    body,
    fonts,
    theme,
  });
}

async function renderProjectCard(project, index, mode, theme, data) {
  const W = 630;
  const H = 200;
  const fonts = new FontCollector();
  fonts.add(project.name, 700);
  const descLines = wrapText(project.description, 68, 2);
  for (const line of descLines) fonts.add(line, 400);

  const fetchedLang = data.repoLanguages?.[project.name];
  const langName = project.language || fetchedLang?.name || project.tags?.[0] || "Code";
  const langColor = fetchedLang?.color || LANGUAGE_COLORS[langName] || theme.squares[3];
  fonts.add(langName, 700);

  const tags = (project.tags ?? []).slice(0, 4);
  const tagBg = mixHex(theme.squares[0], theme.card, 0.35);
  let tagX = 28;
  const tagY = 148;
  const tagRects = [];
  for (const tag of tags) {
    fonts.add(tag, 400);
    const tw = Math.ceil(tag.length * 6.8 + 18);
    if (tagX + tw > W - 130) break;
    tagRects.push(
      `<rect x="${tagX}" y="${tagY}" width="${tw}" height="24" rx="5" fill="${tagBg}" stroke="${theme.border}" stroke-width="1"/>`,
      `<text x="${tagX + tw / 2}" y="${tagY + 15.5}" font-size="11" fill="${theme.secondary}" text-anchor="middle">${esc(tag)}</text>`
    );
    tagX += tw + 8;
  }

  // Right-aligned language square dot + name.
  const langTextW = Math.ceil(langName.length * 7.4);
  const langX = W - 28 - langTextW;

  // Bottom bar of mini squares rippling across the card.
  const barSquares = [];
  const barCount = 34;
  const barCell = (W - 56) / barCount;
  const barDelay = [];
  for (let i = 0; i < barCount; i += 1) {
    const shade = theme.squares[i % 4 === 0 ? 3 : i % 2 === 0 ? 2 : 1];
    barSquares.push(
      `<rect class="pb pb${i}" x="${fmt(28 + i * barCell)}" y="${H - 12}" width="${fmt(barCell - 4)}" height="4.5" rx="1.2" fill="${shade}"/>`
    );
    barDelay.push(`.pb${i}{animation-delay:${(i * 0.032).toFixed(3)}s}`);
  }

  const dur = 12;
  const css = `
.pb{transform-box:fill-box;transform-origin:left center;animation:barPop ${dur}s ease-out infinite;}
.card-body{animation:cardIn ${dur}s ease-out infinite;}
${barDelay.join("")}
@keyframes barPop{
  0%,58%{opacity:1;transform:scaleX(1);}
  64%,72%{opacity:0.12;transform:scaleX(0.2);}
  78%,100%{opacity:1;transform:scaleX(1);}
}
@keyframes cardIn{
  0%,58%{opacity:1;transform:translateY(0);}
  64%,72%{opacity:0.25;transform:translateY(4px);}
  79%,100%{opacity:1;transform:translateY(0);}
}
`.trim();

  const descSvg = descLines
    .map(
      (line, li) =>
        `<text x="28" y="${96 + li * 22}" font-size="13.5" fill="${theme.secondary}">${esc(line)}</text>`
    )
    .join("");

  const body = `
  <g class="card-body">
    <rect x="28" y="28" width="32" height="32" rx="7" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    ${renderIcon("repo", 35, 35, 18, theme.squares[mode === "dark" ? 4 : 3])}
    <text x="72" y="51" font-size="19" font-weight="700" fill="${theme.text}">${esc(project.name)}</text>
    <rect x="${W - 56}" y="28" width="28" height="28" rx="6" fill="${theme.squares[0]}"/>
    ${renderIcon("arrow", W - 50, 34, 16, theme.secondary)}
    ${descSvg}
    ${tagRects.join("")}
    <rect x="${langX - 18}" y="${tagY + 6.5}" width="11" height="11" rx="2.5" fill="${langColor}"/>
    <text x="${W - 28}" y="${tagY + 16}" font-size="12" font-weight="700" fill="${theme.text}" text-anchor="end">${esc(langName)}</text>
  </g>
  ${barSquares.join("")}
`;

  return wrapSvg({
    width: W,
    height: H,
    title: `${project.name} — ${project.description}`,
    css,
    body,
    fonts,
    theme,
  });
}

async function renderLinkCard(link, index, mode, theme) {
  const W = 305;
  const H = 84;
  const fonts = new FontCollector();
  const hasUrl = Boolean(link.url && link.url.trim());
  const subtitle = hasUrl ? link.handle || link.url.replace(/^https?:\/\/(www\.)?/, "") : "not provided";
  fonts.add(link.label, 700);
  fonts.add(subtitle, 400);

  const iconBg = hasUrl ? theme.squares[mode === "dark" ? 2 : 1] : theme.squares[0];
  const iconColor = hasUrl ? (mode === "dark" ? theme.text : theme.squares[4]) : theme.secondary;
  const arrowSvg = hasUrl ? renderIcon("arrow", W - 36, 18, 15, theme.secondary) : "";

  const pips = [0, 1, 2].map((pi) => {
    const fill = hasUrl ? theme.squares[1 + pi] : theme.squares[0];
    return `<rect class="lp lp${pi}" x="${W - 44 + pi * 10}" y="${H - 22}" width="6.5" height="6.5" rx="1.6" fill="${fill}"/>`;
  });

  const dur = 11;
  const css = `
.ico{transform-box:fill-box;transform-origin:center;animation:icoPop ${dur}s cubic-bezier(0.22,1,0.36,1) infinite;animation-delay:${(index * 0.14).toFixed(2)}s;}
.lp{transform-box:fill-box;transform-origin:center;animation:pipPulse ${dur}s ease-in-out infinite;}
.lp0{animation-delay:${(index * 0.12).toFixed(2)}s;}
.lp1{animation-delay:${(index * 0.12 + 0.08).toFixed(2)}s;}
.lp2{animation-delay:${(index * 0.12 + 0.16).toFixed(2)}s;}
@keyframes icoPop{
  0%,58%{opacity:1;transform:scale(1);}
  64%,72%{opacity:0.2;transform:scale(0.65);}
  77%{opacity:1;transform:scale(1.08);}
  81%,100%{opacity:1;transform:scale(1);}
}
@keyframes pipPulse{
  0%,58%{opacity:1;transform:scale(1);}
  64%,72%{opacity:0.12;transform:scale(0.3);}
  78%,100%{opacity:1;transform:scale(1);}
}
`.trim();

  const body = `
  <g class="ico">
    <rect x="18" y="18" width="48" height="48" rx="11" fill="${iconBg}"/>
    ${renderIcon(link.icon, 30, 30, 24, iconColor)}
  </g>
  <text x="80" y="38" font-size="16" font-weight="700" fill="${hasUrl ? theme.text : theme.secondary}">${esc(link.label)}</text>
  <text x="80" y="58" font-size="11.5" fill="${theme.secondary}">${esc(subtitle.length > 24 ? `${subtitle.slice(0, 23)}…` : subtitle)}</text>
  ${arrowSvg}
  ${pips.join("")}
`;

  return wrapSvg({
    width: W,
    height: H,
    title: hasUrl ? `${link.label} (${subtitle})` : `${link.label} (link not provided)`,
    css,
    body,
    fonts,
    theme,
    borderDash: hasUrl ? "" : "5 4",
  });
}

async function renderFooterCard(mode, theme) {
  const W = 1280;
  const H = 96;
  const fonts = new FontCollector();
  const cmd = `$ ${config.footer?.command || "git push origin main"}`;
  const done = config.footer?.done || "Everything up-to-date";
  fonts.add(cmd, 700);
  fonts.add(done, 700);

  const sqCount = 36;
  const sqSize = 13;
  const sqGap = 4.5;
  const barW = sqCount * sqSize + (sqCount - 1) * sqGap;
  const barX = 344;
  const barY = (H - sqSize) / 2;

  const track = [];
  const fills = [];
  const delayRules = [];
  for (let i = 0; i < sqCount; i += 1) {
    const x = barX + i * (sqSize + sqGap);
    track.push(
      `<rect x="${fmt(x)}" y="${fmt(barY)}" width="${sqSize}" height="${sqSize}" rx="3" fill="${theme.squares[0]}"/>`
    );
    const shade = theme.squares[i < 6 ? 1 : i < 16 ? 2 : i < 28 ? 3 : 4];
    fills.push(
      `<rect class="fp fp${i}" x="${fmt(x)}" y="${fmt(barY)}" width="${sqSize}" height="${sqSize}" rx="3" fill="${shade}"/>`
    );
    delayRules.push(`.fp${i}{animation-delay:${(i * 0.045).toFixed(3)}s}`);
  }

  const dur = 11;
  const css = `
.fp{transform-box:fill-box;transform-origin:center;animation:fillSq ${dur}s ease-out infinite;}
.done{animation:doneFade ${dur}s ease-out infinite;}
${delayRules.join("")}
@keyframes fillSq{
  0%,58%{opacity:1;transform:scale(1);}
  63%,70%{opacity:0;transform:scale(0.2);}
  74%{opacity:1;transform:scale(1.12);}
  78%,100%{opacity:1;transform:scale(1);}
}
@keyframes doneFade{
  0%,58%{opacity:1;transform:translateX(0);}
  62%,84%{opacity:0.2;transform:translateX(6px);}
  89%,100%{opacity:1;transform:translateX(0);}
}
`.trim();

  const body = `
  <rect x="36" y="${fmt(H / 2 - 6)}" width="12" height="12" rx="2.8" fill="${theme.squares[3]}"/>
  <text x="58" y="${fmt(H / 2 + 5)}" font-size="14.5" font-weight="700" fill="${theme.text}">${esc(cmd)}</text>
  ${track.join("")}
  ${fills.join("")}
  <text class="done" x="${W - 38}" y="${fmt(H / 2 + 5)}" font-size="14" font-weight="700" fill="${theme.squares[mode === "dark" ? 4 : 3]}" text-anchor="end">${esc(done)}</text>
`;

  return wrapSvg({
    width: W,
    height: H,
    title: `${cmd} — ${done}`,
    css,
    body,
    fonts,
    theme,
  });
}

function pictureTag(name, alt, width) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg" /><source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg" /><img alt="${esc(alt)}" src="profile/cards/${name}-light.svg" width="${width}" /></picture>`;
}

function buildReadme() {
  const projectSlugs = config.projects.map((p) => ({
    ...p,
    slug: `project-${slugify(p.name)}`,
  }));
  const projectRows = [];
  for (let i = 0; i < projectSlugs.length; i += 2) {
    const pair = projectSlugs.slice(i, i + 2).map((p) => {
      const pic = pictureTag(p.slug, `${p.name}: ${p.description}`, "49%");
      return p.url ? `<a href="${esc(p.url)}">${pic}</a>` : pic;
    });
    projectRows.push(`<p align="center">\n  ${pair.join("\n  ")}\n</p>`);
  }

  const linkItems = config.links.map((link) => {
    const slug = `link-${slugify(link.id || link.label)}`;
    const alt = link.url ? `${link.label}: ${link.handle || link.url}` : `${link.label} (not provided)`;
    const pic = pictureTag(slug, alt, "23%");
    return link.url ? `<a href="${esc(link.url)}">${pic}</a>` : pic;
  });

  return `<p align="center">
  ${pictureTag("header", `${config.name} — ${config.role} in ${config.location}`, "100%")}
</p>

<p align="center">
  ${pictureTag("about", `About ${config.name} as a git log`, "100%")}
</p>

<p align="center">
  ${pictureTag("stack", `Tech stack: ${config.stack.map((s) => s.name).join(", ")}`, "100%")}
</p>

<p align="center">
  ${pictureTag("stats", `${config.username} GitHub statistics`, "49%")}
  ${pictureTag("languages", `${config.username} top languages`, "49%")}
</p>

<p align="center">
  ${pictureTag("streak", `${config.username} contribution graph and streaks`, "100%")}
</p>

<p align="center">
  ${pictureTag("projects-header", "Projects", "100%")}
</p>

${projectRows.join("\n\n")}

<p align="center">
  ${linkItems.join("\n  ")}
</p>

<p align="center">
  ${pictureTag("footer", `${config.footer?.command || "git push origin main"} — ${config.footer?.done || "Everything up-to-date"}`, "100%")}
</p>
`;
}

async function main() {
  const data = loadGitHubData();
  const portrait = await buildPortraitGrid();

  // Clear previously generated SVGs so renamed projects/links don't leave stale files.
  mkdirSync(CARDS_DIR, { recursive: true });
  for (const file of readdirSync(CARDS_DIR)) {
    if (file.endsWith(".svg")) rmSync(resolve(CARDS_DIR, file));
  }

  const builders = [
    ["header", (mode, theme) => renderHeaderCard(mode, theme, portrait)],
    ["about", (mode, theme) => renderAboutCard(mode, theme)],
    ["stack", (mode, theme) => renderStackCard(mode, theme)],
    ["stats", (mode, theme) => renderStatsCard(mode, theme, data)],
    ["languages", (mode, theme) => renderLanguagesCard(mode, theme, data)],
    ["streak", (mode, theme) => renderStreakCard(mode, theme, data)],
    ["projects-header", (mode, theme) => renderProjectsHeaderCard(mode, theme)],
    ...config.projects.map((p, i) => [
      `project-${slugify(p.name)}`,
      (mode, theme) => renderProjectCard(p, i, mode, theme, data),
    ]),
    ...config.links.map((l, i) => [
      `link-${slugify(l.id || l.label)}`,
      (mode, theme) => renderLinkCard(l, i, mode, theme),
    ]),
    ["footer", (mode, theme) => renderFooterCard(mode, theme)],
  ];

  let count = 0;
  for (const [name, build] of builders) {
    for (const mode of ["light", "dark"]) {
      const svg = await build(mode, config.colors[mode]);
      const outFile = resolve(CARDS_DIR, `${name}-${mode}.svg`);
      writeFileSync(outFile, svg, "utf8");
      count += 1;
    }
  }

  const readme = buildReadme();
  writeFileSync(README_PATH, readme, "utf8");

  console.log(
    `Rendered ${count} SVG cards into profile/cards/ (${data.isSample ? "sample data" : "real GitHub data"}) and updated README.md.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
