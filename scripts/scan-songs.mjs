#!/usr/bin/env node
/**
 * 扫描 public/audio，生成 src/data/songs.ts 歌单。
 *
 * 用法:
 *   npm run scan              静默生成
 *   npm run scan -- --report  额外打印文件体积报告（建议单曲 < 25MB）
 *
 * ── 本地音频 ─────────────────────────────────────────────
 *   public/audio/歌手 - 歌名.mp3
 *   public/audio/歌名.mp3
 * 同名伴随文件（可选）:
 *   歌名.lrc       歌词（LRC 时间轴格式）
 *   歌名.txt       歌词（纯文本，按行显示；若发现时间轴也按 LRC 解析）
 *   歌名.jpg/png/webp   封面
 * 支持子目录，子目录名会作为「专辑 / 分类」。
 *
 * ── 外链歌曲（音乐不在仓库里，只放一个描述文件）─────────────
 *   public/audio/如果风还记得.txt
 *   内容是 JSON：
 *   {
 *     "title": "如果风还记得",
 *     "artist": "某某",
 *     "album": "专辑名",            // 可选
 *     "src": "https://example.com/music/xxx.mp3",
 *     "cover": "https://example.com/cover.jpg",   // 可选
 *     "duration": 245,                            // 可选，秒
 *     "lyrics": "https://example.com/xxx.lrc"     // 可选：歌词网址，或直接写歌词文本
 *   }
 * 注意：txt 如果是纯歌词而没有 src 字段，会被当作同名音频的歌词，而不是外链歌曲。
 *
 * ── 手动覆盖 ─────────────────────────────────────────────
 *   public/audio/songs.manual.json
 *   [{ "file": "歌手 - 歌名.mp3", "title": "歌名", "artist": "歌手", "album": "专辑",
 *      "cover": "/audio/xxx.jpg", "lyrics": "/audio/xxx.lrc", "duration": 240 }]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const AUDIO_DIR = path.join(ROOT, "public", "audio");
const OUTPUT = path.join(ROOT, "src", "data", "songs.ts");
const MANUAL = path.join(AUDIO_DIR, "songs.manual.json");

const AUDIO_EXT = new Set([".mp3", ".m4a", ".aac", ".ogg", ".wav", ".flac", ".opus", ".webm"]);
const report = process.argv.includes("--report");

/* ---------------------------- 工具 ---------------------------- */

function walk(dir, base = "") {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const abs = path.join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(abs, rel));
    else out.push({ abs, rel });
  }
  return out;
}

function readAudioDuration(file) {
  // 不依赖 ffmpeg 的粗略时长估算，仅用于列表展示；播放器读到 metadata 后会覆盖。
  try {
    const buf = fs.readFileSync(file);
    if (buf.length > 44 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WAVE") {
      const bytesPerSec = buf.readUInt32LE(28);
      const dataSize = buf.readUInt32LE(40);
      if (bytesPerSec > 0) return Math.round(dataSize / bytesPerSec);
    }
    if (buf.toString("latin1", 0, 3) === "ID3") {
      const size =
        ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
      const audioBytes = buf.length - 10 - size;
      return Math.max(0, Math.round((audioBytes * 8) / 192000));
    }
    if (buf.length > 12 && buf.toString("ascii", 4, 8) === "ftyp") {
      return Math.max(0, Math.round((buf.length * 8) / 128000));
    }
    return 0;
  } catch {
    return 0;
  }
}

function parseName(rel) {
  const ext = path.extname(rel);
  const parts = rel.slice(0, -ext.length).split("/");
  const fileName = parts.pop();
  const album = parts.length ? parts[parts.length - 1] : "";
  // 分类 = public/audio 下的第一层子目录名（audio/娃娃/xxx.mp3 -> 娃娃）
  const category = parts.length ? parts[0] : "";
  const sep = fileName.split(/\s+-\s+/);
  if (sep.length >= 2) {
    return { artist: sep[0].trim(), title: sep.slice(1).join(" - ").trim(), album, category };
  }
  return { artist: "未知歌手", title: fileName.trim(), album, category };
}

const stripExt = (p) => p.replace(/\.[^./]+$/, "");

