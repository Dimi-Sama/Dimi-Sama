/* Visuels du profil, à partir des données PUBLIQUES de GitHub (aucune dépendance).
   Usage : GITHUB_TOKEN=... node _tools/gen_live.cjs [dossier de sortie]
   Lancé toutes les 6 h par .github/workflows/live.yml.

   Un dépôt apparaît tout seul dans les projets s'il est public, n'est pas un fork,
   et possède une description ET au moins un topic. Rien d'autre à faire.
   Facultatif : une image assets/covers/<nom du dépôt>.jpg (800x340) et un texte dans CUSTOM. */
const fs = require("fs");
const path = require("path");
const LOGIN = "Dimi-Sama";
const ROOT = path.join(__dirname, "..");
const OUT = process.argv[2] || path.join(ROOT, "dist");
const LIVE = `https://raw.githubusercontent.com/${LOGIN}/${LOGIN}/live`;
const MAX_PROJECTS = 8;
const HIDDEN = ["open-games-awards"]; // dépôts à ne pas montrer

const CUSTOM = {
  "OrbitalsPCRecomp": { title: "Liftoff", text: "Native PC port of Orbitals for Windows, Linux and Steam Deck, by static recompilation." },
  "Project-Chaldea": { title: "Project Chaldea", text: "Fate/Grand Order Arcade as a native program, freed from its arcade cabinet." },
  "MechanizedRecomp": { title: "MechanizedRecomp", text: "Armored Core: Verdict Day, from PS3 to a native program for PC and Steam Deck." },
  "Silver-Palace-Shader": { title: "Silver Palace Shader", text: "Anime material library for Blender EEVEE: time of day, rain and fire." },
  "apex-studio": { title: "Apex Studio", text: "Blender add-on to animate the cars and tracks of the games you own." },
};

/* Une couleur par domaine. Le premier qui correspond gagne. */
const DOMAINS = [
  { name: "Game preservation", color: "#FF6B78", topics: ["static-recompilation", "recompilation", "game-preservation"] },
  { name: "3D & Blender", color: "#6FA8FF", topics: ["blender", "blender-addon", "shaders"] },
  { name: "Web app", color: "#B79CFF", topics: ["nextjs", "fastapi", "react", "web"] },
];
const OTHER = { name: "Project", color: "#A9B4C7" };

const BG = "#0E1118", LINE = "#262C3A", INK = "#F2F4F8", SOFT = "#A9B4C7";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const num = (n) => (n >= 10000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : n.toLocaleString("en-US"));
const plural = (n, unit) => `${n} ${unit}${n > 1 ? "s" : ""} ago`;
const ago = (iso) => {
  const d = Math.floor((Date.now() - new Date(iso)) / 864e5);
  return d < 1 ? "today" : d < 31 ? plural(d, "day") : d < 365 ? plural(Math.floor(d / 30), "month") : plural(Math.floor(d / 365), "year");
};
const b64 = (file) => fs.readFileSync(file).toString("base64");
const FONT = [500, 700].map((w) => `@font-face{font-family:Sora;font-weight:${w};src:url(data:font/woff2;base64,${b64(path.join(__dirname, "font", `sora-${w}.woff2`))}) format("woff2")}`).join("");

/* L'état sans animation est toujours l'état final : rien ne disparaît si elle ne tourne pas. */
const svg = (W, H, label, body, css = "", margin = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + margin}" width="${W}" height="${H + margin}" role="img" aria-label="${esc(label)}">
<style>${FONT}text{font-family:Sora,'Segoe UI',sans-serif;font-weight:500}.b{font-weight:700}${css}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<clipPath id="r"><rect width="${W}" height="${H}" rx="18"/></clipPath>
<g clip-path="url(#r)"><rect width="${W}" height="${H}" fill="${BG}"/>${body}</g>
<rect x=".75" y=".75" width="${W - 1.5}" height="${H - 1.5}" rx="17.25" fill="none" stroke="${LINE}" stroke-width="1.5"/>
</svg>
`;
const text = (x, y, size, fill, s, more = "") => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${more}>${esc(s)}</text>`;

