// 此文件由 scripts/gen-sources.mjs 自动生成，请勿手动编辑。
// 为 .wav 歌曲列出浏览器兼容的播放源：优先 mp3，其次 wav 兜底。
export type SongSource = { src: string; type: string };

export const songSources: Record<string, SongSource[]> = {};

export default songSources;
