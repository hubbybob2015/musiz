import type { Song } from "@/lib/types";

export type SongWithSources = Song & { sources?: { src: string; type: string }[] };

const AUDIO_EXT = /\.(mp3|m4a|aac|ogg|wav|flac|opus|webm)$/i;

const stripExt = (name: string) => name.replace(/\.[^./]+$/, "");
const encodePath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

/** 从 /audio/xxx/yyy.mp3 拿到库内相对路径 xxx/yyy.mp3 */
export function relFromSrc(src: string) {
  const i = src.indexOf("/audio/");
  return i >= 0 ? src.slice(i + "/audio/".length) : null;
}

function parseName(file: string) {
  const ext = file.match(/\.[^./]+$/)?.[0] ?? "";
  const parts = file.slice(0, file.length - ext.length).split("/");
  const fileName = parts.pop() ?? "";
  const sep = fileName.split(/\s+-\s+/);
  if (sep.length >= 2) return { artist: sep[0].trim(), title: sep.slice(1).join(" - ").trim() };
  return { artist: "未知歌手", title: fileName.trim() };
}

/**
 * 把一个 GitHub 目录（一层）的文件列表拼成歌曲。
 * dirRel 相对 public/audio，"" 表示根目录。已存在的歌曲跳过。
 */
export function songsFromDir(
  files: { path: string; size?: number }[],
  dirRel: string,
  existing: Song[]
): SongWithSources[] {
  const rels: string[] = [];
  const sizeOf = new Map<string, number>();
  for (const f of files) {
    const norm = f.path.replace(/\\/g, "/");
    const i = norm.indexOf("public/audio/");
    if (i < 0) continue;
    const rel = norm.slice(i + "public/audio/".length);
    if (!rel || rel.includes("/")) continue; // 子目录交给递归
    rels.push(rel);
    if (typeof f.size === "number") sizeOf.set(rel, f.size);
  }

  const have = new Set(existing.map((s) => relFromSrc(s.src) ?? s.file));
  const dir = dirRel ? `${dirRel}/` : "";
  const out: SongWithSources[] = [];

  for (const rel of rels) {
    if (!AUDIO_EXT.test(rel)) continue;
    const full = dir + rel;
    if (have.has(full)) continue;
    const base = stripExt(rel);
    const pick = (ext: string) => rels.find((r) => r === base + ext) ?? null;
    const lrc = pick(".lrc");
    const txt = pick(".txt");
    const cover = pick(".jpg") ?? pick(".png") ?? pick(".webp");
    const parsed = parseName(rel);
    out.push({
      id: `repo-${full}`,
      file: full,
      source: "local",
      src: `/audio/${encodePath(full)}`,
      title: parsed.title,
      artist: parsed.artist,
      album: dirRel,
      category: dirRel.split("/")[0],
      cover: cover ? `/audio/${encodePath(dir + cover)}` : null,
      lyrics: lrc || txt ? `/audio/${encodePath(dir + (lrc ?? txt)!)}` : null,
      lyricsText: null,
      duration: 0,
      size: sizeOf.get(rel) ?? 0,
    });
  }
  return out;
}

export type GitRepo = { owner: string; repo: string; branch: string };

