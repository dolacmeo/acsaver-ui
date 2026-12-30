import emotionMap from '../data/emotion_map.json';

interface EmotionEntry {
  file: string;
  pkg?: string;
}

interface EmotionPackage {
  id?: number;
  name: string;
  emotions: Array<{ id: string; name?: string; file: string }>;
}

interface EmotionMapFile {
  packages?: EmotionPackage[];
  acfun?: Record<string, EmotionEntry | string>;
  aliases?: Record<string, string>;
  remote?: Record<string, string>;
  /** 兼容旧版 emotion_map.json（saved/lost） */
  saved?: Record<string, string>;
}

const map = emotionMap as unknown as EmotionMapFile;

const acfun = new Map<string, EmotionEntry>();
for (const [id, v] of Object.entries(map.acfun ?? {})) {
  acfun.set(id, typeof v === 'string' ? { file: v } : v);
}
for (const pkg of map.packages ?? []) {
  for (const e of pkg.emotions) {
    if (!acfun.has(e.id)) acfun.set(e.id, { file: e.file, pkg: pkg.name });
  }
}

const aliases = new Map<string, string>();
for (const [k, v] of Object.entries(map.aliases ?? {})) aliases.set(k, v);
if (map.saved) {
  for (const [k, v] of Object.entries(map.saved)) {
    const file = String(v).replace(/^\.\.\/\.\.\/assets\/emot\//, '');
    if (k.startsWith('acfun,')) acfun.set(k.slice('acfun,'.length), { file });
    else aliases.set(k, file);
  }
}

const remote = new Map<string, string>();
for (const [url, file] of Object.entries(map.remote ?? {})) remote.set(url, file);

const fileToPkg = new Map<string, string>();
for (const pkg of map.packages ?? []) {
  for (const e of pkg.emotions) fileToPkg.set(e.file, pkg.name);
}

function localSrc(file: string): string {
  const rel = String(file).replace(/^\.\.\/\.\.\/assets\/emot\//, '').replace(/^\/+/, '');
  return `/assets/emot/${rel}`;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** 把已经转换成线上 CDN 地址的表情 <img> 改写为本地文件（兼容线上复制的 HTML 或后续 SDK 输出）。 */
function localizeEmoticonImages(html: string): string {
  if (!html.includes('ubb-emotion')) return html;
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    if (!/class\s*=\s*["'][^"']*\bubb-emotion\b/i.test(tag)) return tag;
    const m = /\bsrc\s*=\s*(["'])(.*?)\1/i.exec(tag);
    if (!m) return tag;
    const raw = m[2];
    const https = raw.replace(/^http:\/\//i, 'https://');
    const file = remote.get(raw) ?? remote.get(https) ?? remote.get(https.replace(/^https:\/\//i, 'http://'));
    if (!file) return tag;
    let next = tag.replace(/(\bsrc\s*=\s*)(["']).*?\2/i, `$1"${localSrc(file)}"`);
    if (!/\bdata-pkgname\s*=/i.test(next)) {
      const pkg = fileToPkg.get(file);
      if (pkg) next = next.replace(/class\s*=\s*(["'])ubb-emotion\1/i, `data-pkgname="${escapeAttr(pkg)}" class="ubb-emotion"`);
    }
    return next;
  });
}

/** 在 SDK 消毒后的 HTML 文本中，把未被转换的 UBB 表情替换成仓库内置表情图。
 * 规则与线上 emotionsdk 一致：
 *   [emot=acfun,<id>/] → 当前线上表情包（按 id 查本地图，并带 data-pkgname 供迷你包尺寸规则使用）；未知 id → [表情]
 *   [emot=<alias>,<code>/] → 旧表情包（ac/ac2/ac3/acdog/brd/td/... 本地图）；找不到时尝试补零编码，仍无则 [表情]
 * 线上 CDN 也已 404 的旧表情不再输出坏图，统一降级为 [表情]。
 */
export function renderEmoticons(html: string): string {
  if (!html) return '';
  const rendered = html.replace(/\[emot=([a-zA-Z0-9_]+),([0-9]+)\/?\]/g, (_match, alias: string, code: string) => {
    if (alias === 'acfun') {
      const id = String(Number(code));
      const entry = acfun.get(code) ?? acfun.get(id);
      if (!entry) return '[表情]';
      const pkg = entry.pkg ? ` data-pkgname="${escapeAttr(entry.pkg)}"` : '';
      return `<img class="ubb-emotion"${pkg} data-width="0" data-height="0" src="${localSrc(entry.file)}" alt="">`;
    }
    let file = aliases.get(`${alias},${code}`);
    if (!file && /^[0-9]+$/.test(code)) {
      const padded = code.padStart(2, '0');
      if (padded !== code) file = aliases.get(`${alias},${padded}`);
    }
    if (!file) return '[表情]';
    return `<img class="ubb-emotion" src="${localSrc(file)}" alt="">`;
  });
  return localizeEmoticonImages(rendered);
}
