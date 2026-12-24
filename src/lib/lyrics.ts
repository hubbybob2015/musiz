import type { LyricLine } from "./types";

const TIME_TAG = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;

/** 段落标题 / 伴奏说明，例如「【副歌｜六人齐唱】」「**【前奏】**」
 *  注意不能把 `[` 也算作标题：LRC 时间标签 `[00:44.00]` 就是以 `[` 开头的 */
const HEADING_START = /^【/;
/** 角色前缀，例如「A：朋友散落天涯两方」 */
const ROLE_PREFIX = /^[A-FＡ-Ｆ]\s*[:：]\s*/;

/** 去掉 markdown 记号后的文字 */
function plain(line: string) {
  return line
    .replace(/\*\*/g, "")
    .replace(/^#+\s*/, "")
    .trim();
}

/** 整行是否为段落标题（【…】开头），歌词里才会出现「【」 */
function isHeading(line: string) {
  const t = plain(line);
  if (!t) return true;
  // 纯元信息行（[ti:] [ar:] …）交给调用方跳过，不算标题
  if (/^\[[a-zA-Z]+:.*\]$/.test(t)) return false;
  return HEADING_START.test(t);
}

/**
 * 解析歌词文本。
 * - 含 [mm:ss.xx] 时间轴 → 按时间同步（支持一行多时间标签）
 * - 纯文本 → 每行一条，无时间轴（time = -1），由调用方均匀分配
 */
export function parseLyrics(raw: string): LyricLine[] {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines: LyricLine[] = [];
  let hasTiming = false;

  for (const rawLine of text.split("\n")) {
    // 段落标题必须在提取时间标签之前跳过：
    // 「【前奏｜A 低声轻唱】」里的「A 」会被误当成「[分:秒]」
    if (isHeading(rawLine)) continue;

    TIME_TAG.lastIndex = 0;
    const stamps: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = TIME_TAG.exec(rawLine))) {
      const min = Number(m[1]);
      const rest = m[2].replace(":", ".");
      stamps.push(min * 60 + Number(rest));
    }

    let content = plain(rawLine.replace(TIME_TAG, ""));
    // 去掉「A：」「B：」这类轮唱角色前缀
    const role = content.match(ROLE_PREFIX);
    if (role) content = content.slice(role[0].length).trim();

    if (stamps.length) {
      if (!content) continue;
      hasTiming = true;
      for (const t of stamps) lines.push({ time: t, text: content });
    } else if (content) {
      // [ti:xxx] 这类元信息标签跳过
      if (/^\[[a-zA-Z]+:.*\]$/.test(rawLine.trim())) continue;
      lines.push({ time: -1, text: content });
    }
  }

  lines.sort((a, b) => a.time - b.time);

  if (!hasTiming) {
    // 纯文本歌词：按顺序返回，时间由上层按总时长均分
    return lines.filter((l) => l.text);
  }
  return lines.filter((l) => l.text || l.time >= 0);
}

/**
 * 把无时间轴的纯文本歌词均匀分布到整首歌，让它跟着播放滚动。
 */
export function spreadLyrics(lines: LyricLine[], duration: number): LyricLine[] {
  if (!lines.length) return lines;
  if (lines.every((l) => l.time >= 0)) return lines;
  const total = duration > 5 ? duration : lines.length * 4;
  const step = total / (lines.length + 1);
  return lines.map((l, i) => ({ time: (i + 1) * step, text: l.text }));
}

/** 二分查找当前应高亮的行下标 */
export function activeLineIndex(lines: LyricLine[], t: number): number {
  if (!lines.length) return -1;
  let lo = 0;
  let hi = lines.length - 1;
  let res = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= t) {
      res = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return res;
}