/** 解析 github.com/owner/repo 得到仓库信息 */
export function parseRepoUrl(url: string | undefined | null): GitRepo | null {
  if (!url) return null;
  const m = url.match(/github\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?(?:[/#].*)?$/i);
  if (!m) return null;
  return { owner: m[1], repo: m[2], branch: "" };
}

type TreeNode = { path: string; type: string; size?: number };

/** 拉取仓库里 public/audio 的完整文件树 */
async function listAudioTree(repo: GitRepo, branch: string): Promise<TreeNode[]> {
  const api = `https://api.github.com/repos/${repo.owner}/${repo.repo}/git/trees/${branch}?recursive=1`;
  const res = await fetch(api, { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error(`GitHub API ${res.status}`);
  const data = await res.json();
  const tree: TreeNode[] = data.tree ?? [];
  return tree.filter((n) => n.path === "public/audio" || n.path.startsWith("public/audio/"));
}

/**
 * 把线上目录树变成歌曲列表：
 * - 每个目录单独调用 songsFromDir，这样同名文件在不同专辑里不会串
 */
export function songsFromTree(nodes: TreeNode[], existing: Song[]): SongWithSources[] {
  const byDir = new Map<string, { path: string; size?: number }[]>();
  for (const n of nodes) {
    const i = n.path.indexOf("public/audio/");
    if (i < 0) continue;
    const rel = n.path.slice(i + "public/audio/".length);
    const slash = rel.lastIndexOf("/");
    const dir = slash >= 0 ? rel.slice(0, slash) : "";
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir)!.push({ path: n.path, size: n.size });
  }

  let acc = existing;
  for (const [dir, files] of byDir) {
    const fresh = songsFromDir(files, dir, acc);
    if (fresh.length) acc = [...acc, ...fresh];
  }
  return acc.length > existing.length ? acc : [];
}

/** 部署后新增的歌：从 GitHub 拉一次目录树，找出构建时没扫到的音频 */
export async function fetchNewSongs(
  repoUrl: string | undefined | null,
  branch: string | undefined | null,
  initial: Song[]
): Promise<{ songs: SongWithSources[]; note: string }> {
  const repo = parseRepoUrl(repoUrl);
  if (!repo) return { songs: [], note: "" };
  const br = branch || repo.branch || "main";
  try {
    const nodes = await listAudioTree(repo, br);
    return { songs: songsFromTree(nodes, initial), note: "" };
  } catch (e) {
    return { songs: [], note: (e as Error).message };
  }
}

export type DiscoverResult = {
  songs: SongWithSources[];
  /** 新发现（此前没有）的歌曲数 */
  added: number;
  /** 来源说明：index / github / 空 */
  from: "index" | "github" | "";
  /** 索引里记录的 audio 子目录（可能暂时没歌） */
  categories: string[];
  note: string;
};

/** 线上运行时索引：public/audio/songs.index.json（npm run scan 生成） */
async function fetchRuntimeIndex(): Promise<{ songs: SongWithSources[]; categories: string[] }> {
  try {
    // 加时间戳参数，避免 CDN 缓存住旧索引：新歌加进来后刷新就能看到
    const res = await fetch(`/audio/songs.index.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return { songs: [], categories: [] };
    const data = await res.json();
    const list = Array.isArray(data?.songs) ? data.songs : Array.isArray(data) ? data : [];
    const cats = Array.isArray(data?.categories) ? data.categories.filter((c: unknown) => typeof c === "string") : [];
    return {
      songs: list.filter((s: Song) => s && typeof s.src === "string") as SongWithSources[],
      categories: cats,
    };
  } catch {
    return { songs: [], categories: [] };
  }
}

function mergeSongs(base: SongWithSources[], extra: SongWithSources[]): SongWithSources[] {
  const keyOf = (s: Song) => {
    const rel = relFromSrc(s.src);
    return rel ?? `${s.title}@@${s.artist}`;
  };
  const map = new Map<string, SongWithSources>();
  for (const s of base) map.set(keyOf(s), s);
  let changed = false;
  for (const s of extra) {
    const k = keyOf(s);
    if (!map.has(k)) {
      map.set(k, s);
      changed = true;
    }
  }
  return changed ? [...map.values()].sort((a, b) => a.title.localeCompare(b.title, "zh-Hans-CN")) : base;
}

/**
 * 运行时发现：让「把歌拖进 public/audio 并 push」就能在页面看到，不必重新构建。
 * 依次尝试：
 *   1. 构建时扫到的歌（initialSongs，保证离线也有）
 *   2. 线上索引 songs.index.json（包含 push 时新增的歌）
 *   3. GitHub 目录树（索引落后时兜底，需要 NEXT_PUBLIC_REPO_URL）
 */
export async function discoverSongs(
  repoUrl: string | undefined | null,
  branch: string | undefined | null,
  initial: SongWithSources[]
): Promise<DiscoverResult> {
  let songs = initial;
  let from: DiscoverResult["from"] = "";
  let note = "";

  const runtime = await fetchRuntimeIndex();
  const indexed = runtime.songs;
  // 索引里记录的目录（含暂时没歌的），用于让分类标签先出现
  const dirs = new Set<string>(runtime.categories);

  if (indexed.length) {
    const merged = mergeSongs(songs, indexed);
    if (merged !== songs) {
      songs = merged;
      from = "index";
    }
    for (const s of indexed) {
      const c = typeof s.category === "string" ? s.category : "";
      if (c) dirs.add(c);
    }
  }

  if (repoUrl) {
    const { songs: treeSongs, note: treeNote } = await fetchNewSongs(repoUrl, branch, songs);
    if (treeSongs.length > songs.length) {
      songs = treeSongs as SongWithSources[];
      from = "github";
    }
    note = treeNote;
  }

  return {
    songs,
    added: songs.length - initial.length,
    from,
    categories: [...dirs],
    note,
  };
}
