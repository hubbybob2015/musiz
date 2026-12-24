"use client";

import { useEffect, useMemo, useRef } from "react";
import type { LyricLine } from "@/lib/types";
import { activeLineIndex } from "@/lib/lyrics";

export default function LyricsPanel({
  lines,
  currentTime,
  loading,
  hasLyrics,
  onSeek,
  onNudge,
  calibrated,
  onSave,
  onCopy,
  onReset,
}: {
  lines: LyricLine[];
  currentTime: number;
  loading: boolean;
  hasLyrics: boolean;
  onSeek: (t: number) => void;
  /** 校准：把第 index 行锚定到当前播放时间 */
  onNudge?: (index: number) => void;
  /** 已被手动锚定的行 → 时间（秒） */
  calibrated?: Record<number, number>;
  onSave?: () => void;
  onCopy?: () => void;
  onReset?: () => void;
}) {
  const active = useMemo(() => activeLineIndex(lines, currentTime), [lines, currentTime]);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const itemRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    const item = itemRef.current;
    if (!box || !item) return;
    const target = item.offsetTop - box.clientHeight / 2 + item.clientHeight / 2;
    box.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
  }, [active]);

  if (loading) {
    return <div className="lyr lyr-empty">歌词加载中…</div>;
  }

  if (!hasLyrics || !lines.length) {
    return (
      <div className="lyr lyr-empty">
        <span>暂无歌词</span>
        <span className="lyr-tip">
          在 <code>public/audio</code> 里放一个与歌曲同名的 <code>.txt</code> 或 <code>.lrc</code> 即可
        </span>
      </div>
    );
  }

  const anchorCount = calibrated ? Object.keys(calibrated).length : 0;

  return (
    <div className="lyr-wrap">
      <div className="lyr" ref={boxRef}>
        <div className="lyr-inner">
          {lines.map((l, i) => {
            const fixed = calibrated?.[i];
            return (
              <p
                key={`${i}-${l.time}`}
                ref={i === active ? itemRef : undefined}
                className={`lyr-line ${i === active ? "on" : ""} ${l.time >= 0 ? "seekable" : ""} ${
                  fixed != null ? "fixed" : ""
                }`}
                onClick={(e) => {
                  if (!l.time || l.time < 0) return;
                  // Shift + 点击 = 校准：把这一行锚定到当前播放位置
                  if (e.shiftKey && onNudge) {
                    e.preventDefault();
                    onNudge(i);
                    return;
                  }
                  onSeek(l.time);
                }}
                title={
                  onNudge
                    ? "点击跳转 · Shift + 点击：把这行锚定到当前播放位置"
                    : "点击跳转"
                }
              >
                {fixed != null && <i className="lyr-dot" aria-hidden />}
                {l.text}
              </p>
            );
          })}
        </div>
      </div>
      {onNudge && (
        <div className="lyr-tools">
          <span className="lyr-tip-inline">Shift + 点击歌词 = 锚定到当前播放位置</span>
          {anchorCount > 0 && (
            <span className="lyr-count">已锚定 {anchorCount} 行</span>
          )}
          {onCopy && (
            <button className="lyr-tool-btn" onClick={onCopy}>
              复制 LRC
            </button>
          )}
          {onSave && (
            <button className="lyr-tool-btn" onClick={onSave}>
              下载 LRC
            </button>
          )}
          {anchorCount > 0 && onReset && (
            <button className="lyr-tool-btn ghost" onClick={onReset}>
              还原
            </button>
          )}
        </div>
      )}
    </div>
  );
}
