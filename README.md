# MUSIZ

> 用 GitHub 存歌曲、用 Vercel 免费部署的在线音乐播放器。零服务器成本。

## 现在能用什么

| 版本 | 状态 | 说明 |
| --- | --- | --- |
| 网页版 | ✅ 已完成 | 深色/浅色主题、搜索、播放/暂停/上下曲、进度拖动、音量、列表循环/单曲循环/随机、锁屏与耳机按键控制、PWA 可安装、**同步歌词**、**外链歌曲**、**17 种彩色律动条（含 3 种 3D、粒子、光束、线条、太空）** |
| 手机网页 | ✅ 已完成 | 响应式，手机上可「添加到主屏幕」，体验接近 App |
| 安卓 App | 待办 | 直接包装网页（推荐 Capacitor / TWA），零额外代码 |
| 微信小程序 | 需换音源方案 | 见下文「小程序限制」，政策原因不能直接播放 GitHub 上的音频 |

## 律动条（17 种，彩色 + 3D + 粒子 / 光束 / 线条 / 太空）

播放时封面下方会显示律动条。点「律动条 · xxx ▾」打开风格面板，17 种任选，选择会被记住；也可以用 `Shift + ↑ / ↓` 快速切换。

所有律动条都是**彩色**的：每根柱子有自己的色相，整条轨道还会以 14 秒一周期的速度缓慢旋转色相，颜色一直在流动。

| # | 名称 | 效果 |
| --- | --- | --- |
| 01 | 彩虹律动 | 彩色圆头柱阵，强辉光 |
| 02 | 对称镜像 | 上下对称，颜色互补 |
| 03 | 正弦波浪 | 霓虹圆点连成流动的波 |
| 04 | 跳跃圆点 | 彩虹音符上下弹跳 |
| 05 | 阶梯方块 | 彩色像素阶梯 |
| 06 | 环形扩散 | 彩色光束向外辐射 |
| 07 | 极简细线 | 彩色细线，克制高级 |
| 08 | 阶梯攀升 | 彩虹梯形波，底部发光 |
| 09 | 双轨对唱 | 上下两条互补色带 |
| 10 | 粒子星尘 | 彩色光点漂浮、闪烁、汇聚，带星云底色 |
| 11 | 光辐射 | 多道彩色光束从底部中心扇形扫动 |
| 12 | 流动线条 | 彩色流线在空间中穿梭 |
| 13 | 星际穿越 | 星流带拖尾从中心向纵深飞驰 |
| 14 | **3D 立方柱** | 每根柱子有顶面和侧面，真正立体 |
| 15 | **3D 隧道** | 三层纵深错落，透视景深 |
| 16 | **3D 环绕** | 倾斜的立体光环，缓慢旋转 |
| 17 | 真实频谱 | 实时读取歌曲频段，按音量提亮 |

前 16 种是纯 CSS 动画，**任何音源都能用**，包括以后换成对象存储的跨域外链。

第 17 种「真实频谱」用 Web Audio API 实时读取音频频段，数据更真实，但需要音频与网页**同源**（或音频服务器返回 CORS 头）。歌曲放在 GitHub 仓库里默认满足；换到 R2/COS 外链时，只要在存储上配置 `Access-Control-Allow-Origin` 即可继续使用。

若外链音频没有 CORS 头，浏览器会禁止读取频谱（读数恒为 0）。播放器检测到这种情况后会自动切换为**模拟律动**，柱子仍然跟着节奏起伏，不会出现一条平线。

## 歌词

歌词会随播放高亮并自动滚动，点任意一行可跳转。

- 与歌曲**同名**的 `.lrc`（带 `[mm:ss.xx]` 时间轴，同步最准）或 `.txt`（纯文本，按总时长均匀分布，也能滚动）放在 `public/audio/` 即可。
- `.txt` 里如果写有时间轴，也会按 LRC 解析。

### 歌词对不上时：在页面里校准

自动生成的时间轴（尤其是靠估时或按段落分配得到的）常常差一两句。不用改代码，直接在播放器里对齐：

