import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const CONFIG_PATH = resolve(__dirname, "config.json");
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  ".svg": "image/svg+xml; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildPreviewColumn(mode, config) {
  const card = (name, alt, width) =>
    `<img src="/profile/cards/${name}-${mode}.svg" alt="${alt}" style="width:${width};height:auto;display:block;" />`;

  const projectRows = [];
  for (let i = 0; i < config.projects.length; i += 2) {
    const pair = config.projects.slice(i, i + 2).map((p) => {
      const img = card(`project-${slugify(p.name)}`, p.name, "100%");
      return `<a class="half" href="${p.url}" target="_blank" rel="noreferrer">${img}</a>`;
    });
    projectRows.push(`<div class="row">${pair.join("")}</div>`);
  }

  const links = config.links.map((l) => {
    const slug = `link-${slugify(l.id || l.label)}`;
    const img = card(slug, l.label, "100%");
    return l.url
      ? `<a class="quarter" href="${l.url}" target="_blank" rel="noreferrer">${img}</a>`
      : `<div class="quarter">${img}</div>`;
  });

  return `
  <section class="gh-column ${mode}">
    <div class="gh-label">${mode === "light" ? "Light mode" : "Dark mode"} · 896px GitHub README width</div>
    <div class="gh-readme">
      <div class="row">${card("header", config.name, "100%")}</div>
      <div class="row">${card("about", "About", "100%")}</div>
      <div class="row">${card("stack", "Stack", "100%")}</div>
      <div class="row pair">
        <div class="half">${card("stats", "Stats", "100%")}</div>
        <div class="half">${card("languages", "Languages", "100%")}</div>
      </div>
      <div class="row">${card("streak", "Streak", "100%")}</div>
      <div class="row">${card("projects-header", "Projects", "100%")}</div>
      ${projectRows.join("\n")}
      <div class="row links">${links.join("")}</div>
      <div class="row">${card("footer", "Footer", "100%")}</div>
    </div>
  </section>`;
}

function buildHtml() {
  const config = JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${config.username} — Profile README Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 20px 60px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      background: #e9e4e1;
      color: #1e0b0c;
    }
    .toolbar {
      max-width: 960px;
      margin: 0 auto 22px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      padding: 12px 16px;
      border-radius: 10px;
      background: #fff;
      border: 1px solid #d7c7c2;
      font-size: 13px;
    }
    .controls { display: flex; gap: 8px; }
    button {
      cursor: pointer;
      padding: 6px 12px;
      border-radius: 6px;
      border: 1px solid #c9b2ac;
      background: #fbf3ec;
      color: #1e0b0c;
      font: inherit;
      font-size: 12px;
    }
    button.active {
      background: #e1141a;
      border-color: #9a0b10;
      color: #fff;
    }
    .stack {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 28px;
    }
    .gh-column {
      width: 100%;
      max-width: 944px;
      border-radius: 12px;
      padding: 20px 24px 28px;
      border: 1px solid rgba(0, 0, 0, 0.12);
    }
    .gh-column.light {
      background: #ffffff;
      color: #1f2328;
    }
    .gh-column.dark {
      background: #0d1117;
      color: #e6edf3;
      border-color: #30363d;
    }
    .gh-label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      opacity: 0.7;
      margin-bottom: 14px;
    }
    .gh-readme {
      width: 100%;
      max-width: 896px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: stretch;
      gap: 2%;
      width: 100%;
    }
    .half {
      width: 49%;
      display: block;
      text-decoration: none;
    }
    .links {
      justify-content: space-between;
      gap: 2.66%;
    }
    .quarter {
      width: 23%;
      display: block;
      text-decoration: none;
    }
    body[data-view="light"] .gh-column.dark { display: none; }
    body[data-view="dark"] .gh-column.light { display: none; }
  </style>
</head>
<body data-view="both">
  <header class="toolbar">
    <strong>${config.username} · Animated SVG Profile Preview</strong>
    <div class="controls">
      <button type="button" data-mode="both" class="active">Both</button>
      <button type="button" data-mode="light">Light</button>
      <button type="button" data-mode="dark">Dark</button>
    </div>
  </header>
  <main class="stack">
    ${buildPreviewColumn("light", config)}
    ${buildPreviewColumn("dark", config)}
  </main>
  <script>
    const buttons = document.querySelectorAll("button[data-mode]");
    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        document.body.dataset.view = btn.dataset.mode;
        buttons.forEach((b) => b.classList.toggle("active", b === btn));
      });
    });
  </script>
</body>
</html>`;
}

const server = createServer((req, res) => {
  const rawPath = (req.url || "/").split("?")[0];
  if (rawPath === "/" || rawPath === "/index.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(buildHtml());
    return;
  }

  const target = resolve(ROOT, `.${rawPath}`);
  if (!target.startsWith(`${ROOT}${sep}`) || !existsSync(target)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const mime = MIME[extname(target)] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": mime, "Cache-Control": "no-store" });
  res.end(readFileSync(target));
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Profile card preview running at http://127.0.0.1:${PORT}/`);
});
