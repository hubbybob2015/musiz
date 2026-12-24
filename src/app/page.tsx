import Player from "@/components/Player";
import songs from "@/data/songs";
import songSources from "@/data/sources";
import type { SongWithSources } from "@/lib/repo";

// 把多格式音源（mp3 + wav）合并进歌曲数据，浏览器会挑自己能播的
const withSources: SongWithSources[] = songs.map((s) => {
  const alt = songSources[s.src];
  return alt ? { ...s, sources: alt } : s;
});

export default function Page() {
  // 仓库地址用于「部署后新加的歌」运行时补扫，见 README「加歌不用重新编译」
  const repoUrl = process.env.NEXT_PUBLIC_REPO_URL;
  const branch = process.env.NEXT_PUBLIC_REPO_BRANCH || "main";
  return <Player songs={withSources} repoUrl={repoUrl} branch={branch} />;
}
