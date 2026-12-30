#!/usr/bin/env node
/**
 * 契约测试：用 JSON Schema 校验 contract/fixtures 下的示例数据，
 * 并做跨文件一致性检查（index ↔ shard ↔ detail ↔ comments/danmaku）。
 *
 * 后续从 acfunsdk 同步正式 fixture/schema 时，只需保持相同的目录约定：
 *   contract/schemas/*.schema.json
 *   contract/fixtures/data/index.json
 *   contract/fixtures/data/index/<type>.json
 *   contract/fixtures/data/<type>/<id>.json
 *   contract/fixtures/data/<type>/<id>.comments.json
 *   contract/fixtures/data/<type>/<id>.<part>.danmaku.json
 *   contract/fixtures/invalid/*.json（可选，应被对应 schema 拒绝）
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SCHEMAS_DIR = join(ROOT, 'contract', 'schemas');
const FIXTURES_DIR = join(ROOT, 'contract', 'fixtures');
const DATA_DIR = join(FIXTURES_DIR, 'data');
const TYPES = ['video', 'bangumi', 'article', 'moment', 'live', 'member'];

const failures = [];
const checks = [];
function check(condition, message) {
  if (!condition) failures.push(message);
  else checks.push(message);
}
function readJson(file, label) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    failures.push(`读取 JSON 失败 [${label}]: ${error.message}`);
    return null;
  }
}
function schemaErrors(validate, data) {
  if (validate(data)) return [];
  return (validate.errors || []).map((err) => {
    const where = err.instancePath || '/';
    return `${where} ${err.message}${err.params?.allowedValues ? ' (' + err.params.allowedValues.join(', ') + ')' : ''}`;
  });
}
function validateAgainst(name, data, label) {
  const validate = validators[name];
  if (!validate) {
    failures.push(`未找到 schema: ${name}`);
    return false;
  }
  const errors = schemaErrors(validate, data);
  if (errors.length) {
    failures.push(`schema 校验失败 [${label}] (${name}):\n    - ${errors.join('\n    - ')}`);
    return false;
  }
  checks.push(`schema 通过 [${label}]`);
  return true;
}
function assert(condition, message) {
  if (!condition) failures.push(message);
  return Boolean(condition);
}
function loadValidator(name) {
  const file = join(SCHEMAS_DIR, `${name}.schema.json`);
  if (!existsSync(file)) throw new Error(`缺少 schema 文件: ${file}`);
  const schema = JSON.parse(readFileSync(file, 'utf8'));
  return ajv.compile(schema);
}

const ajv = new Ajv({ allErrors: true, strict: false });
const validators = {};
try {
  for (const name of ['index', 'shard', 'detail', 'comments', 'danmaku', 'scenes']) {
    validators[name] = loadValidator(name);
  }
} catch (error) {
  console.error(`[contract] 初始化失败: ${error.message}`);
  process.exit(1);
}

// ---------- 根索引 ----------
const indexPath = join(DATA_DIR, 'index.json');
const index = readJson(indexPath, 'data/index.json');
const stats = { shards: 0, details: 0, comments: 0, danmaku: 0, scenes: 0, invalidRejected: 0 };

if (index) {
  const schemaOk = validateAgainst('index', index, 'data/index.json');
  if (schemaOk) {
    for (const type of TYPES) {
      assert(index.shards?.[type] === `data/index/${type}.json`, `index.shards.${type} 应为 data/index/${type}.json`);
    }
    let total = 0;
    for (const type of TYPES) {
      const shardPath = join(DATA_DIR, 'index', `${type}.json`);
      if (!assert(existsSync(shardPath), `缺少分片文件: data/index/${type}.json`)) continue;
      const shard = readJson(shardPath, `data/index/${type}.json`);
      if (!shard) continue;
      if (!validateAgainst('shard', shard, `data/index/${type}.json`)) continue;
      stats.shards += 1;
      assert(shard.type === type, `分片 type 不匹配: ${type}`);
      assert(index.counts?.[type] === shard.items.length, `index.counts.${type}=${index.counts?.[type]} 与分片条目数 ${shard.items.length} 不一致`);
      total += shard.items.length;
      const ids = new Set();
      for (let i = 0; i < shard.items.length; i += 1) {
        const item = shard.items[i];
        assert(!ids.has(item.id), `分片 ${type} 中 id 重复: ${item.id}`);
        ids.add(item.id);
        if (i > 0) {
          assert(shard.items[i - 1].saved_at >= item.saved_at, `分片 ${type} 未按 saved_at 降序排列（索引 ${i}）`);
        }
        assert(item.type === type, `分片条目 type 不匹配: ${type}/${item.id}`);
        assert(item.detail === `data/${type}/${item.id}.json`, `分片条目 detail 路径不符: ${type}/${item.id}`);
        const detailPath = join(DATA_DIR, type, `${item.id}.json`);
        if (!assert(existsSync(detailPath), `缺少详情文件: data/${type}/${item.id}.json`)) continue;
        const detail = readJson(detailPath, `data/${type}/${item.id}.json`);
        if (!detail) continue;
        if (!validateAgainst('detail', detail, `data/${type}/${item.id}.json`)) continue;
        stats.details += 1;
        assert(detail.type === type, `详情 type 与分片不一致: ${type}/${item.id}`);
        assert(detail.id === item.id, `详情 id 与分片不一致: ${type}/${item.id}`);
        assert(detail.title === item.title, `详情 title 与分片不一致: ${type}/${item.id}`);
        assert(detail.status === item.status, `详情 status 与分片不一致: ${type}/${item.id}`);
        assert(detail.saved_at === item.saved_at, `详情 saved_at 与分片不一致: ${type}/${item.id}`);

        // 评论文件
        if (detail.comments) {
          const expected = `data/${type}/${item.id}.comments.json`;
          assert(detail.comments === expected, `评论路径应为 ${expected}，实际 ${detail.comments}`);
          const commentsPath = join(FIXTURES_DIR, detail.comments);
          if (assert(existsSync(commentsPath), `缺少评论文件: ${detail.comments}`)) {
            const comments = readJson(commentsPath, detail.comments);
            if (comments && validateAgainst('comments', comments, detail.comments)) {
              stats.comments += 1;
              assert(comments.type === type && comments.id === item.id, `评论文件 type/id 不匹配: ${detail.comments}`);
              // hot 可能与 root 重叠（同一评论既热门又属于全部评论），因此只在 root + sub 内检查 id 唯一。
              const hotIds = new Set(comments.hot.map((entry) => entry.id));
              assert(hotIds.size === comments.hot.length, `热门评论 id 重复: ${detail.comments}`);
              const seen = new Set();
              const collect = (entry, where) => {
                assert(!seen.has(entry.id), `评论 id 重复: ${detail.comments} [${where}] ${entry.id}`);
                seen.add(entry.id);
              };
              comments.root.forEach((entry, i) => collect(entry, `root[${i}]`));
              for (const [parent, replies] of Object.entries(comments.sub)) {
                replies.forEach((entry, i) => {
                  collect(entry, `sub[${parent}][${i}]`);
                  assert(entry.parent_id === parent, `子评论 parent_id 与 sub 键不一致: ${entry.id}`);
                });
              }
            }
          }
        }

        // 视频/番剧：分P弹幕与场景图
        if (detail.type === 'video' || detail.type === 'bangumi') {
          for (const part of detail.parts) {
            if (part.danmaku) {
              const danmakuPath = join(FIXTURES_DIR, part.danmaku);
              if (assert(existsSync(danmakuPath), `缺少弹幕文件: ${part.danmaku}`)) {
                const danmaku = readJson(danmakuPath, part.danmaku);
                if (danmaku && validateAgainst('danmaku', danmaku, part.danmaku)) {
                  stats.danmaku += 1;
                  assert(danmaku.type === detail.type && danmaku.id === detail.id, `弹幕文件 type/id 不匹配: ${part.danmaku}`);
                  assert(danmaku.part === part.index, `弹幕文件 part 应为 ${part.index}，实际 ${danmaku.part}`);
                }
              }
            }
            if (part.scenes) {
              if (validateAgainst('scenes', part.scenes, `${type}/${item.id}.parts[${part.index}].scenes`)) stats.scenes += 1;
            }
          }
        }

        // 直播：场次弹幕
        if (detail.type === 'live') {
          for (const session of detail.live.sessions) {
            if (session.danmaku) {
              const danmakuPath = join(FIXTURES_DIR, session.danmaku);
              if (assert(existsSync(danmakuPath), `缺少直播弹幕文件: ${session.danmaku}`)) {
                const danmaku = readJson(danmakuPath, session.danmaku);
                if (danmaku && validateAgainst('danmaku', danmaku, session.danmaku)) {
                  stats.danmaku += 1;
                  assert(danmaku.type === 'live' && danmaku.id === detail.id, `直播弹幕文件 type/id 不匹配: ${session.danmaku}`);
                  assert(danmaku.part === session.id, `直播弹幕文件 part 应为场次 id ${session.id}，实际 ${danmaku.part}`);
                }
              }
            }
          }
        }
      }
    }
    const sumCounts = TYPES.reduce((n, t) => n + (Number.isInteger(index.counts?.[t]) ? index.counts[t] : 0), 0);
    assert(sumCounts === total, `index counts 合计 ${sumCounts} 与分片条目总数 ${total} 不一致`);
  }
}

// ---------- 非法样例必须被拒绝 ----------
const invalidDir = join(FIXTURES_DIR, 'invalid');
const invalidMap = {
  'index-schema-2.json': 'index',
  'shard-bad-type.json': 'shard',
  'detail-schema-2.json': 'detail',
  'detail-failed-without-error.json': 'detail',
  'comments-missing-total.json': 'comments',
  'danmaku-bad-mode.json': 'danmaku',
};
for (const [name, schemaName] of Object.entries(invalidMap)) {
  const file = join(invalidDir, name);
  if (!existsSync(file)) continue;
  const data = readJson(file, `invalid/${name}`);
  if (data === null) continue;
  const validate = validators[schemaName];
  if (validate(data)) {
    failures.push(`非法样例未被拒绝: invalid/${name} 不应通过 ${schemaName} schema`);
  } else {
    stats.invalidRejected += 1;
    checks.push(`非法样例被拒绝 [invalid/${name}]`);
  }
}

// ---------- 输出 ----------
if (failures.length) {
  console.error(`\n[contract] 失败: ${failures.length} 项`);
  for (const message of failures) console.error(`  ✗ ${message}`);
  process.exit(1);
}
console.log('[contract] 契约校验通过');
console.log(`  fixtures: ${resolve(FIXTURES_DIR)}`);
console.log(`  schemas : ${resolve(SCHEMAS_DIR)}`);
console.log(`  shards=${stats.shards}, details=${stats.details}, comments=${stats.comments}, danmaku=${stats.danmaku}, scenes=${stats.scenes}, invalidRejected=${stats.invalidRejected}, assertions=${checks.length}`);
