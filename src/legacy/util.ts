import { mediaUrl } from '../api/paths';

export type AnyObj = Record<string, any>;

export function isObj(value: unknown): value is AnyObj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

/** 对应原版 unix2datestr：兼容毫秒或秒。 */
export function unix2datestr(value: unknown, style: 'datetime' | 'date' = 'datetime'): string {
  let n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (Math.abs(n) > 100_000_000_000) n = Math.floor(n / 1000);
  return formatUnix(n, style);
}

/** 对应原版 unix2datestr 的本地时间格式化。 */
export function formatUnix(seconds: unknown, style: 'datetime' | 'date' = 'datetime'): string {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n <= 0) return '';
  const d = new Date(n * 1000);
  const date = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  if (style === 'date') return date;
  return `${date} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/** 旧 AcFun 的 xxxShow / formatXxx 风格：一万以上保留一位小数，不补第二类单位。 */
export function formatCountAcfun(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}亿`;
  if (abs >= 10_000) return `${(n / 10_000).toFixed(1)}万`;
  return String(Math.trunc(n));
}

/** 原版 danmaku 列表 playtime：以毫秒构造本地时间字符串。 */
export function playtime(positionMs: number): string {
  try {
    return new Date(0, 0, 0, 0, 0, 0, positionMs).toLocaleTimeString();
  } catch {
    return '';
  }
}

/** 线上评论时间格式：当年评论为 MM-DD HH:mm，往年评论为 YYYY-MM-DD（对齐线上 time_times）。 */
export function pos2time(seconds: number): string {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n <= 0) return '';
  const ms = Math.abs(n) > 100_000_000_000 ? n : n * 1000;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  if (d.getFullYear() === now.getFullYear()) {
    return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 会员空间投稿卡片日期格式：YYYY/MM/DD（兼容秒或毫秒）。 */
export function slashDate(value: unknown): string {
  let n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (Math.abs(n) > 100_000_000_000) n = Math.floor(n / 1000);
  const d = new Date(n * 1000);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
}

export function mediaOr(rel: string | null | undefined, fallback: string): string {
  return mediaUrl(rel) ?? fallback;
}

export function safeMedia(rel: unknown): string | null {
  return typeof rel === 'string' ? mediaUrl(rel) : null;
}

export function legacyHref(type: string, id: string): string {
  const enc = encodeURIComponent(id);
  return `/${type}/${enc}/${enc}.html`;
}

export async function copyText(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    /* fall through */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  } catch {
    /* 忽略复制失败，与原版静默调用一致 */
  }
}

/** 用本地 qrcode-generator 生成二维码 data URL；不可用时返回空串。 */
export function makeQrDataUrl(text: string): string {
  try {
    const qrFactory = (globalThis as any).qrcode;
    if (typeof qrFactory !== 'function') return '';
    const qr = qrFactory(0, 'M');
    qr.addData(text);
    qr.make();
    return String(qr.createDataURL(4, 8));
  } catch {
    return '';
  }
}

export function setImageFallback(event: Event, fallback: string): void {
  const img = event.target as HTMLImageElement | null;
  if (!img) return;
  if (!img.dataset.fallbackApplied) {
    img.dataset.fallbackApplied = '1';
    img.src = fallback;
  }
}

/** 社交分享外链（离线环境点击后跳转到对应平台分享页）。 */
export function sharePlatformLinks(url: string, title: string): { tieba: string; weibo: string; qzone: string } {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  return {
    tieba: `https://tieba.baidu.com/f/commit/share/share?url=${u}&title=${t}`,
    weibo: `https://service.weibo.com/share/share.php?url=${u}&title=${t}`,
    qzone: `https://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey?url=${u}&title=${t}`,
  };
}
