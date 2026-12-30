#!/usr/bin/env node
/** 校验 acfunsdk 官方 saver 契约 schema/fixture（从 acfunsdk 同步到 contract/sdk/）。 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const BASE = join(ROOT, 'contract', 'sdk');
const SCHEMAS = join(BASE, 'schemas');
const FIXTURES = join(BASE, 'fixtures');
const ajv = new Ajv2020({ allErrors: true, strict: false });
const failures = [];
const validators = new Map();
function validator(name) {
  if (!validators.has(name)) {
    const file = join(SCHEMAS, `${name}.schema.json`);
    if (!existsSync(file)) throw new Error(`missing schema: ${file}`);
    validators.set(name, ajv.compile(JSON.parse(readFileSync(file, 'utf8'))));
  }
  return validators.get(name);
}
function read(name) {
  return JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'));
}
function expectValid(schema, fixture) {
  const validate = validator(schema);
  const data = read(fixture);
  if (!validate(data)) {
    failures.push(`${fixture} 不符合 ${schema}: ${JSON.stringify(validate.errors)}`);
  }
}
function expectInvalid(schema, fixture) {
  const validate = validator(schema);
  const data = read(fixture);
  if (validate(data)) failures.push(`${fixture} 应被 ${schema} 拒绝`);
}
const cases = [
  ['index', 'index.json'],
  ['shard', 'shard-video.json'],
  ['shard', 'shard-empty.json'],
  ['detail-video', 'detail-video.json'],
  ['detail-video', 'detail-video-partial.json'],
  ['detail-bangumi', 'detail-bangumi.json'],
  ['detail-article', 'detail-article.json'],
  ['detail-moment', 'detail-moment.json'],
  ['detail-live', 'detail-live.json'],
  ['detail-live', 'detail-live-empty.json'],
  ['detail-member', 'detail-member.json'],
  ['detail-member', 'detail-member-empty.json'],
  ['comments', 'comments.json'],
  ['danmaku', 'danmaku.json'],
  ['scenes', 'scenes.json'],
];
for (const [schema, fixture] of cases) expectValid(schema, fixture);
expectInvalid('detail-video', 'invalid-detail-video.json');
expectInvalid('comments', 'invalid-comment.json');
const schemaFiles = readdirSync(SCHEMAS).filter((x) => x.endsWith('.json')).sort();
if (schemaFiles.length !== 11) failures.push(`schema 数量应为 11，实际 ${schemaFiles.length}`);
if (failures.length) {
  console.error('[sdk-contract] FAILED');
  for (const f of failures) console.error(' - ' + f);
  process.exit(1);
}
console.log(`[sdk-contract] OK: ${cases.length} fixtures, 2 invalid fixtures, ${schemaFiles.length} schemas`);
