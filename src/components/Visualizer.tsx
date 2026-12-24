"use client";

import { useEffect, useRef, useState } from "react";

export type VisualId =
  | "bars"
  | "mirror"
  | "wave"
  | "dots"
  | "blocks"
  | "radial"
  | "line"
  | "stairs"
  | "dual"
  | "cube"
  | "tunnel"
  | "ring3d"
  | "particles"
  | "beams"
  | "streak"
  | "space"
  | "spectrum";

export type VisualPreset = {
  id: VisualId;
  name: string;
  hint: string;
  is3d?: boolean;
};

export const VISUALS: VisualPreset[] = [
  { id: "bars", name: "彩虹律动", hint: "彩色渐变均衡器" },
  { id: "mirror", name: "对称镜像", hint: "以中线为轴上下对称" },
  { id: "wave", name: "正弦波浪", hint: "霓虹流动的声波" },
  { id: "dots", name: "跳跃圆点", hint: "彩虹音符上下弹跳" },
  { id: "blocks", name: "阶梯方块", hint: "像素风的彩色阶梯" },
  { id: "radial", name: "环形扩散", hint: "彩色光束向外辐射" },
  { id: "line", name: "极简细线", hint: "克制的极细粒子线" },
  { id: "stairs", name: "阶梯攀升", hint: "从左到右逐级升高" },
  { id: "dual", name: "双轨对唱", hint: "上下两条各自的节奏" },
  { id: "particles", name: "粒子星尘", hint: "光点漂浮、闪烁、汇聚" },
  { id: "beams", name: "光辐射", hint: "多道彩色光束交叠扫动" },
  { id: "streak", name: "流动线条", hint: "流线在空间中穿梭" },
  { id: "space", name: "星际穿越", hint: "星流向纵深飞驰" },
  { id: "cube", name: "3D 立方柱", hint: "有厚度的立体柱阵", is3d: true },
  { id: "tunnel", name: "3D 隧道", hint: "向纵深延伸的立体空间", is3d: true },
  { id: "ring3d", name: "3D 环绕", hint: "倾斜的立体环绕光环", is3d: true },
  { id: "spectrum", name: "真实频谱", hint: "读取歌曲实时频段，需同源音频" },
];

const BAR_COUNTS: Partial<Record<VisualId, number>> = {
  bars: 52,
  mirror: 44,
  blocks: 30,
  radial: 60,
  line: 68,
  stairs: 26,
  dual: 34,
  cube: 28,
  tunnel: 30,
  ring3d: 40,
  wave: 9,
  dots: 22,
  spectrum: 36,
  particles: 46,
  beams: 14,
  streak: 26,
  space: 40,
};

function seeded(i: number, salt = 1) {
  const x = Math.sin(i * 12.9898 * salt + 78.233) * 43758.5453;
  return Math.abs(x - Math.floor(x));
}

