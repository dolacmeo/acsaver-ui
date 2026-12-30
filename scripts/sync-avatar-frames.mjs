#!/usr/bin/env node
// 采集 AcFun 线上头像框资源并打包到离线前端（可重复运行以跟进线上新增/更新头像框）。
// 用法：node scripts/sync-avatar-frames.mjs [--offline] [--max-pages N] [--videos N]
// 数据来源：
//   1) 线上评论接口 GET https://www.acfun.cn/rest/pc-direct/comment/list（评论对象含 avatarFrame + avatarFrameImgInfo）
//   2) 首页热门视频/文章链接 + 本地保存库(.preview-real)里的视频/文章
//   3) 本地保存库 raw 中的 UP/会员头像框字段（avatarFrame + avatarFramePcImg）
// 生成：public/assets/avatar-frame/<id>.<ext> 与 src/data/avatar_frames.json
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FRAME_DIR = join(ROOT, 'public', 'assets', 'avatar-frame');
const MAP_FILE = join(ROOT, 'src', 'data', 'avatar_frames.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const args = process.argv.slice(2);
const OFFLINE = args.includes('--offline');
const argValue = (name, def) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? Number(args[i + 1]) : def; };
const MAX_PAGES = argValue('--max-pages', 10);
const MAX_VIDEOS = argValue('--videos', 24);
const EXTS = ['.gif', '.png', '.jpg', '.jpeg', '.webp'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sniffExt(buf, contentType) {
  if (buf.length >= 6 && buf.subarray(0, 6).toString('ascii').startsWith('GIF8')) return '.gif';
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return '.webp';
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('png')) return '.png';
  if (ct.includes('gif')) return '.gif';
  if (ct.includes('jpeg') || ct.includes('jpg')) return '.jpg';
  if (ct.includes('webp')) return '.webp';
  return null;
}
function findLocalFrame(id) {
  for (const ext of EXTS) if (existsSync(join(FRAME_DIR, id + ext))) return `avatar-frame/${id}${ext}`;
  return null;
}
function frameUrlFrom(obj) {
  const ok = (v) => typeof v === 'string' && /^https?:\/\//i.test(v) ? v.replace(/^http:\/\//i, 'https://') : null;
  for (const k of ['avatarFramePcImg', 'avatarFrameUrl']) { const u = ok(obj[k]); if (u) return u; }
  const info = obj.avatarFrameImgInfo;
  if (info && typeof info === 'object') {
    const urls = info.thumbnailImage && info.thumbnailImage.cdnUrls;
    if (Array.isArray(urls) && urls[0]) { const u = ok(urls[0].url); if (u) return u; }
    const u = ok(info.thumbnailImageCdnUrl); if (u) return u;
  }
  return ok(obj.avatarFrameMobileImg);
}

const frames = new Map(); // id -> file (relative to assets/)
if (existsSync(MAP_FILE)) {
  try {
    const old = JSON.parse(readFileSync(MAP_FILE, 'utf-8'));
    for (const [id, v] of Object.entries(old.frames || {})) {
      const file = typeof v === 'string' ? v : v && v.file;
      if (file && existsSync(join(ROOT, 'public', 'assets', file))) frames.set(String(id), file);
    }
  } catch { /* ignore */ }
}

