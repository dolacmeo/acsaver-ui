import { mediaUrl } from '../api/paths';

export interface ScenesLike {
  sprite?: string | null;
  vtt?: string | null;
  interval_ms?: number;
}

interface Cue {
  url: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();
const stripCache = new Map<string, Promise<string>>();

function loadImage(url: string): Promise<HTMLImageElement | null> {
  let pending = imageCache.get(url);
  if (!pending) {
    pending = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    imageCache.set(url, pending);
  }
  return pending;
}

function parseCues(text: string): Cue[] {
  const lines = text.split(/\r?\n/);
  const cues: Cue[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes('-->')) continue;
    let j = i + 1;
    while (j < lines.length && !lines[j].trim()) j++;
    const payload = (lines[j] ?? '').trim();
    if (!payload) continue;
    const hashIndex = payload.indexOf('#xywh=');
    const rawUrl = hashIndex >= 0 ? payload.slice(0, hashIndex) : payload;
    let x = 0;
    let y = 0;
    let w = 0;
    let h = 0;
    if (hashIndex >= 0) {
      const parts = payload.slice(hashIndex + 6).split(',').map((value) => Number(value.trim()));
      if (parts.length >= 4 && parts.every((value) => Number.isFinite(value))) {
        [x, y, w, h] = parts;
      }
    }
    let url: string | null = null;
    if (rawUrl.startsWith('/media/')) url = rawUrl;
    else if (!/^https?:/i.test(rawUrl)) {
      const rel = rawUrl.replace(/^\.\//, '');
      url = mediaUrl(rel);
    }
    if (url && w > 0 && h > 0) cues.push({ url, x, y, w, h });
    i = j;
  }
  return cues;
}

/** 按原版 scenes_to_thumbnails 的 100 格横条思路，在浏览器内拼出 DPlayer 进度预览图。 */
export function buildScenesThumbnails(
  scenes: ScenesLike | null | undefined,
  videoWidth?: number | null,
  videoHeight?: number | null,
): Promise<string> {
  const vttUrl = scenes?.vtt ? mediaUrl(scenes.vtt) : null;
  if (!vttUrl) return Promise.resolve('');
  const cacheKey = `${vttUrl}:${videoWidth ?? ''}:${videoHeight ?? ''}`;
  const cached = stripCache.get(cacheKey);
  if (cached) return cached;
  const pending = (async () => {
    try {
      const res = await fetch(vttUrl, { method: 'GET', cache: 'no-cache' });
      if (!res.ok) return '';
      const cues = parseCues(await res.text());
      if (!cues.length) return '';
      const images = await Promise.all([...new Set(cues.map((cue) => cue.url))].map((url) => loadImage(url)));
      const imageMap = new Map<string, HTMLImageElement | null>();
      [...new Set(cues.map((cue) => cue.url))].forEach((url, index) => imageMap.set(url, images[index] ?? null));
      const tileW = 160;
      let tileH: number;
      if (videoWidth && videoHeight && videoWidth > 0 && videoHeight > 0) {
        tileH = Math.max(40, Math.round((tileW * videoHeight) / videoWidth));
      } else {
        tileH = Math.max(40, Math.round((tileW * cues[0].h) / cues[0].w));
      }
      const canvas = document.createElement('canvas');
      canvas.width = tileW * 100;
      canvas.height = tileH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < 100; i++) {
        const cue = cues[Math.min(cues.length - 1, Math.floor((i * cues.length) / 100))];
        const img = imageMap.get(cue.url);
        if (!img) continue;
        try {
          ctx.drawImage(img, cue.x, cue.y, cue.w, cue.h, i * tileW, 0, tileW, tileH);
        } catch {
          /* ignore one bad sprite tile */
        }
      }
      return canvas.toDataURL('image/png');
    } catch {
      return '';
    }
  })();
  stripCache.set(cacheKey, pending);
  return pending;
}