/** 真实频谱：从 <audio> 取频段数据。跨域音频读不到时会自动忽略 */
function useRealSpectrum(active: boolean, playing: boolean) {
  const refs = useRef<HTMLSpanElement[]>([]);
  const graph = useRef<{ ctx: AudioContext; analyser: AnalyserNode; data: Uint8Array } | null>(null);
  const silentFrames = useRef(0);
  const fake = useRef(false);
  const [fallback, setFallback] = useState(false);
  const fallbackRef = useRef(false);
  useEffect(() => {
    fallbackRef.current = fallback;
  }, [fallback]);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let attached = false;
    let t = 0;
    silentFrames.current = 0;
    setFallback(false);

    const attach = () => {
      const el = document.querySelector("audio");
      if (!el || attached) return;
      try {
        const Ctx: typeof AudioContext | undefined =
          (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        // 已经接入过分析器的 audio 不能再 createMediaElementSource 第二次，
        // 因此把图缓存到元素上，切换风格时复用同一个 AudioContext
        const cached = (el as any).__musizGraph as { ctx: AudioContext; analyser: AnalyserNode } | undefined;
        let analyser: AnalyserNode;
        if (cached) {
          analyser = cached.analyser;
          cached.ctx.resume().catch(() => {});
        } else {
          const src = ctx.createMediaElementSource(el);
          analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.8;
          src.connect(analyser);
          analyser.connect(ctx.destination);
          (el as any).__musizGraph = { ctx, analyser };
          ctx.resume().catch(() => {});
        }
        graph.current = { ctx, analyser, data: new Uint8Array(analyser.frequencyBinCount) };
        attached = true;
      } catch {
        // 跨域音频（无 CORS 头）无法接入分析器，保持静默降级
      }
    };

    const tick = (now: number) => {
      const g = graph.current;
      const spans = refs.current;
      if (g && spans.length) {
        g.analyser.getByteFrequencyData(g.data);
        // 跨域音频（无 CORS 头）在分析器里几乎恒为 0，检测到后改用 CSS 伪频谱
        let sum = 0;
        let peak = 0;
        for (let i = 0; i < g.data.length; i++) {
          sum += g.data[i];
          if (g.data[i] > peak) peak = g.data[i];
        }
        const silent = peak < 8 || sum / g.data.length < 1.5;
        if (playing && silent) {
          if (++silentFrames.current >= 40) fake.current = true;
        } else if (!silent) {
          silentFrames.current = 0;
          fake.current = false;
        }
        if (fake.current !== fallbackRef.current) setFallback(fake.current);

        const n = spans.length;
        if (fake.current) {
          const tt = now / 1000;
          for (let i = 0; i < n; i++) {
            const phase = i / n;
            const v =
              Math.abs(Math.sin(tt * 2.1 + phase * 7)) * 0.55 +
              Math.abs(Math.sin(tt * 3.7 + phase * 13)) * 0.3 +
              0.12;
            const vv = playing ? Math.min(1, v) : 0.06;
            spans[i].style.setProperty("--v", vv.toFixed(3));
            spans[i].style.filter = `saturate(${(100 + vv * 60).toFixed(0)}%) brightness(${(75 + vv * 55).toFixed(0)}%)`;
          }
        } else {
          for (let i = 0; i < n; i++) {
            // 对数取样，低频更细、高频合并，视觉更自然
            const idx = Math.floor(Math.pow(i / n, 1.6) * g.data.length);
            const v = g.data[idx] / 255;
            spans[i].style.setProperty("--v", (playing ? v : v * 0.15).toFixed(3));
            // 强度也参与亮度，低频更亮，颜色更有层次
            spans[i].style.filter = `saturate(${(100 + v * 60).toFixed(0)}%) brightness(${(75 + v * 55).toFixed(0)}%)`;
          }
        }
      } else if (playing) {
        attach();
      } else {
        for (const s of spans) s.style.setProperty("--v", "0.08");
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      // 只解除引用，不关闭 AudioContext：audio 元素上保留了同一个图，
      // 再次切回「真实频谱」时可以立即复用。
      graph.current = null;
    };
  }, [active, playing]);

  return { refs, fallback };
}

