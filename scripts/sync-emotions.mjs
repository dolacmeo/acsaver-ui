#!/usr/bin/env node
// 同步 AcFun 线上表情包到离线前端资源（可重复运行）。
// 用法：node scripts/sync-emotions.mjs [--offline]
//   --offline  不联网，仅用本地已有图片重建 src/data/emotion_map.json
// 数据来源：
//   1) POST https://www.acfun.cn/rest/pc-direct/emotion/getUserEmotion（线上评论 SDK 同款接口）
//   2) 旧表情包 CDN https://cdn.aixifan.com/dotnet/20130418/umeditor/dialogs/emotion/images/<alias>/<code>.gif
// 生成的 emotion_map.json 结构：
//   packages: 当前线上表情包（包名/表情 id/本地文件），用于 [emot=acfun,<id>/] 与 data-pkgname
//   acfun:    所有可显示的 acfun,<id>（当前 API + 旧数据保留的 id） -> { file, pkg? }
//   aliases:  旧别名 [emot=<alias>,<code>/] -> 本地相对文件（如 ac,01 -> ac/01.gif）
//   remote:   线上 CDN 图片 URL -> 本地相对文件（用于把已转换的 <img class=ubb-emotion> 改回本地）
//   unavailable: 线上 CDN 也已 404 的旧表情（离线渲染为 [表情]）
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const EMOT_DIR = join(ROOT, 'public', 'assets', 'emot');
const MAP_FILE = join(ROOT, 'src', 'data', 'emotion_map.json');
const API_URL = 'https://www.acfun.cn/rest/pc-direct/emotion/getUserEmotion';
const LEGACY_CDN = 'https://cdn.aixifan.com/dotnet/20130418/umeditor/dialogs/emotion/images';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const OFFLINE = process.argv.includes('--offline');
const EXTS = ['.gif', '.png', '.jpg', '.jpeg', '.webp'];

