import { shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue';
import { fetchDetail } from '../api/client';
import { toAppError, type AppError } from '../api/errors';
import type { AnyDetail, SaverType } from '../api/types';

/** 加载详情；路由参数/类型变化时自动重载，并丢弃过期请求的结果。 */
export function useDetail(type: MaybeRefOrGetter<SaverType>, id: MaybeRefOrGetter<string>) {
  const detail = shallowRef<AnyDetail | null>(null);
  const error = shallowRef<AppError | null>(null);
  const loading = shallowRef(true);
  let sequence = 0;

  async function load(): Promise<void> {
    const current = ++sequence;
    loading.value = true;
    error.value = null;
    detail.value = null;
    try {
      const next = await fetchDetail(toValue(type), toValue(id));
      if (current !== sequence) return;
      detail.value = next;
    } catch (cause) {
      if (current !== sequence) return;
      error.value = toAppError(cause);
    } finally {
      if (current === sequence) loading.value = false;
    }
  }

  watch(
    [() => toValue(type), () => toValue(id)],
    () => {
      void load();
    },
    { immediate: true },
  );

  return { detail, error, loading, reload: load };
}