/* Un personnage animé qui se fond dans le panneau, à droite. */
const character = (name, x, y, w, h, bottom) => `<defs><linearGradient id="mx" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#fff"/></linearGradient>
<linearGradient id="my" x2="0" y2="1"><stop offset=".6" stop-color="${BG}" stop-opacity="0"/><stop offset=".97" stop-color="${BG}"/></linearGradient>
<mask id="m"><rect x="${x}" y="0" width="${w}" height="${bottom}" fill="url(#mx)"/></mask></defs>
<g mask="url(#m)"><image href="data:image/webp;base64,${b64(path.join(ROOT, "assets", `${name}.webp`))}" x="${x}" y="${y}" width="${w}" height="${h}"/><rect x="${x}" y="0" width="${w}" height="${bottom + 6}" fill="url(#my)"/></g>`;

function wrap(s, chars, lines) {
  const out = [""];
  for (const word of s.split(/\s+/)) {
    if (out.at(-1) && (out.at(-1) + " " + word).length > chars) out.push(word);
    else out[out.length - 1] = (out.at(-1) + " " + word).trim();
  }
  if (out.length > lines) return [...out.slice(0, lines - 1), cut(out.slice(lines - 1).join(" "), chars)];
  return out;
}

async function load() {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, "user-agent": "profile-live" },
    body: JSON.stringify({ query: `{ user(login: "${LOGIN}") {
      contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { contributionCount } } } }
      merged: pullRequests(states: MERGED) { totalCount }
      repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) { nodes {
        name description url stargazerCount pushedAt isArchived
        primaryLanguage { name }
        repositoryTopics(first: 20) { nodes { topic { name } } }
        latestRelease { tagName publishedAt }
        releases(first: 50) { nodes { releaseAssets(first: 50) { nodes { downloadCount } } } }
      } }
    } }` }),
  });
  const body = await res.json();
  if (!body.data?.user || body.errors) throw new Error(JSON.stringify(body.errors || body));
  const user = body.data.user;
  user.repos = user.repositories.nodes.map((r) => {
    const topics = r.repositoryTopics.nodes.map((t) => t.topic.name);
    return { ...r, topics, ...CUSTOM[r.name],
      title: CUSTOM[r.name]?.title || r.name.replace(/[-_]+/g, " "),
      text: CUSTOM[r.name]?.text || r.description || "",
      domain: DOMAINS.find((d) => d.topics.some((t) => topics.includes(t))) || OTHER,
      downloads: r.releases.nodes.flatMap((x) => x.releaseAssets.nodes).reduce((s, a) => s + a.downloadCount, 0) };
  });
  return user;
}

const pick = (repos) => repos
  .filter((r) => r.name !== LOGIN && !HIDDEN.includes(r.name) && !r.isArchived && r.description && r.topics.length)
  .sort((a, b) => b.stargazerCount - a.stargazerCount || b.pushedAt.localeCompare(a.pushedAt))
  .slice(0, MAX_PROJECTS);

function banner() {
  const W = 1200, H = 300;
  const glow = (cx, cy, r, color, i) => `<circle class="g g${i}" cx="${cx}" cy="${cy}" r="${r}" fill="url(#c${i})"/><defs><radialGradient id="c${i}"><stop offset="0" stop-color="${color}" stop-opacity=".62"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>`;
  return svg(W, H, "Dimi-Sama. Game recompilation and Blender tools.",
    glow(560, 330, 300, "#2F6BFF", 0) + glow(800, 20, 280, "#7B4DFF", 1)
    + character("galbrena", 720, -50, 480, 480, H)
    + text(64, 158, 92, INK, "Dimi-Sama", `class="b" letter-spacing="-3"`)
    + text(69, 212, 25, "#D5DBE6", "Game recompilation & Blender tools"),
    `.g{animation:d 14s ease-in-out infinite alternate}.g1{animation-duration:18s;animation-direction:alternate-reverse}@keyframes d{from{transform:translate(-50px,14px)}to{transform:translate(50px,-22px)}}`);
}