function padCode(code) {
  return /^\d+$/.test(code) && code.length === 1 ? '0' + code : code;
}
function normKey(key) {
  const i = key.indexOf(',');
  if (i < 0) return key;
  const alias = key.slice(0, i);
  // acfun 的 code 是全局表情 id，不补零；旧别名只在 lost 探测时尝试补零
  if (alias === 'acfun') return key;
  return alias + ',' + padCode(key.slice(i + 1));
}
function relFileFromOld(value) {
  return String(value).replace(/^\.\.\/\.\.\/assets\/emot\//, '').replace(/^\/+/, '');
}
function findLocalFile(relBase) {
  // relBase 形如 'big/1910' 或 'ac/01'，返回实际存在的相对路径
  for (const ext of EXTS) {
    const rel = relBase + ext;
    if (existsSync(join(EMOT_DIR, rel))) return rel;
  }
  return null;
}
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
async function pool(items, limit, worker) {
  let index = 0;
  const results = new Array(items.length);
  async function run() {
    while (index < items.length) {
      const i = index++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return results;
}
async function download(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://www.acfun.cn/' } });
  if (!res.ok) return { ok: false, status: res.status };
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 64) return { ok: false, status: res.status };
  const ext = sniffExt(buf, res.headers.get('content-type'));
  if (!ext) return { ok: false, status: 'unknown-type' };
  return { ok: true, buf, ext };
}

const oldMap = existsSync(MAP_FILE) ? JSON.parse(readFileSync(MAP_FILE, 'utf-8')) : {};
const oldAliases = new Map();
const oldAcfun = new Map();
const oldLost = [];
if (oldMap.saved && typeof oldMap.saved === 'object') {
  for (const [k, v] of Object.entries(oldMap.saved)) {
    // 旧 saved 的键原样保留：ac,01 与 ac,1 是两个不同文件；acfun,1 不补零
    if (k.startsWith('acfun,')) oldAcfun.set(k.slice('acfun,'.length), relFileFromOld(v));
    else oldAliases.set(k, relFileFromOld(v));
  }
  for (const k of oldMap.lost || []) oldLost.push(normKey(k));
} else {
  for (const [k, v] of Object.entries(oldMap.aliases || {})) oldAliases.set(k, relFileFromOld(v));
  for (const [id, v] of Object.entries(oldMap.acfun || {})) oldAcfun.set(String(id), relFileFromOld(typeof v === 'string' ? v : v.file));
  for (const k of oldMap.unavailable || []) oldLost.push(normKey(k));
}

let packages = [];
const remote = new Map();
const apiAcfun = new Map();
if (!OFFLINE) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'User-Agent': UA, Referer: 'https://www.acfun.cn/', Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`emotion API HTTP ${res.status}`);
  const data = await res.json();
  const list = data.emotionPackageList || data.data || [];
  console.log(`[sync-emotions] API packages=${list.length}`);
  const jobs = [];
  for (const pkg of list) {
    for (const e of pkg.emotions || []) {
      const id = String(e.id);
      const info = e.bigImageInfo || e.smallImageInfo || {};
      const thumb = info.thumbnailImage || {};
      const url = (thumb.cdnUrls && thumb.cdnUrls[0] && thumb.cdnUrls[0].url) || info.thumbnailImageCdnUrl || '';
      jobs.push({ id, pkgName: String(pkg.name || ''), emoName: String(e.name || ''), url });
    }
  }
  const results = await pool(jobs, 8, async (job) => {
    let file = findLocalFile(`big/${job.id}`);
    if (!file && job.url) {
      try {
        const r = await download(job.url.replace(/^http:\/\//, 'https://'));
        if (r.ok) {
          file = `big/${job.id}${r.ext}`;
          mkdirSync(join(EMOT_DIR, 'big'), { recursive: true });
          writeFileSync(join(EMOT_DIR, file), r.buf);
        } else {
          console.warn(`[sync-emotions] download failed ${job.id} ${job.url} (${r.status})`);
        }
      } catch (err) {
        console.warn(`[sync-emotions] download error ${job.id}: ${err.message}`);
      }
    }
    if (file && job.url) remote.set(job.url.replace(/^http:\/\//, 'https://'), file);
    return { ...job, file };
  });
  const byPkg = new Map();
  for (const r of results) {
    if (!r.file) continue;
    apiAcfun.set(r.id, { file: r.file, pkg: r.pkgName });
    if (!byPkg.has(r.pkgName)) byPkg.set(r.pkgName, { id: null, name: r.pkgName, emotions: [] });
    byPkg.get(r.pkgName).emotions.push({ id: r.id, name: r.emoName, file: r.file });
  }
  packages = list.map((pkg) => {
    const name = String(pkg.name || '');
    const built = byPkg.get(name) || { emotions: [] };
    return { id: pkg.id, name, emotions: built.emotions };
  }).filter((p) => p.emotions.length);
} else {
  // 离线模式：从旧映射恢复 packages 为空，仅保留 acfun/aliases
  for (const p of oldMap.packages || []) packages.push(p);
  for (const [id, v] of Object.entries(oldMap.acfun || {})) apiAcfun.set(String(id), typeof v === 'string' ? { file: v } : v);
  for (const [u, f] of Object.entries(oldMap.remote || {})) remote.set(u, f);
}

// 合并 acfun id：API 当前表情包 + 旧映射里本地仍存在的 id（老评论可能引用已下架表情）
const acfun = {};
const allIds = new Set([...apiAcfun.keys(), ...oldAcfun.keys()]);
for (const id of [...allIds].sort((a, b) => Number(a) - Number(b))) {
  const fromApi = apiAcfun.get(id);
  if (fromApi && fromApi.file && existsSync(join(EMOT_DIR, fromApi.file))) {
    acfun[id] = fromApi.pkg ? { file: fromApi.file, pkg: fromApi.pkg } : { file: fromApi.file };
    continue;
  }
  const oldFile = oldAcfun.get(id);
  if (oldFile && existsSync(join(EMOT_DIR, oldFile))) acfun[id] = { file: oldFile };
}

// 旧别名：保留旧映射里本地存在的条目；对旧 lost 里尚未恢复的条目再尝试一次旧 CDN
const aliases = {};
for (const [k, v] of oldAliases) if (existsSync(join(EMOT_DIR, v))) aliases[k] = v;
const unavailable = [];
const lostKeys = [...new Set(oldLost)].filter((k) => !k.startsWith('acfun,') && !aliases[k]);
if (OFFLINE) {
  for (const k of lostKeys) unavailable.push(k);
} else {
  const results = await pool(lostKeys, 8, async (k) => {
    const [alias, code] = k.split(',');
    if (!/^[a-z0-9_]+$/i.test(alias) || !/^[0-9]+$/.test(code)) return { k, ok: false };
    const local = findLocalFile(`${alias}/${code}`);
    if (local) return { k, ok: true, rel: local };
    try {
      const r = await download(`${LEGACY_CDN}/${alias}/${code}.gif`);
      if (r.ok) {
        const rel = `${alias}/${code}${r.ext === '.gif' ? '.gif' : r.ext}`;
        mkdirSync(join(EMOT_DIR, alias), { recursive: true });
        writeFileSync(join(EMOT_DIR, rel), r.buf);
        return { k, ok: true, rel };
      }
    } catch { /* ignore */ }
    return { k, ok: false };
  });
  for (const r of results) {
    if (r.ok) { aliases[r.k] = r.rel; console.log(`[sync-emotions] recovered old emoticon ${r.k} -> ${r.rel}`); }
    else unavailable.push(r.k);
  }
}

const sortedAliases = Object.fromEntries(Object.keys(aliases).sort().map((k) => [k, aliases[k]]));
const sortedRemote = Object.fromEntries([...remote.entries()].sort());
const out = {
  schema: 1,
  generated_at: new Date().toISOString(),
  sources: { api: API_URL, legacy: LEGACY_CDN },
  packages,
  acfun,
  aliases: sortedAliases,
  remote: sortedRemote,
  unavailable: [...new Set(unavailable)].sort(),
};
mkdirSync(dirname(MAP_FILE), { recursive: true });
writeFileSync(MAP_FILE, JSON.stringify(out) + '\n', 'utf-8');
console.log(`[sync-emotions] wrote ${MAP_FILE}`);
console.log(`[sync-emotions] packages=${packages.length} emotions=${Object.keys(acfun).length} aliases=${Object.keys(sortedAliases).length} remote=${Object.keys(sortedRemote).length} unavailable=${out.unavailable.length}`);