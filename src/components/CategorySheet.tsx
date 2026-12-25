"use client";

import { useEffect, useMemo, useState } from "react";
import type { Song } from "@/lib/types";
import { fmtTime } from "@/lib/format";
import { ALL_ID, categoryOf, listCategories, songsInCategory } from "@/lib/categories";
import Icon from "./Icon";

export default function CategorySheet({
  songs,
  picked,
  extraDirs = [],
  onToggle,
  onPickAll,
  onClearCategory,
  onClose,
}: {
  songs: Song[];
  picked: string[];
  extraDirs?: string[];
  onToggle: (id: string) => void;
  onPickAll: (categoryId: string, on: boolean) => void;
  onClearCategory: (categoryId: string) => void;
  onClose: () => void;
}) {
  const [active, setActive] = useState<string>(ALL_ID);
  const [closing, setClosing] = useState(false);

  const categories = useMemo(() => listCategories(songs, extraDirs), [songs, extraDirs]);
  const inCategory = useMemo(() => songsInCategory(songs, active), [songs, active]);
  const pickedSet = useMemo(() => new Set(picked), [picked]);
  const pickedInCategory = inCategory.filter((s) => pickedSet.has(s.id)).length;

  const close = () => {
    setClosing(true);
    // 等退场动画播完再真正卸载
    window.setTimeout(onClose, 200);
  };

  // Esc 关闭；打开期间锁住背后页面滚动
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className="sheet-backdrop" onClick={close} />
      <div
        className={`sheet ${closing ? "closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="歌曲分类"
      >
        <div className="sheet-grab" onClick={close} aria-hidden="true">
          <span />
        </div>

        <div className="sheet-head">
          <div>
            <strong>歌曲分类</strong>
            <span>
              {picked.length ? `已选 ${picked.length} 首` : "勾选后显示在主页面歌单"}
            </span>
          </div>
          <button className="sheet-done" onClick={close}>
            完成
          </button>
        </div>

        <div className="sheet-tabs" role="tablist" aria-label="分类标签">
          {categories.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={c.id === active}
              className={`sheet-tab ${c.id === active ? "on" : ""}`}
              onClick={() => setActive(c.id)}
            >
              {c.name}
              <em>{c.count}</em>
            </button>
          ))}
        </div>

        {inCategory.length > 0 && (
          <div className="sheet-actions">
            <span>
              {active === ALL_ID ? "全部歌曲" : active} · 已勾选 {pickedInCategory}/{inCategory.length}
            </span>
            <div>
              <button
                onClick={() => onPickAll(active, true)}
                disabled={pickedInCategory === inCategory.length}
              >
                全选
              </button>
              <button
                onClick={() => onClearCategory(active)}
                disabled={pickedInCategory === 0}
              >
                取消勾选
              </button>
            </div>
          </div>
        )}

        <div className="sheet-list">
          {inCategory.length === 0 ? (
            <div className="empty">
              <Icon name="music" size={26} />
              <div>
                {active === ALL_ID ? (
                  "还没有歌曲"
                ) : (
                  <>
                    「{active}」分类下还没有歌曲
                    <br />
                    把音频放进 <code>public/audio/{active}/</code> 即可
                  </>
                )}
              </div>
            </div>
          ) : (
            inCategory.map((s) => {
              const on = pickedSet.has(s.id);
              return (
                <button
                  key={s.id}
                  className={`pick-row ${on ? "on" : ""}`}
                  onClick={() => onToggle(s.id)}
                  aria-pressed={on}
                >
                  <span className="pick-box" aria-hidden="true">
                    {on && (
                      <svg viewBox="0 0 24 24" width="14" height="14">
                        <path
                          d="M5 12.5l4.5 4.5L19 7.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </span>
                  <span className="pick-thumb">
                    {s.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.cover} alt="" loading="lazy" />
                    ) : (
                      s.title.slice(0, 1)
                    )}
                  </span>
                  <span className="pick-text">
                    <span className="pick-title">{s.title}</span>
                    <span className="pick-meta">
                      {s.artist}
                      {active === ALL_ID && categoryOf(s) ? ` · ${categoryOf(s)}` : ""}
                    </span>
                  </span>
                  <span className="pick-dur">{fmtTime(s.duration)}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}