1. 播放到某句**真正开口**的位置，暂停或直接播放都行；
2. **按住 Shift，点击那一行歌词** → 这一行被锚定到当前播放时间（行首出现一个圆点）；
3. 多锚几行（一般每段锚 1~2 行就够），中间的行会按原节奏自动插值；
4. 点 **复制 LRC**（直接粘贴进 `public/audio/歌名.lrc` 或外链 `.txt` 的 `lyrics` 字段）或 **下载 LRC**。

锚点存在浏览器的 localStorage 里，刷新、重开都还在；点 **还原** 可清除，回到文件里原本的时间轴。

## 本地运行

```bash
npm install
npm run dev        # http://localhost:3000
```

## 添加歌曲

1. 把音频放进 `public/audio/`，文件名建议用 `歌手 - 歌名.mp3`：
   ```
   public/audio/周杰伦 - 晴天.mp3
   public/audio/周杰伦 - 晴天.jpg      # 同名封面，可选
   public/audio/周杰伦 - 晴天.lrc      # 同名歌词，可选（.txt 也行）
   ```
2. 完成，播放器会自动生成歌单（`npm run dev` 和 `npm run build` 前会自动执行 `npm run scan`）。

### 加歌不用重新编译（已部署到 Vercel 之后）

把音频（连同同名 `.lrc` / `.txt` / 封面）拖进仓库的 `public/audio/`，然后：

```bash
git add -A
git commit -m "add song"
git push
```

页面**刷新一次**就能看到新歌，不需要手动跑 `npm run scan`，也不需要等 Vercel 重新构建。

原理：

- 页面加载时会读取 `/audio/songs.index.json`（每次 `npm run scan` 生成），加上构建时扫到的歌单，自动合并去重；
- 仓库装了 git 钩子（`npm run hooks`，`npm install` 时自动装），**每次 commit / merge 后**会自动刷新 `songs.index.json` 并并入这次提交，所以推上去的索引一定是最新的；
- 如果连索引都没有（比如只上传了音频），只要在 Vercel 环境变量里设置 `NEXT_PUBLIC_REPO_URL=https://github.com/你的账号/你的仓库`，播放器还会直接读 GitHub 目录树兜底，同样能发现新歌；
- 歌词不会写死在构建产物里，播放时按「音频同名 `.lrc` 优先，其次 `.txt`」现拉，所以改歌词也只要 push，不用重新编译。

> 注意：Vercel 上第一次 `git push` 也会触发一次自动构建，那只是正常部署，并非必须——即使这次构建还没结束，刷新页面也已经能看到索引里的新歌。

想修正标题、歌手、专辑、封面，或补上歌词与精确时长，可以新建 `public/audio/songs.manual.json`：

```json
[
  {
    "file": "周杰伦 - 晴天.mp3",
    "title": "晴天",
    "artist": "周杰伦",
    "album": "叶惠美",
    "cover": "/audio/周杰伦 - 晴天.jpg",
    "lyrics": "/audio/周杰伦 - 晴天.lrc"
  }
]
```

支持格式：mp3 / m4a / aac / ogg / wav / flac / opus / webm。也可以建子目录做分类，子目录名会当作专辑显示。

## 添加外链歌曲（音乐不在仓库里）

音频放在别的地方（自己的服务器、对象存储、任何可公开访问的直链），只在 `public/audio/` 放一个**同名 `.txt`**，里面写 JSON：

```
public/audio/如果风还记得.txt
```

```json
{
  "title": "如果风还记得",
  "artist": "某某",
  "album": "专辑名",
  "src": "https://example.com/music/if-the-wind-remembers.mp3",
  "cover": "https://example.com/cover.jpg",
  "duration": 245,
  "lyrics": "[00:00.00]第一句歌词\n[00:04.20]第二句歌词"
}
```

- `src` 必填，就是歌曲直链（支持 mp3 / m4a / wav 等浏览器能播的格式）。
- `lyrics` 可以直接写歌词文本（带 `[mm:ss.xx]` 时间轴即可同步），也可以填一个 `.lrc` / `.txt` 的网址。
- 只要 `src` 指向的服务器允许跨域（返回 `Access-Control-Allow-Origin`），「真实频谱」律动也能正常工作。
- 如果同名的音频文件也在 `public/audio/` 里，这个 `.txt` 会被当作该音频的歌词，而不是外链歌曲。

