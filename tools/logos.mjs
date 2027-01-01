// One list of real brand logos for the whole site. Writes
//   blender/textures/logos.png + logos.json   the key caps of the 3D scene
//   src/assets/logos.svg + src/logos.json     one sharp vector sheet for the page
// Sources: Iconify "logos" (CC0), Simple Icons (CC0), Devicon (MIT), LobeHub icons (MIT), svgl (MIT) and Harwinder's own products.
// The marks are shown unchanged and belong to their owners.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const req = createRequire(import.meta.url);
const packs = Object.fromEntries(['logos', 'simple-icons', 'devicon'].map((n) => [n, req(`@iconify-json/${n}/icons.json`)]));
const BONE = '#f2ecdf', INK = '#1a1713';

// name: [source, size in the cell 0..1, colour for one-colour marks]
const MARKS = {
  openai: ['logos:openai-icon', 0.94], claude: ['logos:claude-icon', 0.96], groq: ['devicon:groq', 0.86], langchain: ['logos:langchain-icon', 0.86],
  langgraph: ['lobe:langgraph-color', 1.12], mcp: ['simple-icons:modelcontextprotocol', 0.94], chroma: ['logos:chroma', 1],
  python: ['logos:python', 0.94], fastapi: ['logos:fastapi-icon', 0.92], javascript: ['logos:javascript', 0.84], typescript: ['logos:typescript-icon', 0.84],
  react: ['logos:react', 1], electron: ['logos:electron', 0.98], postgresql: ['logos:postgresql', 0.96], redis: ['logos:redis', 0.94],
  supabase: ['logos:supabase-icon', 0.9], pydantic: ['logos:pydantic-icon', 0.94], ffmpeg: ['logos:ffmpeg-icon', 0.86],
  aws: ['logos:aws', 1], workers: ['logos:cloudflare-workers-icon', 0.94], render: ['simple-icons:render', 0.8], vercel: ['logos:vercel-icon', 0.86],
  docker: ['logos:docker-icon', 1], git: ['logos:git-icon', 0.92], github: ['simple-icons:github', 0.92], actions: ['logos:github-actions', 0.94],
  kubernetes: ['logos:kubernetes', 0.96], prometheus: ['logos:prometheus', 0.92], grafana: ['logos:grafana', 0.96], jwt: ['logos:jwt-icon', 0.9], oauth: ['logos:oauth', 0.94],
  n8n: ['logos:n8n-icon', 1.02], make: ['lobe:make-color', 0.98], zapier: ['logos:zapier-icon', 0.9], zoho: ['logos:zoho', 1.04], recruitly: ['file:recruitly.webp', 0.86],
  trello: ['logos:trello', 0.84], notion: ['logos:notion-icon', 0.92], hubspot: ['simple-icons:hubspot', 0.9, '#ff7a59'], powerbi: ['logos:microsoft-power-bi', 0.9],
  excel: ['file:microsoft-excel.svg', 0.92], sheets: ['simple-icons:googlesheets', 0.92, '#34a853'],
  apollo: ['file:apollo.svg', 0.9], anthropic: ['logos:anthropic-icon', 0.94], ibm: ['logos:ibm', 1.06],
  streamlit: ['logos:streamlit', 1], youtube: ['logos:youtube-icon', 1], remotion: ['file:remotion.svg', 1], tanstack: ['simple-icons:tanstack', 0.94],
  threejs: ['logos:threejs', 0.94], tailwind: ['logos:tailwindcss-icon', 1],
  syllorbit: ['file:syllorbit.svg', 1.1, null, INK], vyntravio: ['file:vyntravio.png', 1.3, null, '#14171f'], harvionyx: ['file:harvionyx.png', 1.04, null, INK],
};
const IN_SCENE = ['claude', 'openai', 'langchain', 'python', 'typescript', 'react', 'docker', 'aws', 'workers', 'github', 'n8n', 'zapier', 'electron',
  'fastapi', 'streamlit', 'groq', 'youtube', 'remotion', 'ffmpeg', 'tanstack', 'threejs', 'tailwind', 'syllorbit', 'vyntravio', 'harvionyx'];
const ON_PAGE = Object.keys(MARKS).filter((n) => !['syllorbit', 'vyntravio', 'harvionyx', 'streamlit', 'youtube', 'tanstack', 'threejs', 'tailwind', 'github'].includes(n));

