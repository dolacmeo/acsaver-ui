#!/usr/bin/env node
/**
 * 扫描 dist/ 生成 Release manifest.json；可选 --zip 使用 Node 内置 zlib 生成 zip。
 *
 * 用法:
 *   node scripts/make-manifest.mjs          # 只生成 dist/manifest.json
 *   node scripts/make-manifest.mjs --zip    # 同时生成 dist/ui-v<version>.zip，并在 manifest.archive 记录
 *
 * 不依赖任何外部命令或 npm 包；只读取 dist 文件并写出 manifest/zip。
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DIST = join(ROOT, 'dist');
const NAME = 'acsaver-ui';
const SCHEMA = 1;
const ENTRY = 'index.html';

const args = new Set(process.argv.slice(2));
if (args.has('--help') || args.has('-h')) {
  console.log('用法: node scripts/make-manifest.mjs [--zip]');
  process.exit(0);
}
const wantZip = args.has('--zip');
const unknown = [...args].filter((arg) => arg !== '--zip');
if (unknown.length) {
  console.error(`[manifest] 未知参数: ${unknown.join(' ')}`);
  process.exit(2);
}

function fail(message) {
  console.error(`[manifest] ${message}`);
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const version = pkg.version;
if (!version || typeof version !== 'string') fail('package.json 缺少 version');
if (!existsSync(DIST) || !statSync(DIST).isDirectory()) fail('dist/ 不存在，请先运行 npm run build');
if (!existsSync(join(DIST, ENTRY))) fail('dist/index.html 不存在，请先运行 npm run build');

const archiveName = `ui-v${version}.zip`;
const archivePath = join(DIST, archiveName);

/** 递归扫描 dist，排除生成物 manifest.json 与根目录 zip，按 POSIX 路径排序。 */
function scan(dir, relBase = '') {
  const result = [];
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  for (const entry of entries) {
    const abs = join(dir, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) fail(`dist 中不允许符号链接: ${rel}`);
    if (entry.isDirectory()) {
      result.push(...scan(abs, rel));
      continue;
    }
    if (!entry.isFile()) continue;
    if (rel === 'manifest.json') continue;
    if (rel === archiveName || (relBase === '' && entry.name.endsWith('.zip'))) continue;
    const data = readFileSync(abs);
    const st = statSync(abs);
    result.push({
      path: rel.split(sep).join('/'),
      sha256: createHash('sha256').update(data).digest('hex'),
      size: data.length,
      data,
      mtimeMs: st.mtimeMs,
    });
  }
  return result;
}

const scanned = scan(DIST);
if (!scanned.some((file) => file.path === ENTRY)) fail('扫描结果缺少入口 index.html');
const files = scanned.map(({ path, sha256, size }) => ({ path, sha256, size }));

// ---------- 纯 Node 内置 zip 写入（deflate / store + CRC32） ----------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function dosDateTime(ms) {
  const d = new Date(Number.isFinite(ms) ? ms : Date.now());
  const year = Math.max(1980, d.getFullYear());
  const time = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((Math.floor(d.getSeconds() / 2)) & 0x1f);
  const date = (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
  return { time, date };
}
function buildZip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.path, 'utf8');
    const raw = entry.data;
    const crc = crc32(raw);
    const deflated = deflateRawSync(raw, { level: 9 });
    const useDeflate = deflated.length < raw.length;
    const payload = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const { time, date } = dosDateTime(entry.mtimeMs);
    const flags = 0x0800; // UTF-8 文件名
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBytes, payload);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(0x0314, 4); // made by: UNIX, version 2.0
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(flags, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt16LE(time, 12);
    cd.writeUInt16LE(date, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(payload.length, 20);
    cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(nameBytes.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, nameBytes);
    offset += local.length + nameBytes.length + payload.length;
  }
  const centralSize = central.reduce((n, b) => n + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, ...central, eocd]);
}

let archive;
if (wantZip) {
  if (scanned.length > 0xffff) fail('dist 文件数超过 zip 上限（65535）');
  const zipBuffer = buildZip(scanned);
  writeFileSync(archivePath, zipBuffer);
  archive = {
    url: `https://github.com/dolaCmeo/acsaver-ui/releases/download/ui-v${version}/${archiveName}`,
    sha256: createHash('sha256').update(zipBuffer).digest('hex'),
    size: zipBuffer.length,
  };
}

const manifest = {
  name: NAME,
  version,
  schema: SCHEMA,
  entry: ENTRY,
  created_at: Math.floor(Date.now() / 1000),
  files,
  ...(archive ? { archive } : {}),
};
const manifestPath = join(DIST, 'manifest.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

const totalSize = files.reduce((n, f) => n + f.size, 0);
console.log(`[manifest] 已生成: ${manifestPath}`);
console.log(`  name=${manifest.name} version=${manifest.version} schema=${manifest.schema} entry=${manifest.entry}`);
console.log(`  files=${files.length} totalSize=${totalSize}`);
if (archive) {
  console.log(`[manifest] 已生成 zip: ${archivePath}`);
  console.log(`  archive.url=${archive.url}`);
  console.log(`  archive.sha256=${archive.sha256}`);
  console.log(`  archive.size=${archive.size}`);
} else {
  console.log('  archive: 未生成（需要 zip 请运行 npm run manifest:zip）');
}