/** 在 public/audio 下寻找与 baseRel（不含扩展名）同名的伴随文件 */
function sidecar(baseRel, ext) {
  const abs = path.join(AUDIO_DIR, baseRel + ext);
  if (fs.existsSync(abs)) return `/audio/${baseRel.split("/").join("/")}${ext}`;
  return null;
}

function toPublicUrl(rel) {
  return `/audio/${rel.split(path.sep).join("/")}`;
}

/* ---------------------- 歌词文件识别 ---------------------- */

function looksLikeLrc(text) {
  return /^\s*\[\d{1,2}:\d{1,2}(?:[.:]\d{1,3})?\]/m.test(text);
}

/** 把歌词文本转成可读字符串（原样保留，由前端解析 LRC） */
function readLyrics(file) {
  const raw = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  return raw.trim() ? raw : null;
}

/* ---------------------- 外链歌曲描述文件 ---------------------- */

/** 读取一个 .txt：是 JSON 且含 src 则视为外链歌曲，否则返回 null */
function parseLinkFile(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").trim();
  } catch {
    return null;
  }
  if (!raw.startsWith("{")) return null;
  try {
    const json = JSON.parse(raw);
    const src = json.src || json.url;
    if (!src || typeof src !== "string") return null;
    return {
      title: String(json.title || "").trim(),
      artist: String(json.artist || json.singer || "").trim(),
      album: String(json.album || "").trim(),
      src: src.trim(),
      cover: json.cover ? String(json.cover).trim() : null,
      duration: Number(json.duration) || 0,
      lyrics: json.lyrics != null ? json.lyrics : null,
    };
  } catch {
    return null;
  }
}

/** lyrics 可能是网址、相对路径或直接内嵌的歌词文本 */
function resolveLyrics(lyrics) {
  if (lyrics == null) return { lyrics: null, lyricsText: null };
  if (typeof lyrics !== "string") return { lyrics: null, lyricsText: null };
  const v = lyrics.trim();
  if (!v) return { lyrics: null, lyricsText: null };
  const isUrl = /^(https?:)?\/\//i.test(v) || /^\/[^ ]*\.(lrc|txt)$/i.test(v) || /^\.?\/?audio\//i.test(v);
  if (isUrl) return { lyrics: v, lyricsText: null };
  // 内嵌歌词：带换行，或本身带时间轴
  return { lyrics: null, lyricsText: v };
}

/* ---------------------------- 主流程 ---------------------------- */