/** every mark as { inner, box } with ids that cannot collide */
async function read(name) {
  const [source, , tint] = MARKS[name];
  const [pack, id] = source.split(':');
  let inner, box;
  if (packs[pack]) {
    const set = packs[pack], icon = set.icons[id];
    box = `${icon.left ?? 0} ${icon.top ?? 0} ${icon.width ?? set.width ?? 16} ${icon.height ?? set.height ?? 16}`;
    inner = icon.body;
  } else if (id.endsWith('.svg') || pack === 'lobe') {
    const svg = readFileSync(pack === 'lobe' ? `node_modules/@lobehub/icons-static-svg/icons/${id}.svg` : `blender/logos/${id}`, 'utf8').replace(/<\?xml[^>]*>|<!--[\s\S]*?-->|<title>[\s\S]*?<\/title>/g, '');
    const head = svg.match(/<svg[^>]*>/)[0];
    const size = (k) => head.match(new RegExp(`\\s${k}="([\\d.]+)`))?.[1];
    box = head.match(/viewBox="([^"]+)"/)?.[1] ?? `0 0 ${size('width')} ${size('height')}`;
    const keep = ['fill', 'fill-rule', 'stroke'].map((k) => head.match(new RegExp(`\\s${k}="([^"]+)"`))).filter(Boolean).map((m) => m[0]).join('');
    inner = `<g${keep}>${svg.slice(svg.indexOf(head) + head.length, svg.lastIndexOf('</svg>'))}</g>`;
  } else {
    const img = sharp(`blender/logos/${id}`).resize(pack === 'file' && id.endsWith('.webp') ? 160 : 512, null, { withoutEnlargement: true });
    const { data, info } = await img.png({ palette: true }).toBuffer({ resolveWithObject: true });
    box = `0 0 ${info.width} ${info.height}`;
    inner = `<image width="${info.width}" height="${info.height}" href="data:image/${info.format};base64,${data.toString('base64')}"/>`;
  }
  if (tint) inner = inner.replaceAll('currentColor', tint);
  inner = inner.replaceAll('currentColor', INK);
  const ids = [...new Set([...inner.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))].sort((a, b) => b.length - a.length);
  ids.forEach((old, i) => {
    const now = `${name}${i}`;
    inner = inner.replaceAll(`id="${old}"`, `id="${now}"`).replaceAll(`url(#${old})`, `url(#${now})`).replaceAll(`href="#${old}"`, `href="#${now}"`);
  });
  return { inner: inner.replace(/\s+/g, ' ').replace(/> </g, '><').replace(/(\d\.\d{3})\d+/g, '$1'), box };
}
const marks = Object.fromEntries(await Promise.all(Object.keys(MARKS).map(async (n) => [n, await read(n)])));
/** the mark centred in a square cell; `room` is the part of the cell that a size of 1 fills */
const cell = (name, x, y, size, room) => {
  const s = size * room * MARKS[name][1];
  return `<svg x="${+(x + (size - s) / 2).toFixed(2)}" y="${+(y + (size - s) / 2).toFixed(2)}" width="${+s.toFixed(2)}" height="${+s.toFixed(2)}" viewBox="${marks[name].box}">${marks[name].inner}</svg>`;
};
const NS = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"';

// ---- key caps in the scene: 5 x 5 opaque cells in the colour of the cap
const N = 5, C = 256;
const at = (i) => [i % N, Math.floor(i / N)];
mkdirSync('blender/textures', { recursive: true });
const big = IN_SCENE.map((n, i) => { const [x, y] = at(i); return `<rect x="${x * C}" y="${y * C}" width="${C}" height="${C}" fill="${MARKS[n][3] ?? BONE}"/>${cell(n, x * C, y * C, C, 0.64)}`; }).join('');
await sharp(Buffer.from(`<svg ${NS} width="${N * C}" height="${N * C}">${big}</svg>`), { unlimited: true }).png().toFile('blender/textures/logos.png');
writeFileSync('blender/textures/logos.json', JSON.stringify({ cells: N, at: Object.fromEntries(IN_SCENE.map((n, i) => [n, at(i)])) }));

// ---- the page: one sheet, 64 units per cell, no background
const COLS = 8, P = 64;
const rows = Math.ceil(ON_PAGE.length / COLS);
writeFileSync('src/assets/logos.svg', `<svg ${NS} viewBox="0 0 ${COLS * P} ${rows * P}" width="${COLS * P}" height="${rows * P}">${ON_PAGE.map((n, i) => cell(n, (i % COLS) * P, Math.floor(i / COLS) * P, P, 0.86)).join('')}</svg>`);
writeFileSync('src/logos.json', JSON.stringify({ cols: COLS, rows, at: Object.fromEntries(ON_PAGE.map((n, i) => [n, [i % COLS, Math.floor(i / COLS)]])) }));
console.log('page sheet', (statSync('src/assets/logos.svg').size / 1024).toFixed(0), 'KB,', ON_PAGE.length, 'marks;', 'scene sheet', IN_SCENE.length, 'marks');
for (const n of Object.keys(MARKS)) if (marks[n].inner.length > 5000) console.log('  large:', n, marks[n].inner.length);
