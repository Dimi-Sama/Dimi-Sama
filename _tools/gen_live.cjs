/* Visuels "en direct" du profil, à partir des données PUBLIQUES de GitHub.
   Usage : GITHUB_TOKEN=... node _tools/gen_live.cjs [dossier de sortie]   (aucune dépendance)
   Lancé toutes les 6 h par .github/workflows/live.yml, qui publie sur la branche `live`. */
const fs = require("fs");
const path = require("path");
const LOGIN = "Dimi-Sama";
const OUT = process.argv[2] || path.join(__dirname, "..", "dist");

const C = { bg: "#04060E", panel: "#0A1022", blue: "#1F7BFF", cyan: "#00D0FF", ice: "#BFE3FF", yellow: "#FCEE0A", magenta: "#FF2A6D", violet: "#7A5CFF", green: "#3CFF8F", mute: "#8FA6D1" };
const MONO = "Consolas, 'Cascadia Mono', 'Courier New', monospace";
const HEAD = "Impact, 'Arial Narrow Bold', 'Arial Black', sans-serif";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const ago = (iso) => {
  const h = (Date.now() - new Date(iso)) / 36e5;
  if (h < 24) return "aujourd'hui";
  const d = Math.floor(h / 24);
  return d < 31 ? `il y a ${d} j` : d < 365 ? `il y a ${Math.floor(d / 30)} mois` : `il y a ${Math.floor(d / 365)} an${d < 730 ? "" : "s"}`;
};

/* Les missions. `repo` : données en direct et lien ; sans dépôt, la carte reste fixe. */
const MISSIONS = [
  { file: "m-orbitals", repo: "OrbitalsPCRecomp", title: "ORBITALS PC", accent: C.magenta, d1: "Un jeu Switch 2 en natif sur PC,", d2: "sans émulateur. Windows, Linux, Deck.", status: "EN LIGNE" },
  { file: "m-apex", repo: "apex-studio", title: "APEX STUDIO", accent: C.cyan, tag: "Blender 5.3+", d1: "Add-on Blender : les voitures et", d2: "circuits de tes jeux, façon anime.", status: "EN TEST" },
  { file: "m-oga", repo: "open-games-awards", title: "OPEN GAMES AWARDS", accent: C.blue, d1: "Vote, dashboard, recommandations IA", d2: "et profils de joueurs (K-Means).", status: "EN LIGNE" },
  { file: "m-fgo", title: "FGO ARCADE // PORTABLE", accent: C.yellow, d1: "Libérer un jeu d'arcade de sa borne :", d2: "moteur Vulkan maison + lanceur.", status: "CLASSIFIÉ", reward: "60 FPS · saccades ÷ 4" },
  { file: "m-homelab", title: "HOMELAB // NAS + DEBIAN", accent: C.violet, d1: "Stockage fiable + serveur de calcul,", d2: "accès distant chiffré, automatisé.", status: "EN LIGNE", reward: "16 To · 2 disques de marge" },
];

async function gql(query) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, "user-agent": "profile-live" },
    body: JSON.stringify({ query }),
  });
  const body = await res.json();
  if (!body.data || body.errors) throw new Error(JSON.stringify(body.errors || body));
  return body.data;
}

async function load() {
  const since = new Date(Date.now() - 84 * 864e5).toISOString();
  const { user } = await gql(`{ user(login: "${LOGIN}") {
    followers { totalCount }
    contributionsCollection { totalCommitContributions
      contributionCalendar { totalContributions weeks { contributionDays { contributionCount } } } }
    pullRequests(first: 30, orderBy: {field: CREATED_AT, direction: DESC}) { totalCount
      nodes { title state createdAt repository { nameWithOwner isPrivate } } }
    merged: pullRequests(states: MERGED) { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) { totalCount
      nodes { name stargazerCount forkCount pushedAt
        latestRelease { tagName publishedAt }
        languages(first: 6, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name color } } }
        defaultBranchRef { target { ... on Commit { history(since: "${since}", first: 100) { nodes { committedDate messageHeadline } } } } } } }
  } }`);
  return user;
}