function makeId(base, taken) {
  let id = base
    .replace(/\.[^./]+$/, "")
    .replace(/[^\w\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase() || "song";
  let n = 2;
  const original = id;
  while (taken.has(id)) id = `${original}-${n++}`;
  taken.add(id);
  return id;
}

function main() {
  const all = walk(AUDIO_DIR);
  const manual = fs.existsSync(MANUAL) ? JSON.parse(fs.readFileSync(MANUAL, "utf8")) : [];
  const manualByFile = new Map(manual.map((m) => [m.file, m]));

  const audioFiles = all.filter((f) => AUDIO_EXT.has(path.extname(f.rel).toLowerCase()));
  const txtFiles = all.filter((f) => path.extname(f.rel).toLowerCase() === ".txt");
  const audioBase = new Set(audioFiles.map((f) => stripExt(f.rel)));
  const taken = new Set();
  const songs = [];
  const warnings = [];

  /* 1. 本地音频 */
  for (const { abs, rel } of audioFiles) {
    const base = stripExt(rel);
    const parsed = parseName(rel);
    const m = manualByFile.get(rel) || {};

    // 歌词：.lrc 优先，其次同名 .txt（但若该 txt 是外链歌曲描述则跳过）
    let lyrics = m.lyrics || null;
    let lyricsText = null;
    if (!lyrics) {
      const lrc = sidecar(base, ".lrc");
      const txt = sidecar(base, ".txt");
      if (lrc) {
        lyrics = lrc;
      } else if (txt) {
        const linkJson = parseLinkFile(path.join(AUDIO_DIR, base + ".txt"));
        if (!linkJson) lyrics = txt;
      }
    }
    if (lyrics && /\.(lrc|txt)$/i.test(lyrics)) {
      const localAbs = path.join(ROOT, "public", lyrics.replace(/^\/+/, ""));
      if (fs.existsSync(localAbs)) lyricsText = readLyrics(localAbs);
    }

    songs.push({
      id: makeId(rel, taken),
      file: rel,
      source: "local",
      src: toPublicUrl(rel),
      title: m.title || parsed.title,
      artist: m.artist || parsed.artist,
      album: m.album || parsed.album || "",
      category: parsed.category,
      cover: m.cover || sidecar(base, ".jpg") || sidecar(base, ".png") || sidecar(base, ".webp"),
      lyrics,
      lyricsText,
      duration: m.duration ?? readAudioDuration(abs),
      size: fs.statSync(abs).size,
    });
  }

  /* 2. 外链歌曲（.txt 里放 JSON） */
  for (const { abs, rel } of txtFiles) {
    if (path.basename(rel) === "songs.manual.json") continue;
    const base = stripExt(rel);
    // 同名音频已存在时，这个 txt 是歌词，不是外链歌曲
    if (audioBase.has(base)) continue;
    const link = parseLinkFile(abs);
    if (!link) continue;

    const parsed = parseName(rel);
    const { lyrics, lyricsText } = resolveLyrics(link.lyrics);
    songs.push({
      id: makeId(rel, taken),
      file: rel,
      source: "link",
      src: link.src,
      title: link.title || parsed.title,
      artist: link.artist || "未知歌手",
      album: link.album || parsed.album || "",
      category: parsed.category,
      cover: link.cover || null,
      lyrics,
      lyricsText,
      duration: link.duration || 0,
      size: 0,
    });
  }

  /* 3. 重名检查 */
  const seen = new Set();
  for (const s of songs) {
    const key = `${s.title}@@${s.artist}`;
    if (seen.has(key)) warnings.push(`重名歌曲：${s.artist} - ${s.title}（${s.file}）`);
    seen.add(key);
  }

  songs.sort((a, b) => a.title.localeCompare(b.title, "zh-Hans-CN"));

  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  const body = `// 此文件由 scripts/scan-songs.mjs 自动生成，请勿手动编辑。
// 需要修正标题/歌手/封面，请在 public/audio/songs.manual.json 中覆盖。
// 外链歌曲：在 public/audio 放一个 .txt，内容为 {"title":"...","src":"https://..."}。
import type { Song } from "@/lib/types";

const songs: Song[] = ${JSON.stringify(songs, null, 2)};

export default songs;
`;
  fs.writeFileSync(OUTPUT, body, "utf8");

  // 运行时索引：页面加载时直接读它，部署后在仓库里新加的歌也能凭它/目录列表被发现。
  // 不写 lyricsText（体积大且会过期），歌词一律按同名 .lrc / .txt 现拉。
  // categories 记录 audio 下所有子目录（哪怕暂时没歌），这样分类标签建好就能看到。
  const categoryDirs = fs
    .readdirSync(AUDIO_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("."))
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
  const index = {
    generatedAt: new Date().toISOString(),
    categories: categoryDirs,
    songs: songs.map((s) => ({ ...s, lyricsText: null })),
  };
  fs.writeFileSync(path.join(AUDIO_DIR, "songs.index.json"), JSON.stringify(index, null, 2), "utf8");

  const localCount = songs.filter((s) => s.source === "local").length;
  const linkCount = songs.length - localCount;
  const withLyrics = songs.filter((s) => s.lyrics || s.lyricsText).length;

  if (report) {
    const mb = (n) => (n / 1024 / 1024).toFixed(1);
    const total = songs.reduce((s, x) => s + x.size, 0);
    console.log(`共 ${songs.length} 首（本地 ${localCount} / 外链 ${linkCount}），合计 ${mb(total)} MB`);
    for (const s of songs) {
      const flag = s.size > 25 * 1024 * 1024 ? "  ⚠ 偏大" : "";
      const lyric = s.lyrics || s.lyricsText ? "  ♪歌词" : "";
      const tag = s.source === "link" ? "  🔗外链" : "";
      console.log(`  ${s.source === "link" ? "   —  " : mb(s.size).padStart(6) + " MB"}  ${s.artist} - ${s.title}${tag}${lyric}${flag}`);
    }
  } else {
    console.log(`[scan] ${songs.length} 首（本地 ${localCount} / 外链 ${linkCount}，含歌词 ${withLyrics}）-> src/data/songs.ts`);
  }
  if (warnings.length) for (const w of warnings) console.warn(`[scan] 提示：${w}`);
}

main();
