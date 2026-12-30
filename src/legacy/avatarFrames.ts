import { computed, ref, watch } from 'vue';
import framesData from '../data/avatar_frames.json';
import { onlineResourcesEnabled } from './onlineResources';

interface FrameEntry { file?: string }
const frames = ((framesData as unknown as { frames?: Record<string, FrameEntry> }).frames ?? {});

function localFrameUrl(id: string): string | null {
  const file = frames[id]?.file;
  if (!file) return null;
  const rel = String(file).replace(/^\/+/, '');
  return rel.startsWith('assets/') ? `/${rel}` : `/assets/${rel}`;
}

function normalizeRemote(url: unknown): string | null {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null;
  return url.replace(/^http:\/\//i, 'https://');
}

/**
 * 头像框候选链（头像框是共用资源，按 avatarFrame id 查本地包）：
 *   1. 本地 public/assets/avatar-frame/<id>.<ext>（scripts/sync-avatar-frames.mjs 采集）；
 *   2. 仅当顶部“关联在线资源”开启时，使用保存的远程框 URL（avatar_frame_url）临时在线加载；
 *   3. 都没有则返回空数组 —— 不显示头像框（不输出破图）。
 */
export function avatarFrameCandidates(
  frameId: unknown,
  remoteUrl: unknown,
  online = onlineResourcesEnabled.value,
): string[] {
  const id = frameId != null && String(frameId) !== '' && String(frameId) !== '0' ? String(frameId) : '';
  if (!id) return [];
  const out: string[] = [];
  const local = localFrameUrl(id);
  if (local) out.push(local);
  const remote = online ? normalizeRemote(remoteUrl) : null;
  if (remote) out.push(remote);
  return out;
}

/** 头像框叠加层：@error 时推进到下一个候选，全部失败后返回空串（不显示）。 */
export function useAvatarFrame(getFrame: () => { id?: unknown; url?: unknown }) {
  const index = ref(0);
  const candidates = computed(() => avatarFrameCandidates(getFrame().id, getFrame().url, onlineResourcesEnabled.value));
  watch(candidates, () => {
    index.value = 0;
  });
  const src = computed(() => {
    const list = candidates.value;
    return index.value >= 0 && index.value < list.length ? list[index.value] : '';
  });
  function onError(): void {
    index.value += 1;
  }
  return { src, onError };
}