const FRAME = (W, H, accent, label, body, extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">
<defs>
<filter id="glow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000" opacity=".28"/></pattern>
<clipPath id="k"><polygon points="0,0 ${W - 28},0 ${W},28 ${W},${H} 28,${H} 0,${H - 28}"/></clipPath>${extra}</defs>
<polygon points="0,0 ${W - 28},0 ${W},28 ${W},${H} 28,${H} 0,${H - 28}" fill="${C.panel}" stroke="${accent}" stroke-opacity=".35" stroke-width="1.5"/>
<g clip-path="url(#k)">${body}<rect width="${W}" height="${H}" fill="url(#scan)"/></g>
<polygon points="1,1 ${W - 28},1 ${W - 1},28 ${W - 1},${H - 1} 28,${H - 1} 1,${H - 28}" fill="none" stroke="${accent}" stroke-width="2.2" stroke-dasharray="140 ${2 * (W + H) - 140}" filter="url(#glow)"><animate attributeName="stroke-dashoffset" from="${2 * (W + H)}" to="0" dur="6s" repeatCount="indefinite"/></polygon>
</svg>
`;
const text = (x, y, size, fill, s, more = "") => `<text x="${x}" y="${y}" font-family="${MONO}" font-size="${size}" fill="${fill}" ${more}>${esc(s)}</text>`;

function mission(m, n, repo) {
  const W = 436, H = 172;
  const history = repo?.defaultBranchRef?.target.history.nodes || [];
  const weeks = Array(12).fill(0);
  history.forEach((c) => { const w = 11 - Math.floor((Date.now() - new Date(c.committedDate)) / (7 * 864e5)); if (w >= 0) weeks[w] += 1; });
  const top = Math.max(1, ...weeks);
  // activité des 12 dernières semaines, à droite du titre
  const bars = repo ? weeks.map((v, i) => {
    const h = Math.max(2, Math.round((v / top) * 30)), x = 318 + i * 8;
    return `<rect x="${x}" y="${72 - h}" width="5" height="${h}" fill="${v ? m.accent : "#1A2A52"}"><animate attributeName="height" values="0;${h}" dur="${0.4 + i * 0.07}s"/><animate attributeName="y" values="72;${72 - h}" dur="${0.4 + i * 0.07}s"/></rect>`;
  }).join("") : `<g transform="translate(386 62)" fill="none" stroke="${m.accent}"><circle r="15" stroke-dasharray="16 7" stroke-width="1.6"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="7s" repeatCount="indefinite"/></circle><path d="M-24 0H-8M8 0H24M0 -24V-8M0 8V24" stroke-opacity=".6"/></g>`;
  const chips = repo
    ? [repo.languages.edges[0]?.node.name, m.tag, repo.stargazerCount ? `★ ${repo.stargazerCount}` : null, repo.latestRelease?.tagName].filter(Boolean)
    : [m.reward];
  let x = 22;
  const row = chips.map((c) => {
    const w = Math.round(c.length * 7.4) + 16;
    const out = `<rect x="${x}" y="141" width="${w}" height="21" fill="#050914" stroke="${m.accent}" stroke-opacity=".55"/>` + text(x + 8, 156, 12, C.yellow, c, `font-weight="700" textLength="${w - 16}" lengthAdjust="spacingAndGlyphs"`);
    x += w + 8;
    return out;
  }).join("");
  const size = m.title.length > 18 ? 23 : 25;
  const title = (fill, dx, phase) => `<text x="22" y="68" font-family="${HEAD}" font-size="${size}" letter-spacing="1" fill="${fill}" opacity=".85">${esc(m.title)}<animateTransform attributeName="transform" type="translate" calcMode="discrete" values="0 0;${dx} 1;${-dx} -1;0 0" keyTimes="0;${phase};${phase + 0.03};1" dur="5s" repeatCount="indefinite"/></text>`;
  const body = `<circle cx="${W - 20}" cy="${H - 10}" r="90" fill="${m.accent}" opacity=".08"/>
${text(22, 28, 12, m.accent, `CONTRAT // 0${n}`, `letter-spacing="3"`)}
<rect x="${W - 150}" y="13" width="118" height="21" fill="none" stroke="${m.accent}"/>
<circle cx="${W - 139}" cy="23.5" r="3" fill="${m.accent}"><animate attributeName="opacity" values="1;.15;1" dur="1.5s" repeatCount="indefinite"/></circle>
${text(W - 85, 28, 11, m.accent, m.status, `text-anchor="middle" letter-spacing="2"`)}
${title(C.magenta, 3, 0.9)}${title(C.cyan, -2, 0.91)}<text x="22" y="68" font-family="${HEAD}" font-size="${size}" letter-spacing="1" fill="${C.ice}">${esc(m.title)}</text>
${text(22, 102, 13, "#9FB4D9", m.d1)}${text(22, 122, 13, "#9FB4D9", m.d2)}
<line x1="22" y1="133" x2="${W - 22}" y2="133" stroke="${m.accent}" stroke-opacity=".35"/>${row}${bars}`;
  return FRAME(W, H, m.accent, `${m.title} : ${m.d1} ${m.d2} ${chips.join(", ")}`, body);
}

function stats(u, repos) {
  const W = 900, H = 168;
  const stars = repos.reduce((s, r) => s + r.stargazerCount, 0), forks = repos.reduce((s, r) => s + r.forkCount, 0);
  const cells = [["ÉTOILES", stars, C.yellow], ["FORKS", forks, C.cyan], ["PULL REQUESTS", u.pullRequests.totalCount, C.magenta],
    ["PR FUSIONNÉES", u.merged.totalCount, C.violet], ["CONTRIB. / 1 AN", u.contributionsCollection.contributionCalendar.totalContributions, C.green], ["ABONNÉS", u.followers.totalCount, C.blue]];
  let body = cells.map(([name, value, colour], i) => {
    const x = 20 + i * 145;
    return `<rect x="${x}" y="16" width="135" height="78" fill="#050914" stroke="${colour}" stroke-opacity=".5"/>