function projectsHeader() {
  const W = 1200, H = 260;
  return svg(W, H, "Projects", character("lucia", 560, -50, 640, 362, H)
    + text(48, 138, 60, INK, "Projects", `class="b" letter-spacing="-2"`)
    + text(51, 182, 22, SOFT, "Native game ports and Blender tools"), "", 14);
}

/* Nombre impair de projets : le premier prend toute la largeur. */
function wideCard(r) {
  const W = 1608, H = 420, side = 860, x = side + 44;
  const file = path.join(ROOT, "assets", "covers", `${r.name}.jpg`);
  const cover = fs.existsSync(file)
    ? `<image class="z" href="data:image/jpeg;base64,${b64(file)}" width="${side}" height="${H}" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect width="${side}" height="${H}" fill="${r.domain.color}" opacity=".35"/>`;
  const facts = [r.latestRelease?.tagName, r.stargazerCount ? `★ ${num(r.stargazerCount)}` : null, r.downloads >= 50 ? `${num(r.downloads)} downloads` : null, r.primaryLanguage?.name].filter(Boolean).join("   ");
  return svg(W, H, `${r.title}: ${r.text}`, `<clipPath id="t"><rect width="${side}" height="${H}"/></clipPath><g clip-path="url(#t)">${cover}</g><rect x="${side}" width="4" height="${H}" fill="${r.domain.color}"/>`
    + text(x, 74, 24, r.domain.color, r.domain.name)
    + text(x, 140, 54, INK, cut(r.title, 22), `class="b" letter-spacing="-1.2"`)
    + wrap(r.text, 44, 3).map((l, i) => text(x, 196 + i * 38, 27, SOFT, l)).join("")
    + text(x, 340, 25, INK, facts, `xml:space="preserve"`)
    + text(x, 378, 23, SOFT, `updated ${ago(r.pushedAt)}`), ZOOM, 32);
}

const ZOOM = `.z{transform-origin:50% 50%;animation:z 16s ease-in-out infinite alternate}@keyframes z{from{transform:scale(1)}to{transform:scale(1.07)}}`;

function card(r) {
  const W = 800, H = 560, top = 340;
  const file = path.join(ROOT, "assets", "covers", `${r.name}.jpg`);
  const cover = fs.existsSync(file)
    ? `<image class="z" href="data:image/jpeg;base64,${b64(file)}" width="${W}" height="${top}" preserveAspectRatio="xMidYMid slice"/>`
    : `<defs><linearGradient id="f" x2="1" y2="1"><stop stop-color="${r.domain.color}" stop-opacity=".55"/><stop offset="1" stop-color="${r.domain.color}" stop-opacity=".06"/></linearGradient></defs><rect width="${W}" height="${top}" fill="url(#f)"/>`;
  const facts = [r.latestRelease?.tagName, r.stargazerCount ? `★ ${num(r.stargazerCount)}` : null,
    r.downloads >= 50 ? `${num(r.downloads)} downloads` : null, r.primaryLanguage?.name].filter(Boolean).join("   ") || r.topics.slice(0, 3).map((t) => `#${t}`).join("   ");
  const body = `<clipPath id="t"><rect width="${W}" height="${top}"/></clipPath><g clip-path="url(#t)">${cover}</g>
<rect y="${top}" width="${W}" height="${H - top}" fill="${BG}"/><rect y="${top}" width="${W}" height="4" fill="${r.domain.color}"/>`
    + text(36, 402, 37, INK, cut(r.title, 26), `class="b" letter-spacing="-.6"`)
    + text(W - 36, 400, 23, r.domain.color, r.domain.name, `text-anchor="end"`)
    + wrap(r.text, 52, 2).map((l, i) => text(36, 446 + i * 34, 25, SOFT, l)).join("")
    + text(36, 532, 23, INK, facts, `xml:space="preserve"`)
    + text(W - 36, 532, 23, SOFT, `updated ${ago(r.pushedAt)}`, `text-anchor="end"`);
  return svg(W, H, `${r.title}: ${r.text}`, body, ZOOM, 20);
}

