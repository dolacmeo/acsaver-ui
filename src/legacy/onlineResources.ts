import { ref } from 'vue';

const STORAGE_KEY = 'acsaver.onlineResources';

function readInitial(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** 顶部导航“关联在线资源”开关：默认关闭；开启后仅本会话内临时在线加载缺失的用户头像（不写入本地库）。 */
export const onlineResourcesEnabled = ref(readInitial());

export function setOnlineResources(value: boolean): void {
  onlineResourcesEnabled.value = value;
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (value) sessionStorage.setItem(STORAGE_KEY, '1');
      else sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    /* ignore */
  }
}

export function toggleOnlineResources(): void {
  setOnlineResources(!onlineResourcesEnabled.value);
}