> 判断规则很简单：`.txt` 内容是合法 JSON 且带 `src` 字段 → 外链歌曲；否则 → 同名音频的歌词。

> 建议单曲 **小于 25MB**、整库 **小于 1GB**。GitHub 单文件上限 100MB，Vercel 也有仓库体积建议。大文件请用下面的「大文件方案」。

## 部署到 Vercel（免费）

1. 在 GitHub 新建仓库（如 `musiz`），把这个目录推上去：
   ```bash
   git init
   git add .
   git commit -m "init musiz"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/musiz.git
   git push -u origin main
   ```
2. 打开 [vercel.com](https://vercel.com)，用 GitHub 登录，点 **Add New → Project**，选择这个仓库，直接 Deploy。
3. 以后每次 `git push`，Vercel 自动重新部署。每次加歌就是：拖进 `public/audio/` → `git push`。

免费额度对个人音乐站完全够用。想用自定义域名，可在 Vercel 里绑定（域名本身需要付费购买，`.com` 约 60 元/年）。

## 大文件方案（歌曲很多时）

如果歌曲总量超过 1GB，把音频移出仓库，放到免费/低价的存储上，再把 `src` 改成外链：

1. **GitHub Releases**（免费，单文件 2GB）：给每首歌建 Release 附件，`src` 填 `https://github.com/<用户名>/<仓库>/releases/download/<tag>/<文件名>`。
2. **Cloudflare R2 / 阿里云 OSS / 腾讯云 COS**：更稳、国内速度快，有免费额度或几块钱/月。
3. **对象存储 + CDN**：配合已备案域名，小程序也能用。

改动只需把 `songs.manual.json` 的 `cover`/`lyrics` 逻辑扩展，或在 `src/app/page.tsx` 里对 `songs` 做一次映射把 `src` 换成外链地址。

## 微信小程序：为什么不能直接用 GitHub 音乐

- 小程序的 `wx.request` / `wx.downloadFile` / 音频源域名必须在**已备案**且配置进后台白名单的合法域名里。
- `raw.githubusercontent.com`、`*.vercel.app`、`*.github.io` 都无法备案，也进不了白名单。
- 所以：**网页能播，小程序不能播 GitHub 上的歌**。这是政策约束，不是代码问题。

可行路线（等你网页版稳定后再做）：

| 路线 | 成本 | 说明 |
| --- | --- | --- |
| A. 备案域名 + 对象存储 | 域名约 60 元/年 + 存储几元/月 | 最正规，音频放 OSS/COS，域名备案后配进小程序白名单 |
| B. 微信云开发 | 免费额度，超出按量 | 音频放云存储，`wx.cloud` 不受域名限制，适合小体量 |
| C. 服务器中转 | 需要服务器 | 你暂时不考虑 |

小程序页面结构可直接复用本项目的歌单数据（`src/data/songs.ts`），只换数据源和播放 API（`wx.createInnerAudioContext`）。

## 安卓 App

两条路都零额外维护：

1. **PWABuilder / TWA**：用 [pwabuilder.com](https://www.pwabuilder.com) 输入你的 Vercel 网址，一键生成 APK/AAB。需要先绑定域名并上传到 Google Play（个人开发者账号 25 美元一次性）。
2. **Capacitor**：本地壳 + 加载你的网页，可离线打包，适合不上架、只自己发 APK 使用。

## 项目结构

```
public/audio/          歌曲、同名封面(.jpg/.png/.webp)、歌词(.lrc)
src/data/songs.ts      自动生成的歌单（勿手改）
src/components/Player.tsx  播放器核心逻辑
src/app/               页面、全局样式、元信息
scripts/scan-songs.mjs 扫描目录生成歌单
```

## 版权

请只上传自己原创或已获授权的音乐。公开发布他人作品的完整录音属于侵权，GitHub 会按 DMCA 处理。