function activity(u) {
  const W = 1200, cal = u.contributionsCollection.contributionCalendar;
  const sum = (key) => u.repos.reduce((s, r) => s + r[key], 0);
  const figures = [[num(sum("downloads")), "downloads"], [num(sum("stargazerCount")), "stars"],
    [num(cal.totalContributions), "contributions this year"], [num(u.merged.totalCount), "merged pull requests"]];
  const top = 230;
  let body = figures.map(([v, name], i) => text(48 + i * 282, 92, 50, INK, v, `class="b" letter-spacing="-1.5"`) + text(48 + i * 282, 126, 19, SOFT, name)).join("");
  // une barre par jour ; racine carrée pour que les jours calmes restent visibles
  const days = cal.weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount)).slice(-60);
  const max = Math.max(1, ...days), step = (W - 96) / days.length, base = 278;
  body += `<defs><linearGradient id="w" gradientUnits="userSpaceOnUse" x1="48" x2="${W - 48}"><stop stop-color="#6FA8FF"/><stop offset=".5" stop-color="#B79CFF"/><stop offset="1" stop-color="#FF6B78"/></linearGradient></defs>`;
  days.forEach((v, i) => {
    const h = v ? 8 + Math.sqrt(v / max) * 100 : 4;
    body += `<rect class="w" style="animation-delay:${i * 18}ms" x="${(48 + i * step).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${(step - 6).toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${v ? "url(#w)" : LINE}"/>`;
  });
  body += text(48, 308, 17, SOFT, "Contributions per day, last 60 days");
  const releases = u.repos.filter((r) => r.latestRelease).sort((a, b) => b.latestRelease.publishedAt.localeCompare(a.latestRelease.publishedAt)).slice(0, 4);
  if (releases.length) body += text(48, 366, 22, INK, "Latest releases", `class="b"`);
  releases.forEach((r, i) => {
    const y = 406 + i * 36;
    body += `<circle cx="54" cy="${y - 7}" r="5" fill="${r.domain.color}"/>` + text(74, y, 20, INK, r.title) + text(440, y, 20, SOFT, r.latestRelease.tagName) + text(W - 48, y, 20, SOFT, ago(r.latestRelease.publishedAt), `text-anchor="end"`);
  });
  const head = character("acheron", 560, -40, 640, 362, 268) + text(48, 138, 60, INK, "Activity", `class="b" letter-spacing="-2"`) + text(51, 182, 22, SOFT, "Live from GitHub, refreshed every 6 hours");
  return svg(W, top + (releases.length ? 406 + releases.length * 36 : 336), figures.map((f) => f.join(" ")).join(", "), `${head}<g transform="translate(0 ${top})">${body}</g>`,
    `.w{transform-box:fill-box;transform-origin:50% 100%;animation:u .7s cubic-bezier(.2,.8,.2,1) backwards}@keyframes u{from{transform:scaleY(0)}}`);
}

/* Les liens des cartes vivent dans le README, entre les deux repères. */
function updateReadme(projects) {
  const file = path.join(ROOT, "README.md"), before = fs.readFileSync(file, "utf8");
  const zone = /(<!-- projects:start[^>]*-->)[\s\S]*?(<!-- projects:end -->)/;
  if (!zone.test(before)) throw new Error("repères projects:start / projects:end absents du README");
  const links = projects.map((r, i) => `<a href="${r.url}"><img src="${LIVE}/p-${r.name}.svg" alt="${esc(`${r.title}: ${r.text}`)}" width="${i === 0 && projects.length % 2 ? 804 : 400}"></a>`).join(" ");
  const after = before.replace(zone, (_, a, b) => `${a}\n${links}\n${b}`);
  if (after !== before) fs.writeFileSync(file, after);
}

(async () => {
  const u = await load(), projects = pick(u.repos);
  if (!projects.length) throw new Error("aucun projet trouvé, on garde les visuels en place");
  fs.mkdirSync(OUT, { recursive: true });
  const files = { banner: banner(), projects: projectsHeader(), activity: activity(u) };
  projects.forEach((r, i) => (files[`p-${r.name}`] = i === 0 && projects.length % 2 ? wideCard(r) : card(r)));
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(OUT, `${name}.svg`), content);
  updateReadme(projects);
  console.log(Object.keys(files).join(" "));
})().catch((e) => { console.error(e.message); process.exit(1); });
