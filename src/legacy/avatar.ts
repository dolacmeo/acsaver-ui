import { computed, ref, watch } from 'vue';
import { mediaUrl } from '../api/paths';
import type { CommentUser } from '../api/types';
import { onlineResourcesEnabled } from './onlineResources';

export const DEFAULT_AVATAR = '/assets/img/defaultAvatar.jpg';
const PROBE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
// 本地 member/<uid>/avatar.* 探测结果缓存（旧库迁移后 comments.json 可能还没有 avatar 字段）
const probeHits = new Map<string, string>();
const probeMisses = new Set<string>();

function uidOf(user: CommentUser | null | undefined): string {
  return user && user.uid != null && String(user.uid) !== '' ? String(user.uid) : '';
}

function probeUrls(uid: string): string[] {
  const enc = encodeURIComponent(uid);
  return PROBE_EXTS.map((ext) => `/media/member/${enc}/avatar.${ext}`);
}

function isProbeUrl(uid: string, url: string | undefined): boolean {
  if (!uid || !url) return false;
  return url.startsWith(`/media/member/${encodeURIComponent(uid)}/avatar.`);
}

function normalizeRemoteAvatar(url: unknown): string | null {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null;
  // 页面可能通过 https 提供；第三方头像 http 链接统一升级到 https，失败由 onerror 继续回退
  return url.replace(/^http:\/\//i, 'https://');
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

/**
 * 评论头像候选链：
 *   1. 本地 user.avatar（SDK 保存评论时落盘的 member/<uid>/avatar.*，或迁移数据里的本地路径）；
 *   2. 未提供 avatar 时，探测本地 member/<uid>/avatar.{png,jpg,jpeg,webp,gif}（旧 acsaver 迁移库）；
 *   3. 顶部导航“关联在线资源”开启且在线时，用远程 avatar_url 临时在线加载（不写入本地库；服务端 CSP 已允许 AcFun 头像 CDN 域名）；
 *   4. 最终回退到默认头像，避免出现破图。
 */
export function commentAvatarCandidates(
  user: CommentUser | null | undefined,
  online = onlineResourcesEnabled.value && isOnline(),
): string[] {
  const out: string[] = [];
  const local = mediaUrl(user?.avatar ?? null);
  if (local) {
    out.push(local);
  } else {
    const uid = uidOf(user);
    if (uid) {
      const hit = probeHits.get(uid);
      if (hit) out.push(hit);
      else if (!probeMisses.has(uid)) out.push(...probeUrls(uid));
    }
  }
  const remote = online ? normalizeRemoteAvatar(user?.avatar_url) : null;
  if (remote) out.push(remote);
  out.push(DEFAULT_AVATAR);
  return out;
}

/** 评论头像多级回退：img 的 @error 推进到下一个候选，@load 记录本地探测命中。 */
export function useCommentAvatar(getUser: () => CommentUser | null | undefined) {
  const index = ref(0);
  const candidates = computed(() => commentAvatarCandidates(getUser(), onlineResourcesEnabled.value && isOnline()));
  watch(candidates, () => {
    index.value = 0;
  });
  const src = computed(() => {
    const list = candidates.value;
    return list[Math.min(index.value, list.length - 1)] ?? DEFAULT_AVATAR;
  });
  function onError(): void {
    const list = candidates.value;
    const uid = uidOf(getUser());
    const current = list[Math.min(index.value, list.length - 1)];
    const next = list[index.value + 1];
    if (isProbeUrl(uid, current) && !isProbeUrl(uid, next)) probeMisses.add(uid);
    if (index.value < list.length - 1) index.value += 1;
  }
  function onLoad(): void {
    const list = candidates.value;
    const uid = uidOf(getUser());
    const current = list[Math.min(index.value, list.length - 1)];
    if (isProbeUrl(uid, current) && !probeHits.has(uid)) probeHits.set(uid, current);
  }
  return { src, onError, onLoad };
}