export default function Visualizer({
  id,
  playing,
}: {
  id: VisualId;
  playing: boolean;
}) {
  const { refs: spectrumRefs, fallback: spectrumFallback } = useRealSpectrum(id === "spectrum", playing);
  const count = BAR_COUNTS[id] ?? 32;
  const bars = Array.from({ length: count }, (_, i) => i);
  // 色相：沿横向铺开 300°，形成整条彩虹；再叠加一点随机偏移让颜色更活泼
  const hue = (i: number) => Math.round((i / Math.max(1, count - 1)) * 300 + (seeded(i, 11) - 0.5) * 18);

  return (
    <div className={`viz viz-${id} ${playing ? "playing" : "paused"}`} aria-hidden>
      {id === "spectrum" ? (
        <div className={`viz-spectrum ${spectrumFallback ? "is-fallback" : ""}`} title={spectrumFallback ? "当前音频为跨域外链，浏览器不允许读取频谱，已自动切换为模拟律动" : undefined}>
          {bars.map((i) => (
            <span
              key={i}
              ref={(el) => {
                if (el) spectrumRefs.current[i] = el;
              }}
              className="viz-spec-bar"
              style={{ ["--hue" as any]: hue(i) }}
            />
          ))}
        </div>
      ) : id === "radial" ? (
        <div className="viz-radial">
          {bars.map((i) => (
            <span
              key={i}
              className="viz-radial-bar"
              style={{
                ["--hue" as any]: hue(i),
                ["--rot" as any]: `${(i / count) * 360}deg`,
                animationDelay: `${seeded(i) * 0.9}s`,
                animationDuration: `${0.7 + seeded(i, 2) * 0.7}s`,
              }}
            />
          ))}
        </div>
      ) : id === "ring3d" ? (
        <div className="viz-ring3d">
          <div className="viz-ring3d-turn">
            {bars.map((i) => (
              <span
                key={i}
                className="viz-ring3d-bar"
                style={{
                  ["--hue" as any]: hue(i),
                  ["--rot" as any]: `${(i / count) * 360}deg`,
                  animationDelay: `${(seeded(i, 4) * 0.8).toFixed(3)}s`,
                  animationDuration: `${(0.7 + seeded(i, 6) * 0.6).toFixed(3)}s`,
                  ["--h" as any]: `${(0.3 + seeded(i, 5) * 0.7).toFixed(3)}`,
                }}
              />
            ))}
          </div>
        </div>
      ) : id === "particles" ? (
        <div className="viz-particles">
          {bars.map((i) => (
            <span
              key={i}
              className="viz-particle"
              style={{
                ["--hue" as any]: hue(i),
                ["--x" as any]: `${(seeded(i, 13) * 100).toFixed(2)}%`,
                ["--y" as any]: `${(seeded(i, 17) * 100).toFixed(2)}%`,
                left: `${(seeded(i, 13) * 100).toFixed(2)}%`,
                top: `${(seeded(i, 17) * 100).toFixed(2)}%`,
                width: `${(3 + seeded(i, 19) * 7).toFixed(1)}px`,
                height: `${(3 + seeded(i, 19) * 7).toFixed(1)}px`,
                animationDelay: `${(seeded(i, 23) * 2.4).toFixed(2)}s`,
                animationDuration: `${(1.6 + seeded(i, 29) * 2.8).toFixed(2)}s`,
              }}
            />
          ))}
          <span className="viz-nebula" />
        </div>
      ) : id === "beams" ? (
        <div className="viz-beams">
          <span className="viz-beam-core" />
          {bars.map((i) => (
            <span
              key={i}
              className="viz-beam"
              style={{
                ["--hue" as any]: hue(i),
                ["--ang" as any]: `${(-46 + (i / Math.max(1, count - 1)) * 92).toFixed(1)}deg`,
                animationDelay: `${(seeded(i, 31) * 1.4).toFixed(2)}s`,
                animationDuration: `${(1.5 + seeded(i, 37) * 1.6).toFixed(2)}s`,
              }}
            />
          ))}
        </div>
      ) : id === "streak" ? (
        <div className="viz-streak">
          {bars.map((i) => (
            <span
              key={i}
              className="viz-streak-line"
              style={{
                ["--hue" as any]: hue(i),
                top: `${(6 + seeded(i, 41) * 88).toFixed(2)}%`,
                width: `${(20 + seeded(i, 43) * 60).toFixed(0)}%`,
                animationDelay: `${(seeded(i, 47) * 2.2).toFixed(2)}s`,
                animationDuration: `${(1.4 + seeded(i, 53) * 1.8).toFixed(2)}s`,
                opacity: 0.35 + seeded(i, 59) * 0.6,
              }}
            />
          ))}
        </div>
      ) : id === "space" ? (
        <div className="viz-space">
          <span className="viz-space-core" />
          {bars.map((i) => {
            const a = (i / count) * Math.PI * 2 + seeded(i, 61) * 0.3;
            const dist = 1;
            return (
              <span
                key={i}
                className="viz-star"
                style={{
                  ["--hue" as any]: hue(i),
                  ["--dx" as any]: `${(Math.cos(a) * 46).toFixed(1)}%`,
                  ["--dy" as any]: `${(Math.sin(a) * 42).toFixed(1)}%`,
                  ["--rot-z" as any]: `${(a * 180 / Math.PI).toFixed(1)}deg`,
                  animationDelay: `${(-seeded(i, 67) * 3).toFixed(2)}s`,
                  animationDuration: `${(1.1 + seeded(i, 71) * 1.3).toFixed(2)}s`,
                }}
              />
            );
          })}
        </div>
      ) : (
        <div className={`viz-track viz-track-${id}`}>
          {bars.map((i) => (
            <span
              key={i}
              className="viz-bar"
              style={{
                animationDelay: `${(seeded(i) * 1.1).toFixed(3)}s`,
                animationDuration: `${(0.62 + seeded(i, 3) * 0.75).toFixed(3)}s`,
                ["--h" as any]: `${(0.25 + seeded(i, 5) * 0.75).toFixed(3)}`,
                ["--lift" as any]: `${(6 + seeded(i, 7) * 16).toFixed(1)}px`,
                ["--hue" as any]: hue(i),
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
