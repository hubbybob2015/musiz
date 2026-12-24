export default function Icon({
  name,
  size = 20,
  filled = false,
}: {
  name:
    | "play" | "pause" | "prev" | "next" | "shuffle" | "repeat" | "repeat-one"
    | "volume" | "mute" | "search" | "sun" | "moon" | "music" | "list";
  size?: number;
  filled?: boolean;
}) {
  const p: Record<string, React.ReactNode> = {
    play: <path d="M8 5.5v13l11-6.5-11-6.5z" />,
    pause: <path d="M7.5 5h3.2v14H7.5zM13.3 5h3.2v14h-3.2z" />,
    prev: <path d="M18 5.5v13L8.5 12 18 5.5zM6 5h2v14H6z" />,
    next: <path d="M6 5.5v13L15.5 12 6 5.5zM16 5h2v14h-2z" />,
    shuffle: (
      <>
        <path d="M16 4.5l4 3-4 3z" />
        <path d="M16 13.5l4 3-4 3z" />
        <path
          d="M4 6h3.2c1.6 0 2.6.8 3.5 2.2l2.6 4.3c1 1.6 2 2.5 3.8 2.5H20M4 18h3.2c1.6 0 2.6-.8 3.5-2.2M20 6h-3.9c-1.8 0-2.8.9-3.8 2.5"
          fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
        />
      </>
    ),
    repeat: (
      <>
        <path
          d="M6 8.5A4.5 4.5 0 0110.5 4H17M18 15.5A4.5 4.5 0 0113.5 20H7"
          fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
        />
        <path d="M15 1.8l3.4 2.2-3.4 2.2zM9 22.2l-3.4-2.2L9 17.8z" />
      </>
    ),
    "repeat-one": (
      <>
        <path
          d="M6 8.5A4.5 4.5 0 0110.5 4H17M18 15.5A4.5 4.5 0 0113.5 20H7"
          fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
        />
        <path d="M15 1.8l3.4 2.2-3.4 2.2zM9 22.2l-3.4-2.2L9 17.8z" />
        <text x="12" y="16.6" textAnchor="middle" fontSize="8" fontWeight="700" fill="currentColor" stroke="none">1</text>
      </>
    ),
    volume: (
      <>
        <path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z" />
        <path d="M15 9a4.2 4.2 0 010 6M17.6 6.4a7.8 7.8 0 010 11.2"
          fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </>
    ),
    mute: (
      <>
        <path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z" />
        <path d="M15.5 9.5l5 5M20.5 9.5l-5 5"
          fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
    search: (
      <path
        d="M10.5 4a6.5 6.5 0 104.1 11.5l4 4 1.4-1.4-4-4A6.5 6.5 0 0010.5 4zm0 2a4.5 4.5 0 110 9 4.5 4.5 0 010-9z"
      />
    ),
    sun: (
      <path
        d="M12 7a5 5 0 100 10 5 5 0 000-10zm0-5v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M19.1 4.9l-1.6 1.6M6.5 17.5l-1.6 1.6"
        fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      />
    ),
    moon: <path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z" />,
    music: <path d="M9 18.5a2.5 2.5 0 102.5-2.5V5l9-2v9.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
    list: <path d="M4 6h16M4 12h16M4 18h10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={["play", "pause", "prev", "next", "moon", "volume", "mute", "search", "music"].includes(name) ? "currentColor" : "currentColor"}
      aria-hidden="true"
      style={{ display: "block", flex: "none" }}
    >
      {p[name]}
    </svg>
  );
}
