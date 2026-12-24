import fs from "node:fs";
import path from "node:path";

// 为 .wav 歌曲提供一个浏览器兼容的播放源（mp3），wav 作为兜底
const AUDIO_DIR = path.resolve("public/audio");
const ALT = [
  { ext: ".mp3", type: "audio/mpeg" },
  { ext: ".m4a", type: "audio/mp4" },
  { ext: ".ogg", type: "audio/ogg" },
];

function walk(dir, base = "") {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walk(path.join(dir, e.name), rel));
    else out.push(rel);
  }
  return out;
}

const files = walk(AUDIO_DIR);
const map = {};
for (const rel of files) {
  if (path.extname(rel).toLowerCase() !== ".wav") continue;
  const base = rel.replace(/\.[^./]+$/, "");
  const alt = ALT.map((f) => files.find((x) => x === base + f.ext)).find(Boolean);
  if (!alt) continue;
  const type = ALT.find((f) => alt.endsWith(f.ext)).type;
  const enc = (p) => "/audio/" + p.split("/").map(encodeURIComponent).join("/");
  map[enc(rel)] = [
    { src: enc(alt), type },
    { src: enc(rel), type: "audio/wav" },
  ];
}

const body = `// 此文件由 scripts/gen-sources.mjs 自动生成，请勿手动编辑。
// 为 .wav 歌曲列出浏览器兼容的播放源：优先 mp3，其次 wav 兜底。
export type SongSource = { src: string; type: string };

export const songSources: Record<string, SongSource[]> = ${JSON.stringify(map, null, 2)};

export default songSources;
`;

fs.mkdirSync("src/data", { recursive: true });
fs.writeFileSync("src/data/sources.ts", body, "utf8");
console.log(`[sources] ${Object.keys(map).length} 首 wav 有兼容源 -> src/data/sources.ts`);
