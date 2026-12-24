#!/usr/bin/env node
/**
 * 把 git 钩子装进 .git/hooks（提交后 / 合并后自动刷新 songs.index.json）。
 *
 * 用法：npm run install-hooks（npm install 时会自动跑一次）
 *
 * 目的：把歌丢进 public/audio 后只需要 git add + git push，
 * 钩子会顺手更新 public/audio/songs.index.json 并并入当前提交，
 * 不用手动跑扫描，也不用重新编译。
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const gitDir = path.join(root, ".git");
if (!fs.existsSync(gitDir)) {
  console.log("[hooks] 不是 git 仓库，跳过");
  process.exit(0);
}

const hooksDir = path.join(gitDir, "hooks");
fs.mkdirSync(hooksDir, { recursive: true });

// post-commit：刷新索引，如果它变了就 amend 进刚提交的那次
// （只在索引确实变化时 amend，且不改变提交信息）
const postCommit = `#!/bin/sh
# 由 scripts/install-hooks.mjs 生成：自动刷新 public/audio/songs.index.json
cd "$(dirname "$0")/../.." || exit 0
if ! command -v npm >/dev/null 2>&1; then exit 0; fi
INDEX="public/audio/songs.index.json"
[ -f "$INDEX" ] || exit 0
npm run --silent prepare-data >/dev/null 2>&1 || true
if ! git diff --quiet -- "$INDEX"; then
  git add "$INDEX" 2>/dev/null || exit 0
  git commit --amend --no-edit --no-verify >/dev/null 2>&1 || true
fi
exit 0
`;

// post-merge：合并后刷新索引；如果有改动就单独提交一次
const postMerge = `#!/bin/sh
# 由 scripts/install-hooks.mjs 生成：合并后刷新 public/audio/songs.index.json
cd "$(dirname "$0")/../.." || exit 0
if ! command -v npm >/dev/null 2>&1; then exit 0; fi
INDEX="public/audio/songs.index.json"
[ -f "$INDEX" ] || exit 0
npm run --silent prepare-data >/dev/null 2>&1 || true
if ! git diff --quiet -- "$INDEX"; then
  git add "$INDEX" 2>/dev/null || exit 0
  git commit --no-verify -m "chore: 刷新歌曲索引" >/dev/null 2>&1 || true
fi
exit 0
`;

for (const [name, body] of [
  ["post-commit", postCommit],
  ["post-merge", postMerge],
]) {
  const p = path.join(hooksDir, name);
  fs.writeFileSync(p, body, "utf8");
  try {
    fs.chmodSync(p, 0o755);
  } catch {
    /* Windows 可能不支持，忽略 */
  }
  console.log(`[hooks] 已安装 ${name}`);
}

console.log("[hooks] 完成：commit / merge 后会自动更新并提交 public/audio/songs.index.json");
