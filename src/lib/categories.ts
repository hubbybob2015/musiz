import type { Song } from "@/lib/types";

/** 从 /audio/xxx/yyy.mp3 或 file 字段反推分类（public/audio 下第一层子目录） */
export function categoryOf(song: Song): string {
  if (typeof song.category === "string") return song.category;
  const src = song.src;
  const i = src.indexOf("/audio/");
  const rel = i >= 0 ? src.slice(i + "/audio/".length) : song.file;
  const parts = decodeURIComponent(rel).split("/");
  return parts.length > 1 ? parts[0] : "";
}

export type Category = {
  /** 目录名，"" 代表根目录（未分类） */
  id: string;
  /** 显示名 */
  name: string;
  /** 该分类下歌曲数 */
  count: number;
};

export const ALL_ID = "__all__";

/**
 * 汇总分类：第一个永远是「全部歌曲」，其后按 audio 下子目录顺序排列。
 * 目录名即分类名，无需额外配置。
 */
export function listCategories(songs: Song[], extraDirs: string[] = []): Category[] {
  const counts = new Map<string, number>();
  for (const s of songs) {
    const c = categoryOf(s);
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  // 没有歌的目录也列出来（方便先建好分类标签，再往里放歌）
  for (const d of extraDirs) if (d && !counts.has(d)) counts.set(d, 0);
  const subs = [...counts.entries()]
    .filter(([id]) => id)
    .sort(([a], [b]) => a.localeCompare(b, "zh-Hans-CN"))
    .map(([id, count]) => ({ id, name: id, count }));

  return [{ id: ALL_ID, name: "全部歌曲", count: songs.length }, ...subs];
}

/** 某个分类下的歌曲（保持传入顺序） */
export function songsInCategory(songs: Song[], categoryId: string): Song[] {
  if (categoryId === ALL_ID) return songs;
  return songs.filter((s) => categoryOf(s) === categoryId);
}
