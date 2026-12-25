export type SongSource = "local" | "link";

export type Song = {
  id: string;
  /** 音频文件名，或外链歌曲的描述文件名 */
  file: string;
  /** local = 仓库内音频，link = 外部网址 */
  source: SongSource;
  src: string;
  title: string;
  artist: string;
  album: string;
  /** 分类目录名（public/audio 下的第一层子目录，如「娃娃」）；根目录为空串 */
  category?: string;
  cover: string | null;
  /** 歌词文件地址（.lrc / .txt 或网址），需前端拉取 */
  lyrics: string | null;
  /** 构建时就已读取的歌词原文（.txt 内嵌或本地文件） */
  lyricsText: string | null;
  duration: number;
  size: number;
};

/** 解析后的一行歌词 */
export type LyricLine = {
  time: number; // 秒，无时间轴时为 -1
  text: string;
};