const remote = new Map(); // id -> remote url
let videosFetched = 0, articlesFetched = 0, pagesFetched = 0, commentsScanned = 0;
if (!OFFLINE) {
  const headers = { 'User-Agent': UA, Referer: 'https://www.acfun.cn/' };
  // 1) 本地保存库 raw 里的 UP/会员头像框
  const libRoot = join(ROOT, '.preview-real');
  if (existsSync(libRoot)) {
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (entry.name === 'raw.json') {
          try {
            const raw = JSON.parse(readFileSync(p, 'utf-8'));
            const user = (raw && raw.user) || (raw && raw.data && raw.data.user) || raw || {};
            const id = user.avatarFrame;
            const url = frameUrlFrom(user);
            if (id && Number(id) > 0 && url) remote.set(String(id), url);
          } catch { /* ignore */ }
        }
      }
    };
    walk(join(libRoot, 'data'));
  }
  // 2) 收集要扫描的线上资源（首页热门 + 本地保存库）
  const videoIds = new Set();
  const articleIds = new Set();
  try {
    const res = await fetch('https://www.acfun.cn/', { headers });
    const html = await res.text();
    for (const m of html.matchAll(/\/v\/ac(\d+)/g)) { if (videoIds.size < MAX_VIDEOS) videoIds.add(m[1]); }
    for (const m of html.matchAll(/\/a\/ac(\d+)/g)) { if (articleIds.size < 10) articleIds.add(m[1]); }
  } catch (err) { console.warn('[sync-avatar-frames] 首页抓取失败:', err.message); }
  try {
    const rankRes = await fetch('https://www.acfun.cn/rank/list/', { headers });
    const rankHtml = await rankRes.text();
    for (const m of rankHtml.matchAll(/\/v\/ac(\d+)/g)) { if (videoIds.size < MAX_VIDEOS) videoIds.add(m[1]); }
  } catch (err) { console.warn('[sync-avatar-frames] 排行榜抓取失败:', err.message); }
  try {
    const idx = JSON.parse(readFileSync(join(libRoot, 'data', 'index', 'video.json'), 'utf-8'));
    for (const item of idx.items || []) videoIds.add(String(item.id));
    const aidx = JSON.parse(readFileSync(join(libRoot, 'data', 'index', 'article.json'), 'utf-8'));
    for (const item of aidx.items || []) articleIds.add(String(item.id));
  } catch { /* ignore */ }
  const fetchResource = async (sourceId, sourceType, label) => {
    for (let page = 1; page <= MAX_PAGES; page++) {
      let data;
      try {
        const url = `https://www.acfun.cn/rest/pc-direct/comment/list?sourceId=${sourceId}&sourceType=${sourceType}&page=${page}&pivotCommentId=0&newPivotCommentId=&t=${Date.now()}&supportZtEmot=True`;
        const res = await fetch(url, { headers: { ...headers, Referer: `https://www.acfun.cn/${label}` } });
        if (!res.ok) break;
        data = await res.json();
      } catch (err) { console.warn(`[sync-avatar-frames] ${sourceId} p${page} 失败: ${err.message}`); break; }
      pagesFetched++;
      const list = [];
      for (const c of data.rootComments || []) list.push(c);
      for (const c of data.hotComments || []) list.push(c);
      for (const v of Object.values(data.subCommentsMap || {})) {
        const subs = v && (v.subComments || v.items || v);
        if (Array.isArray(subs)) for (const c of subs) list.push(c);
      }
      for (const c of list) {
        commentsScanned++;
        const id = c && c.avatarFrame;
        const url = c ? frameUrlFrom(c) : null;
        if (id && Number(id) > 0 && url) remote.set(String(id), url);
      }
      const totalPage = Number(data.totalPage || 1);
      if (!list.length || page >= totalPage) break;
      await sleep(60);
    }
  };
  for (const id of videoIds) { await fetchResource(id, 3, `v/ac${id}`); videosFetched++; }
  for (const id of articleIds) { await fetchResource(id, 1, `a/ac${id}`); articlesFetched++; }
  // 3) 下载缺失的框图片
  const todo = [...remote.entries()].filter(([id]) => !findLocalFrame(id));
  console.log(`[sync-avatar-frames] 发现 ${remote.size} 个头像框，需下载 ${todo.length} 个`);
  let downloaded = 0, failed = 0;
  mkdirSync(FRAME_DIR, { recursive: true });
  const queue = [...todo];
  const worker = async () => {
    while (queue.length) {
      const [id, url] = queue.shift();
      try {
        const res = await fetch(url, { headers: { ...headers, Referer: 'https://www.acfun.cn/' } });
        if (!res.ok) { failed++; continue; }
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 64) { failed++; continue; }
        const ext = sniffExt(buf, res.headers.get('content-type'));
        if (!ext) { failed++; continue; }
        writeFileSync(join(FRAME_DIR, id + ext), buf);
        downloaded++;
      } catch { failed++; }
    }
  };
  await Promise.all(Array.from({ length: 6 }, () => worker()));
  console.log(`[sync-avatar-frames] 下载完成 ${downloaded} 个，失败 ${failed} 个`);
}

// 4) 汇总本地已有文件
mkdirSync(FRAME_DIR, { recursive: true });
const local = new Map(frames);
for (const name of readdirSync(FRAME_DIR)) {
  const m = /^(\d+)(\.(?:gif|png|jpg|jpeg|webp))$/i.exec(name);
  if (m) local.set(m[1], `avatar-frame/${name}`);
}
const sorted = Object.fromEntries([...local.entries()].sort((a, b) => Number(a[0]) - Number(b[0])).map(([id, file]) => [id, { file }]));
const out = {
  schema: 1,
  generated_at: new Date().toISOString(),
  source: 'AcFun comment/list + user raw avatarFrame (public data harvest)',
  frames: sorted,
};
writeFileSync(MAP_FILE, JSON.stringify(out) + '\n', 'utf-8');
console.log(`[sync-avatar-frames] videos=${videosFetched} articles=${articlesFetched} pages=${pagesFetched} comments=${commentsScanned}`);
console.log(`[sync-avatar-frames] wrote ${MAP_FILE}: frames=${Object.keys(sorted).length}`);