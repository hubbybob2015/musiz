"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LyricLine, Song } from "@/lib/types";
import type { SongWithSources } from "@/lib/repo";
export type { SongWithSources } from "@/lib/repo";
import { discoverSongs } from "@/lib/repo";
import { fmtTime } from "@/lib/format";
import { parseLyrics, spreadLyrics } from "@/lib/lyrics";
import Icon from "./Icon";
import Visualizer, { VISUALS, type VisualId } from "./Visualizer";
import LyricsPanel from "./LyricsPanel";
import CategorySheet from "./CategorySheet";
import { ALL_ID, categoryOf } from "@/lib/categories";

type Mode = "off" | "all" | "one";

export default function Player({
  songs: initialSongs,
  repoUrl,
  branch = "main",
}: {
  songs: SongWithSources[];
  repoUrl?: string;
  branch?: string;
}) {
  // 部署后在仓库里新增的歌曲（构建时没扫到），运行时从索引 / GitHub 补进来
  const [songs, setSongs] = useState<SongWithSources[]>(initialSongs);
  const [repoNote, setRepoNote] = useState("");
  const [extraDirs, setExtraDirs] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    discoverSongs(repoUrl, branch, initialSongs).then(({ songs: merged, added, categories, note }) => {
      if (cancelled) return;
      if (categories.length) setExtraDirs(categories);
      if (added > 0) {
        setSongs(merged);
        setRepoNote(`已自动加载 ${added} 首新歌（无需重新编译）`);
      } else if (note && !initialSongs.length) {
        setRepoNote(`读取仓库失败：${note}`);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repoUrl, branch]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [mode, setMode] = useState<Mode>("all");
  const [shuffle, setShuffle] = useState(false);
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [toast, setToast] = useState("");
  const [seeking, setSeeking] = useState(false);
  const [visual, setVisual] = useState<VisualId>("bars");
  const [vizOpen, setVizOpen] = useState(false);
  const playerRef = useRef<HTMLDivElement | null>(null);

  // 把播放条实际高度写进 CSS 变量，让歌词区与底部留白始终避开它
  useEffect(() => {
    const el = playerRef.current;
    if (!el) return;
    const apply = () => {
      // .player 外层的高度 = 播放条本体 + 底部 12px 间距，都算进预留高度里
      const h = el.getBoundingClientRect().height;
      document.documentElement.style.setProperty("--player-h", `${Math.ceil(h)}px`);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    window.addEventListener("resize", apply);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", apply);
    };
  }, []);
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsSource, setLyricsSource] = useState<string | null>(null);

  const current = index >= 0 ? songs[index] : undefined;

  /* ---------- 歌单（勾选） ---------- */
  // 勾选结果只存本机浏览器；一首都没勾时退化为「全部歌曲」，保证打开就能播
  const [picked, setPicked] = useState<string[]>([]);
  const [pickedLoaded, setPickedLoaded] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("musiz.picked");
      const arr = raw ? JSON.parse(raw) : null;
      setPicked(Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : []);
    } catch {
      setPicked([]);
    }
    setPickedLoaded(true);
  }, []);

  useEffect(() => {
    if (!pickedLoaded) return;
    try {
      localStorage.setItem("musiz.picked", JSON.stringify(picked));
    } catch {}
  }, [picked, pickedLoaded]);

  // 播放队列：勾选过的歌（按全部歌曲中的顺序），空则用全部歌曲
  const queue = useMemo(() => {
    if (!picked.length) return songs;
    const set = new Set(picked);
    return songs.filter((s) => set.has(s.id));
  }, [songs, picked]);

  // 主页面列表 = 队列 + 搜索过滤；i 是在 songs 里的下标（播放要用）
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return queue
      .map((s) => ({ s, i: songs.indexOf(s) }))
      .filter(
        ({ s }) =>
          !q ||
          s.title.toLowerCase().includes(q) ||
          s.artist.toLowerCase().includes(q) ||
          s.album.toLowerCase().includes(q)
      );
  }, [queue, songs, query]);

  const togglePick = useCallback((id: string) => {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const pickAllIn = useCallback(
    (categoryId: string, on: boolean) => {
      const ids = songs
        .filter((s) => categoryId === ALL_ID || categoryOf(s) === categoryId)
        .map((s) => s.id);
      setPicked((prev) => {
        const set = new Set(prev);
        for (const id of ids) (on ? set.add(id) : set.delete(id));
        return [...set];
      });
    },
    [songs]
  );

  const clearCategory = useCallback(
    (categoryId: string) => pickAllIn(categoryId, false),
    [pickAllIn]
  );

  /* ---------- 主题 ---------- */
  useEffect(() => {
    const saved = (localStorage.getItem("musiz.theme") as "dark" | "light" | null) ?? null;
    const initial = saved ?? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
    setTheme(initial);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("musiz.theme", theme);
  }, [theme]);

  /* ---------- 律动条风格（记住上次选择） ---------- */
  useEffect(() => {
    const saved = localStorage.getItem("musiz.visual") as VisualId | null;
    if (saved && VISUALS.some((v) => v.id === saved)) setVisual(saved);
  }, []);

  useEffect(() => {
    localStorage.setItem("musiz.visual", visual);
  }, [visual]);

  const activeVisual = VISUALS.find((v) => v.id === visual) ?? VISUALS[0];

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout((flash as any)._t);
    (flash as any)._t = window.setTimeout(() => setToast(""), 2000);
  }, []);

  /* ---------- 播放控制 ---------- */
  const pickNext = useCallback(
    (from: number, dir: 1 | -1, auto = false) => {
      const n = queue.length;
      if (n === 0) return -1;
      const at = queue.indexOf(songs[from]);
      if (n === 1) return auto && mode === "one" ? from : -1;
      if (auto && mode === "one") return from;
      if (shuffle) {
        let k = at;
        while (k === at && n > 1) k = Math.floor(Math.random() * n);
        return songs.indexOf(queue[k]);
      }
      let k = (at < 0 ? 0 : at) + dir;
      if (k >= n) k = 0;
      if (k < 0) k = n - 1;
      return songs.indexOf(queue[k]);
    },
    [queue, songs, mode, shuffle]
  );

  const playAt = useCallback(
    (i: number) => {
      if (i < 0 || i >= songs.length) return;
      setIndex(i);
      setTime(0);
      setPlaying(true);
    },
    [songs.length]
  );

  // 切换曲目后加载并播放
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !current) return;
    const list = current.sources ?? [];
    if (list.length) {
      // 多格式音源：<source> 由 React 渲染，这里清掉 src 再 load 让它重新选源
      el.removeAttribute("src");
      el.load();
    } else {
      el.src = current.src;
    }
    el.currentTime = 0;
    if (playing) {
      el.play().catch((e) => {
        // 浏览器自动播放策略或文件缺失
        setPlaying(false);
        flash(e?.name === "NotAllowedError" ? "请再点一次播放按钮" : "音频加载失败");
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  /* ---------- 歌词加载 ---------- */
  // 歌词永远优先按「音频同名的 .lrc / .txt」从线上拉取：
  // 这样在仓库里改歌词、换时间轴都不需要重新构建。
  // 只有内嵌歌词（外链曲）且拿不到同名文件时才回退到内嵌文本。
  useEffect(() => {
    let cancelled = false;
    setLyrics([]);
    setLyricsSource(null);
    if (!current) {
      setLyricsLoading(false);
      return;
    }

    const base = current.src.replace(/\.[^./]+$/, "");
    const candidates = [`${base}.lrc`, `${base}.txt`];
    if (current.lyrics && !candidates.includes(current.lyrics)) candidates.push(current.lyrics);

    setLyricsLoading(true);
    (async () => {
      let firstText: string | null = null;
      let firstUrl = "";
      for (const u of candidates) {
        try {
          const r = await fetch(u);
          if (!r.ok) continue;
          const text = await r.text();
          if (cancelled) return;
          const parsed = parseLyrics(text);
          // 空的或全被过滤掉的文件跳过，继续找下一个
          if (!parsed.length) continue;
          if (!firstText) {
            firstText = text;
            firstUrl = u;
          }
          // 带时间轴的 LRC 优先，找到就立刻用
          if (parsed.some((l) => l.time >= 0)) {
            setLyrics(parsed);
            setLyricsSource(decodeURIComponent(u.split("/").pop() || u));
            setLyricsLoading(false);
            return;
          }
        } catch {
          /* 换下一个候选 */
        }
      }

      if (cancelled) return;
      if (firstText) {
        setLyrics(parseLyrics(firstText));
        setLyricsSource(decodeURIComponent(firstUrl.split("/").pop() || firstUrl));
      } else if (current.lyricsText) {
        setLyrics(parseLyrics(current.lyricsText));
        setLyricsSource(`${current.title}.txt`);
      }
      setLyricsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // 纯文本歌词没有时间轴，按总时长均匀铺开，让它跟着滚动
  const timedLyrics = useMemo(
    () => (lyrics.length ? spreadLyrics(lyrics, duration) : []),
    [lyrics, duration]
  );

  /* ---------- 歌词手动校准 ---------- */
  // 每首歌单独保存在 localStorage：{ 行号: 秒 }
  const calKey = current ? `musiz.cal.${current.id}` : "";
  const [calib, setCalib] = useState<Record<number, number>>({});

  useEffect(() => {
    if (!calKey) return;
    try {
      const raw = localStorage.getItem(calKey);
      setCalib(raw ? JSON.parse(raw) : {});
    } catch {
      setCalib({});
    }
  }, [calKey]);

  // 应用校准：手动锚定过的行用新时间，未锚定的行按相邻锚点线性插值
  const displayLyrics = useMemo(() => {
    if (!timedLyrics.length) return timedLyrics;
    const anchors = Object.keys(calib)
      .map((k) => ({ i: Number(k), t: calib[Number(k)] }))
      .filter((a) => Number.isFinite(a.t))
      .sort((a, b) => a.i - b.i);
    if (!anchors.length) return timedLyrics;

    const next = timedLyrics.map((l, i) => {
      const hit = anchors.find((a) => a.i === i);
      return { ...l, time: hit ? hit.t : l.time };
    });
    // 两个锚点之间的行按原间距比例缩放，让整段跟着锚点走
    for (let k = 0; k + 1 < anchors.length; k++) {
      const a = anchors[k];
      const b = anchors[k + 1];
      const origA = timedLyrics[a.i].time;
      const origB = timedLyrics[b.i].time;
      const spanA = b.t - a.t;
      const spanO = origB - origA;
      for (let i = a.i + 1; i < b.i; i++) {
        const ratio = spanO > 0 ? (timedLyrics[i].time - origA) / spanO : (i - a.i) / (b.i - a.i);
        next[i].time = Math.round((a.t + Math.max(0, Math.min(1, ratio)) * spanA) * 100) / 100;
      }
    }
    // 锚点之前的行保持原样；锚点之后的行按最后锚点平移
    const lastA = anchors[anchors.length - 1];
    const shift = lastA.t - timedLyrics[lastA.i].time;
    for (let i = lastA.i + 1; i < next.length; i++) {
      next[i].time = Math.round((timedLyrics[i].time + shift) * 100) / 100;
    }
    // 保证时间单调递增，避免高亮回跳
    let prev = -1;
    for (let i = 0; i < next.length; i++) {
      if (next[i].time <= prev) next[i].time = prev + 0.01;
      prev = next[i].time;
    }
    return next;
  }, [timedLyrics, calib]);

  // Shift + 点击：把这一行锚定到当前播放时间
  const nudgeLine = useCallback(
    (i: number) => {
      const el = audioRef.current;
      if (!el || !calKey) return;
      const t = Math.round(el.currentTime * 100) / 100;
      setCalib((prev) => {
        const nextCal = { ...prev, [i]: t };
        try {
          localStorage.setItem(calKey, JSON.stringify(nextCal));
        } catch {}
        return nextCal;
      });
      const mm = Math.floor(t / 60);
      const ss = String(Math.floor(t % 60)).padStart(2, "0");
      flash(`第 ${i + 1} 行锚定到 ${mm}:${ss}`);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [calKey]
  );

  const saveLrc = useCallback(() => {
    if (!displayLyrics.length || !current) return;
    const pad = (n: number) => String(Math.floor(n)).padStart(2, "0");
    const body = displayLyrics
      .map((l) => {
        const t = Math.max(0, l.time);
        const m = Math.floor(t / 60);
        const s = t - m * 60;
        return `[${pad(m)}:${s.toFixed(2).padStart(5, "0")}]${l.text}`;
      })
      .join("\n");
    const header = `[ti:${current.title}]\n[ar:${current.artist}]\n[al:${current.album}]\n[by:MUSIZ]\n\n`;
    const blob = new Blob([header + body], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${current.title}.lrc`;
    a.click();
    URL.revokeObjectURL(a.href);
    flash("已导出 LRC，文件在你的下载目录里");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayLyrics, current]);

  // 复制成可直接粘贴进歌词文件的纯 LRC
  const copyLrc = useCallback(() => {
    const body = displayLyrics
      .map((l) => {
        const t = Math.max(0, l.time);
        const m = Math.floor(t / 60);
        const s = t - m * 60;
        return `[${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}]${l.text}`;
      })
      .join("\n");
    navigator.clipboard?.writeText(body).then(
      () => flash("LRC 已复制，可直接粘贴进歌词文件"),
      () => flash("复制失败，请改用「导出 LRC」")
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayLyrics]);

  const resetCalib = useCallback(() => {
    if (calKey) {
      try {
        localStorage.removeItem(calKey);
      } catch {}
    }
    setCalib({});
    flash("已还原原始时间轴");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calKey]);

  const hasTiming = lyrics.some((l) => l.time >= 0);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) el.play().catch(() => setPlaying(false));
    else el.pause();
  }, [playing]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = volume;
    el.muted = muted;
  }, [volume, muted]);

  // Media Session：锁屏 / 蓝牙耳机 / 系统媒体面板控制
  useEffect(() => {
    if (!("mediaSession" in navigator) || !current) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: current.artist,
      album: current.album || "MUSIZ",
      artwork: current.cover
        ? [{ src: current.cover, sizes: "512x512", type: "image/jpeg" }]
        : [],
    });
    navigator.mediaSession.setActionHandler("play", () => setPlaying(true));
    navigator.mediaSession.setActionHandler("pause", () => setPlaying(false));
    navigator.mediaSession.setActionHandler("previoustrack", () => playAt(pickNext(index, -1)));
    navigator.mediaSession.setActionHandler("nexttrack", () => playAt(pickNext(index, 1)));
  }, [current, index, pickNext, playAt]);

  // 键盘快捷键
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!current && queue.length) playAt(songs.indexOf(queue[0]));
        else setPlaying((p) => !p);
      } else if (e.code === "ArrowRight" && e.shiftKey) {
        playAt(pickNext(index, 1));
      } else if (e.code === "ArrowLeft" && e.shiftKey) {
        playAt(pickNext(index, -1));
      } else if (e.code === "ArrowDown" && e.shiftKey) {
        // Shift + 上/下 切换律动条风格
        const at = VISUALS.findIndex((v) => v.id === visual);
        setVisual(VISUALS[(at + 1) % VISUALS.length].id);
        flash("律动条切换");
      } else if (e.code === "ArrowUp" && e.shiftKey) {
        const at = VISUALS.findIndex((v) => v.id === visual);
        setVisual(VISUALS[(at - 1 + VISUALS.length) % VISUALS.length].id);
        flash("律动条切换");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, index, songs, queue, playAt, pickNext, visual, flash]);

  if (songs.length === 0) {
    return (
      <>
        <div className="app">
          <header className="topbar">
            <div className="brand">
              <div className="brand-mark"><Icon name="music" size={16} /></div>
              MUSIZ
            </div>
            <div style={{ marginLeft: "auto" }}>
              <ThemeButton theme={theme} onToggle={() => setTheme(theme === "dark" ? "light" : "dark")} />
            </div>
          </header>
          <main className="main">
            <section className="stage">
              <div className="cover-wrap">
                <div className="cover-fallback"><Icon name="music" size={90} /></div>
              </div>
              <div>
                <h1 className="now-title">还没有歌曲</h1>
                <p className="now-sub">
                  把音频放进仓库的 public/audio/ 并 push，刷新页面即可
                </p>
              </div>
            </section>
            <section>
              <div className="section-head">
                <h2>歌单</h2>
                <span>0 首</span>
              </div>
              <div className="empty">
                <Icon name="music" size={28} />
                <div>
                  把 <code>.mp3</code> / <code>.m4a</code> / <code>.flac</code> 放进
                  <code>public/audio/</code>
                  <br />
                  文件名建议：<code>歌手 - 歌名.mp3</code>
                  <br />
                  然后运行 <code>npm run scan</code> 生成歌单
                </div>
              </div>
            </section>
          </main>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark"><Icon name="music" size={16} /></div>
            MUSIZ
          </div>
          <label className="search">
            <Icon name="search" size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索歌曲、歌手、专辑"
              aria-label="搜索"
            />
          </label>
          <button
            className={`category-btn ${picked.length ? "has-pick" : ""}`}
            onClick={() => setSheetOpen(true)}
            title="打开歌曲分类"
            aria-label="歌曲分类"
          >
            <Icon name="list" size={17} />
            <span className="category-btn-text">歌曲分类</span>
            {picked.length > 0 && <span className="category-badge">{picked.length}</span>}
          </button>
          <ThemeButton theme={theme} onToggle={() => setTheme(theme === "dark" ? "light" : "dark")} />
        </header>

        <main className="main">
          <section className={`stage ${playing ? "spinning" : ""}`}>
            <div className="cover-wrap">
              {current?.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={current.cover} alt={current.title} />
              ) : (
                <div className="cover-fallback">
                  {(current?.title || "MUSIZ").slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>
            <div>
              <h1 className="now-title">{current?.title ?? "选择一首歌"}</h1>
              <p className="now-sub">
                {current ? [current.artist, current.album].filter(Boolean).join(" · ") : `${songs.length} 首歌待播放`}
              </p>
            </div>
            <div className="viz-box">
              <Visualizer id={visual} playing={playing} />
              <button
                className="viz-caption viz-switch"
                onClick={() => setVizOpen((o) => !o)}
                aria-expanded={vizOpen}
                title="切换律动条风格（Shift + ↑ / ↓）"
              >
                律动条 · <b>{activeVisual.name}</b> ▾
              </button>

              {vizOpen && (
                <>
                  <div className="viz-backdrop" onClick={() => setVizOpen(false)} />
                  <div className="viz-panel" role="dialog" aria-label="律动条设置">
                    <div className="viz-panel-head">
                      <strong>律动条风格</strong>
                      <span>选一个，随时可换</span>
                    </div>
                    <div className="viz-grid">
                      {VISUALS.map((v, i) => (
                        <button
                          key={v.id}
                          className={`viz-option ${v.id === visual ? "on" : ""}`}
                          onClick={() => {
                            setVisual(v.id);
                            setVizOpen(false);
                          }}
                          title={v.hint}
                        >
                          <span className="viz-option-no">{String(i + 1).padStart(2, "0")}</span>
                          {v.is3d && <span className="viz-option-3d">3D</span>}
                          <Visualizer id={v.id} playing={playing} />
                          <span className="viz-option-name">{v.name}</span>
                          <span className="viz-option-hint">{v.hint}</span>
                        </button>
                      ))}
                    </div>
                    {visual === "spectrum" && (
                      <p className="viz-note">
                        真实频谱需要音频与网页同源才能读取。歌曲放在 GitHub 仓库里默认可用；
                        若以后改成跨域外链（对象存储），会自动退化为静默状态。
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="lyrics-sheet">
              <div className="lyr-head">
                <strong>歌词</strong>
                {lyricsSource && (
                  <span>
                    {lyricsSource}
                    {!hasTiming && lyrics.length > 0 && " · 纯文本，已按时长分布"}
                  </span>
                )}
              </div>
              <LyricsPanel
                lines={displayLyrics}
                currentTime={time}
                loading={lyricsLoading}
                hasLyrics={!!current}
                onNudge={nudgeLine}
                calibrated={calib}
                onSave={saveLrc}
                onCopy={copyLrc}
                onReset={resetCalib}
                onSeek={(t) => {
                  const el = audioRef.current;
                  if (!el) return;
                  el.currentTime = t;
                  setTime(t);
                }}
              />
            </div>
          </section>

          <section>
            <div className="section-head">
              <h2>{query.trim() ? "搜索结果" : "歌单"}</h2>
              <span>
                {query.trim()
                  ? `${filtered.length} 首`
                  : picked.length
                    ? `已选 ${picked.length} 首`
                    : `全部 ${songs.length} 首`}
              </span>
              {!query.trim() && picked.length > 0 && (
                <button className="section-link" onClick={() => setPicked([])}>
                  清空
                </button>
              )}
              <button className="section-link" onClick={() => setSheetOpen(true)}>
                分类
              </button>
            </div>
            {repoNote && <div className="repo-note">{repoNote}</div>}

            {filtered.length === 0 ? (
              query.trim() ? (
                <div className="empty">没有匹配 “{query}” 的歌曲</div>
              ) : (
                <div className="empty">
                  <Icon name="music" size={26} />
                  <div>
                    歌单里还没有歌
                    <br />
                    点「歌曲分类」去勾选想听的歌
                  </div>
                </div>
              )
            ) : (
              <div className="list">
                {filtered.map(({ s, i }, pos) => {
                  const active = i === index;
                  return (
                    <button
                      key={s.id}
                      className={`row ${active ? "active" : ""}`}
                      onClick={() => {
                        if (active) setPlaying((p) => !p);
                        else playAt(i);
                      }}
                      title={`${s.artist} - ${s.title}`}
                    >
                      <span className="row-idx">{active && playing ? "▮▮" : pos + 1}</span>
                      <span className="row-thumb">
                        {s.cover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={s.cover} alt="" loading="lazy" />
                        ) : (
                          s.title.slice(0, 1)
                        )}
                      </span>
                      <span className="row-text">
                        <span className="row-title">{s.title}</span>
                        <span className="row-meta">
                          {s.artist}
                          {s.album ? ` · ${s.album}` : ""}
                        </span>
                      </span>
                      <span className="row-dur">{fmtTime(s.duration)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>

      <div className="player" ref={playerRef}>
        <div className="player-inner">
          <div className="player-now">
            <div className="player-thumb">
              {current?.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={current.cover} alt="" />
              ) : (
                (current?.title ?? "M").slice(0, 1)
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="player-title">{current?.title ?? "未选择歌曲"}</div>
              <div className="player-artist">{current?.artist ?? "—"}</div>
            </div>
          </div>

          <div className="player-center">
            <div className="controls">
              <button
                className={`ctrl ${shuffle ? "on" : ""}`}
                onClick={() => setShuffle((v) => !v)}
                title="随机播放"
                aria-pressed={shuffle}
              >
                <Icon name="shuffle" size={17} />
              </button>
              <button
                className="ctrl"
                onClick={() => playAt(pickNext(index, -1))}
                disabled={!queue.length}
                title="上一首"
              >
                <Icon name="prev" size={19} />
              </button>
              <button
                className="ctrl play"
                onClick={() => {
                  if (!current) playAt(queue.length ? songs.indexOf(queue[0]) : 0);
                  else setPlaying((p) => !p);
                }}
                title={playing ? "暂停" : "播放"}
                aria-label={playing ? "暂停" : "播放"}
              >
                <Icon name={playing ? "pause" : "play"} size={22} />
              </button>
              <button
                className="ctrl"
                onClick={() => playAt(pickNext(index, 1))}
                disabled={!queue.length}
                title="下一首"
              >
                <Icon name="next" size={19} />
              </button>
              <button
                className={`ctrl ${mode !== "off" ? "on" : ""}`}
                onClick={() => setMode((m) => (m === "off" ? "all" : m === "all" ? "one" : "off"))}
                title={mode === "off" ? "顺序播放" : mode === "all" ? "列表循环" : "单曲循环"}
              >
                <Icon name={mode === "one" ? "repeat-one" : "repeat"} size={17} />
              </button>
            </div>

            <div className="progress-row">
              <span>{fmtTime(seeking ? time : time || 0)}</span>
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.1}
                value={Math.min(time, duration || 0)}
                style={{ ["--pct" as any]: `${duration ? (time / duration) * 100 : 0}%` }}
                onChange={(e) => {
                  setSeeking(true);
                  setTime(Number(e.target.value));
                }}
                onPointerUp={() => {
                  const el = audioRef.current;
                  if (el && duration) el.currentTime = Math.min(time, duration);
                  setSeeking(false);
                }}
                onKeyUp={() => {
                  const el = audioRef.current;
                  if (el && duration) el.currentTime = Math.min(time, duration);
                  setSeeking(false);
                }}
                aria-label="播放进度"
              />
              <span>{fmtTime(duration)}</span>
            </div>
          </div>

          <div className="player-right">
            <div className="volume">
              <button
                className="ctrl"
                onClick={() => setMuted((m) => !m)}
                title={muted ? "取消静音" : "静音"}
                style={{ width: 30, height: 30 }}
              >
                <Icon name={muted || volume === 0 ? "mute" : "volume"} size={17} />
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={muted ? 0 : volume}
                style={{ ["--pct" as any]: `${(muted ? 0 : volume) * 100}%` }}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  setMuted(v === 0);
                }}
                aria-label="音量"
              />
            </div>
          </div>
        </div>
      </div>

      {toast && <div className="toast">{toast}</div>}

      {sheetOpen && (
        <CategorySheet
          songs={songs}
          picked={picked}
          extraDirs={extraDirs}
          onToggle={togglePick}
          onPickAll={pickAllIn}
          onClearCategory={clearCategory}
          onClose={() => setSheetOpen(false)}
        />
      )}

      <audio
        ref={audioRef}
        preload="metadata"
        src={current?.sources?.length ? undefined : current?.src}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          if (!audioRef.current?.ended) setPlaying(false);
        }}
        onTimeUpdate={(e) => {
          if (!seeking) setTime(e.currentTarget.currentTime);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d)) setDuration(d);
        }}
        onEnded={() => {
          const n = pickNext(index, 1, true);
          if (n === -1) setPlaying(false);
          else playAt(n);
        }}
        onError={() => {
          if (!current) return;
          setPlaying(false);
          flash("这首歌加载失败，请检查文件是否存在");
        }}
      >
        {current?.sources?.map((s) => (
          <source key={s.src} src={s.src} type={s.type} />
        ))}
      </audio>
    </>
  );
}

function ThemeButton({ theme, onToggle }: { theme: "dark" | "light"; onToggle: () => void }) {
  return (
    <button className="icon-btn" onClick={onToggle} title="切换主题" aria-label="切换主题">
      <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
    </button>
  );
}