<text x="${x + 67}" y="62" text-anchor="middle" font-family="${HEAD}" font-size="38" fill="${colour}" filter="url(#glow)">${value}<animate attributeName="opacity" calcMode="discrete" values="0;1;.3;1" keyTimes="0;.4;.6;.8" dur="${0.6 + i * 0.18}s"/></text>
${text(x + 67, 84, 10, C.mute, name, `text-anchor="middle" letter-spacing="1.2"`)}`;
  }).join("");
  const sizes = new Map();
  repos.forEach((r) => r.languages.edges.forEach((e) => sizes.set(e.node.name, { size: (sizes.get(e.node.name)?.size || 0) + e.size, color: e.node.color || C.mute })));
  const langs = [...sizes].sort((a, b) => b[1].size - a[1].size).slice(0, 6);
  const total = langs.reduce((s, [, v]) => s + v.size, 0) || 1;
  let x = 20;
  langs.forEach(([name, v], i) => {
    const w = Math.max(3, (v.size / total) * 860);
    body += `<rect x="${x}" y="108" width="${w - 2}" height="10" fill="${v.color}"><animate attributeName="width" values="0;${w - 2}" dur="${0.8 + i * 0.15}s"/></rect>`;
    x += w;
  });
  langs.forEach(([name, v], i) => {
    const lx = 20 + i * 145;
    body += `<rect x="${lx}" y="134" width="9" height="9" fill="${v.color}"/>` + text(lx + 15, 143, 11, C.ice, `${cut(name, 11)} ${Math.round((v.size / total) * 100)}%`);
  });
  return FRAME(W, H, C.cyan, cells.map(([n, v]) => `${n} ${v}`).join(", "), body);
}

function skyline(u) {
  const W = 900, H = 190;
  const weeks = u.contributionsCollection.contributionCalendar.weeks.map((w) => w.contributionDays.reduce((s, d) => s + d.contributionCount, 0));
  const top = Math.max(1, ...weeks), step = 860 / weeks.length;
  let body = `<circle cx="760" cy="56" r="30" fill="${C.magenta}" opacity=".55" filter="url(#glow)"/>`;
  // silhouette de fond, purement décorative : la ville existe même les semaines calmes
  for (let x = 20, i = 0; x < 870; i++) {
    const w = 18 + ((i * 13) % 23), h = 22 + ((i * 37) % 61);
    body += `<rect x="${x}" y="${160 - h}" width="${Math.min(w, 880 - x)}" height="${h}" fill="#0B1431"/>`;
    x += w + 3;
  }
  weeks.forEach((v, i) => {
    const h = 6 + Math.round(Math.sqrt(v / top) * 112), x = 20 + i * step, y = 160 - h;
    const last = i === weeks.length - 1;
    body += `<rect x="${x}" y="${y}" width="${step - 3}" height="${h}" fill="${v ? "#10265A" : "#0C1730"}" stroke="${last ? C.yellow : v ? C.cyan : "#1A2A52"}" stroke-opacity=".8"><animate attributeName="height" values="0;${h}" dur="${0.6 + (i % 9) * 0.1}s"/><animate attributeName="y" values="160;${y}" dur="${0.6 + (i % 9) * 0.1}s"/></rect>`;
    for (let k = 0; v && k < Math.floor(h / 14); k++) {
      body += `<rect x="${x + 3}" y="${y + 6 + k * 14}" width="${Math.max(3, step - 9)}" height="4" fill="${(i + k) % 5 ? C.cyan : C.yellow}" opacity=".7"><animate attributeName="opacity" values=".7;.15;.7" dur="${3 + ((i * 7 + k * 3) % 5)}s" repeatCount="indefinite"/></rect>`;
    }
  });
  body += `<line x1="20" y1="161" x2="880" y2="161" stroke="${C.magenta}" stroke-width="2"/>`
    + text(20, 30, 12, C.cyan, "NIGHT CITY // MON ANNÉE : un immeuble par semaine", `letter-spacing="2"`)
    + text(880, 180, 10, C.yellow, "cette semaine ▲", `text-anchor="end"`);
  return FRAME(W, H, C.magenta, `Contributions des 52 dernières semaines : ${u.contributionsCollection.contributionCalendar.totalContributions}`, body);
}

