import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CARDS_DIR = resolve(__dirname, "cards");

// Strict lightweight XML well-formedness parser (checks tags, nesting, attributes, and CDATA).
function checkXmlWellFormed(xml) {
  const errors = [];
  const stack = [];
  // Strip XML declaration, comments, and CDATA sections before scanning element tags.
  let cleaned = xml.replace(/^\s*<\?xml[^?]*\?>/, "");
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, "");
  cleaned = cleaned.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");

  // Ensure no stray unescaped ampersands outside valid entities.
  const badAmp = cleaned.match(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/);
  if (badAmp) {
    errors.push(`Unescaped ampersand near: ${cleaned.slice(Math.max(0, badAmp.index - 10), badAmp.index + 20)}`);
  }

  const tagRe = /<\/?([a-zA-Z_][\w:.-]*)((?:\s+[a-zA-Z_][\w:.-]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  let cursor = 0;
  let match;
  while ((match = tagRe.exec(cleaned)) !== null) {
    const gap = cleaned.slice(cursor, match.index);
    if (gap.includes("<") || gap.includes(">")) {
      errors.push(`Malformed tag bracket near: ${gap.trim().slice(0, 60)}`);
    }
    const full = match[0];
    const name = match[1];
    const isClose = full.startsWith("</");
    const isSelfClose = match[3] === "/";

    if (isClose) {
      const open = stack.pop();
      if (open !== name) {
        errors.push(`Mismatched closing tag </${name}> (expected </${open ?? "EOF"}>)`);
      }
    } else if (!isSelfClose) {
      stack.push(name);
    }
    cursor = tagRe.lastIndex;
  }

  if (stack.length) {
    errors.push(`Unclosed tags: ${stack.join(", ")}`);
  }
  return errors;
}

const files = readdirSync(CARDS_DIR)
  .filter((f) => f.endsWith(".svg"))
  .sort();

if (!files.length) {
  console.error("No SVG files found in profile/cards/");
  process.exit(1);
}

let failures = 0;
let totalBytes = 0;

for (const file of files) {
  const fullPath = resolve(CARDS_DIR, file);
  const content = readFileSync(fullPath, "utf8");
  const bytes = Buffer.byteLength(content, "utf8");
  totalBytes += bytes;

  const issues = [...checkXmlWellFormed(content)];

  if (!/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(content)) {
    issues.push("Missing SVG xmlns attribute");
  }
  if (!/viewBox="0 0 \d+ \d+"/.test(content)) {
    issues.push("Missing or invalid viewBox");
  }
  if (/<script\b/i.test(content)) {
    issues.push("Forbidden <script> tag found");
  }
  if (/\son[a-z]+\s*=/i.test(content)) {
    issues.push("Forbidden inline event handler found");
  }
  if (/:hover\b/i.test(content)) {
    issues.push("Forbidden :hover rule found");
  }
  if (/@import\b/i.test(content)) {
    issues.push("Forbidden @import rule found");
  }
  if (/url\(\s*['"]?https?:/i.test(content)) {
    issues.push("Forbidden external URL in CSS");
  }
  if (/\b(?:xlink:)?href\s*=\s*['"]https?:/i.test(content)) {
    issues.push("Forbidden external href found");
  }
  if (!content.includes("data:font/woff2;base64,")) {
    issues.push("Missing embedded base64 JetBrains Mono font");
  }
  if (!content.includes("prefers-reduced-motion")) {
    issues.push("Missing prefers-reduced-motion fallback");
  }
  const durMatches = [...content.matchAll(/animation:[^;}]*?\b(\d+(?:\.\d+)?)s\b/g)].map((m) =>
    Number(m[1])
  );
  if (!durMatches.length) {
    issues.push("No CSS animation duration found");
  } else {
    const outOfRange = durMatches.filter((d) => d < 10 || d > 14);
    if (outOfRange.length) {
      issues.push(`Animation duration outside 10-14s: ${outOfRange.join(", ")}`);
    }
  }

  if (issues.length) {
    failures += 1;
    console.error(`FAIL ${file} (${(bytes / 1024).toFixed(1)} KB):`);
    for (const issue of issues) console.error(`  - ${issue}`);
  } else {
    console.log(`PASS ${file} (${(bytes / 1024).toFixed(1)} KB)`);
  }
}

console.log(
  `\nValidated ${files.length} SVGs (${(totalBytes / 1024).toFixed(1)} KB total) — ${failures} failed.`
);
if (failures > 0) process.exit(1);
