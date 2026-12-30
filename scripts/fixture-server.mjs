#!/usr/bin/env node
/**
 * 开发/联调辅助：用 contract/fixtures 作为保存根目录，启动一个只读本地服务，
 * 同时托管 dist/ 前端产物，模拟 acfunsdk.saver 的 /data、/media 与 SPA fallback。
 * 仅用于本地预览示例数据，不参与生产构建。
 *
 * 用法: node scripts/fixture-server.mjs [port]
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DIST = join(ROOT, 'dist');
const FIXTURES = join(ROOT, 'contract', 'fixtures');
const PORT = Number(process.argv[2] || process.env.PORT || 4173);
const HOST = '127.0.0.1';
const CSP = "default-src 'self'; img-src 'self' data: https://imgs.aixifan.com https://tx-free-imgs.acfun.cn https://tx-free-imgs2.acfun.cn https://ali-imgs.acfun.cn https://thirdqq.qlogo.cn; media-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'";

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.vtt': 'text/vtt; charset=utf-8',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.eot': 'application/vnd.ms-fontobject',
};

function mimeOf(file) {
  return MIME[extname(file).toLowerCase()] || 'application/octet-stream';
}

function safeResolve(base, rel) {
  if (!rel || rel.includes('\0') || rel.includes('\\')) return null;
  const segments = rel.split('/').filter((part) => part !== '');
  if (segments.some((part) => part === '.' || part === '..' || part.startsWith('.'))) return null;
  const target = resolve(base, ...segments);
  const root = resolve(base);
  if (target !== root && !target.startsWith(root + sep)) return null;
  return target;
}

function baseHeaders(contentType, cache) {
  return {
    'Content-Type': contentType,
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  };
}

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, { ...baseHeaders('application/json; charset=utf-8', 'no-cache'), 'Content-Length': body.length });
  res.end(body);
}

function sendFile(req, res, file, { cache = 'no-cache', csp = false, allowRange = false } = {}) {
  let stat;
  try {
    stat = statSync(file);
  } catch {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }
  if (!stat.isFile()) {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }
  const type = mimeOf(file);
  const headers = baseHeaders(type, cache);
  if (csp) headers['Content-Security-Policy'] = CSP;
  let start = 0;
  let end = stat.size - 1;
  let status = 200;
  if (allowRange && typeof req.headers.range === 'string') {
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range.trim());
    if (match) {
      const [, a, b] = match;
      if (a === '' && b !== '') {
        const suffix = Number(b);
        if (suffix > 0) {
          start = Math.max(0, stat.size - suffix);
          end = stat.size - 1;
        }
      } else if (a !== '') {
        start = Number(a);
        end = b === '' ? stat.size - 1 : Math.min(Number(b), stat.size - 1);
      }
      if (start <= end && start < stat.size) {
        status = 206;
        headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
      } else {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
    }
  }
  headers['Accept-Ranges'] = 'bytes';
  headers['Content-Length'] = Math.max(0, end - start + 1);
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || stat.size === 0) {
    res.end();
    return;
  }
  createReadStream(file, { start, end }).pipe(res);
}

const server = createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...baseHeaders('application/json; charset=utf-8', 'no-cache'), Allow: 'GET, HEAD' });
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
  } catch {
    sendJson(res, 400, { error: 'Bad Request' });
    return;
  }
  if (pathname === '/') {
    sendFile(req, res, join(DIST, 'index.html'), { csp: true });
    return;
  }
  if (pathname.startsWith('/data/')) {
    const file = safeResolve(join(FIXTURES, 'data'), pathname.slice('/data/'.length));
    if (!file || !file.endsWith('.json')) return sendJson(res, 404, { error: 'Not Found' });
    sendFile(req, res, file, { cache: 'no-cache' });
    return;
  }
  if (pathname.startsWith('/media/')) {
    const file = safeResolve(FIXTURES, pathname.slice('/media/'.length));
    if (!file) return sendJson(res, 404, { error: 'Not Found' });
    sendFile(req, res, file, { cache: 'private, max-age=3600', allowRange: true });
    return;
  }
  const webFile = safeResolve(DIST, pathname.slice(1));
  if (webFile && existsSync(webFile) && statSync(webFile).isFile()) {
    // 仅 Vite 带内容哈希的根级产物可 immutable；手写 css/js 与原版静态资源必须重校验（否则更新后仍命中旧缓存）。
    const hashed = /^\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(pathname);
    const cache = hashed ? 'public, max-age=31536000, immutable' : 'no-cache';
    sendFile(req, res, webFile, { cache, csp: webFile.endsWith('.html') });
    return;
  }
  const ext = extname(pathname).toLowerCase();
  if (pathname.startsWith('/assets/') || (ext !== '' && ext !== '.html')) {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }
  const accept = String(req.headers.accept || '');
  if (req.method === 'GET' && accept.includes('text/html')) {
    sendFile(req, res, join(DIST, 'index.html'), { csp: true });
    return;
  }
  sendJson(res, 404, { error: 'Not Found' });
});

server.listen(PORT, HOST, () => {
  console.log(`[fixture-server] http://${HOST}:${PORT}/`);
  console.log(`[fixture-server] dist=${DIST}`);
  console.log(`[fixture-server] fixtures=${FIXTURES}`);
});