function feed(u, repos) {
  const events = [];
  u.pullRequests.nodes.filter((p) => !p.repository.isPrivate).forEach((p) => events.push({
    at: p.createdAt, tag: p.state === "MERGED" ? "PR ✓" : p.state === "OPEN" ? "PR …" : "PR ✗",
    colour: p.state === "MERGED" ? C.violet : p.state === "OPEN" ? C.green : C.magenta, where: p.repository.nameWithOwner.split("/")[1], what: p.title }));
  repos.forEach((r) => {
    if (r.latestRelease) events.push({ at: r.latestRelease.publishedAt, tag: "RELEASE", colour: C.yellow, where: r.name, what: r.latestRelease.tagName });
    if (r.name === LOGIN) return;
    const c = r.defaultBranchRef?.target.history.nodes[0];
    if (c) events.push({ at: c.committedDate, tag: "COMMIT", colour: C.cyan, where: r.name, what: c.messageHeadline });
  });
  events.sort((a, b) => b.at.localeCompare(a.at));
  const rows = events.slice(0, 6), W = 900, H = 76 + rows.length * 26;
  let body = text(20, 28, 12, C.green, `${LOGIN.toLowerCase()}@night-city:~$ tail -f signal.log`);
  rows.forEach((e, i) => {
    const y = 58 + i * 26;
    body += `<g>${text(20, y, 13, C.mute, ago(e.at))}${text(150, y, 13, e.colour, `[${e.tag}]`, `font-weight="700"`)}${text(250, y, 13, C.ice, cut(e.where, 22))}${text(440, y, 13, "#9FB4D9", cut(e.what, 56))}
<animate attributeName="opacity" calcMode="discrete" values="0;1" keyTimes="0;${(i + 1) / 8}" dur="3.2s"/></g>`;
  });
  body += `<rect x="20" y="${H - 22}" width="9" height="14" fill="${C.yellow}"><animate attributeName="opacity" calcMode="discrete" values="1;0" dur="1s" repeatCount="indefinite"/></rect>`;
  return FRAME(W, H, C.green, `Derniers signaux : ${rows.map((e) => `${e.tag} ${e.where} ${e.what}`).join(" ; ")}`, body);
}

(async () => {
  const u = await load();
  const repos = u.repositories.nodes;
  fs.mkdirSync(OUT, { recursive: true });
  const files = { stats: stats(u, repos), skyline: skyline(u), feed: feed(u, repos) };
  MISSIONS.forEach((m, i) => (files[m.file] = mission(m, i + 1, repos.find((r) => r.name === m.repo))));
  for (const [name, svg] of Object.entries(files)) fs.writeFileSync(path.join(OUT, `${name}.svg`), svg);
  console.log(Object.keys(files).join(" "));
})().catch((e) => { console.error(e.message); process.exit(1); });
