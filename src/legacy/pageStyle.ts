import { ref } from 'vue';

export const overridePageStyle = ref<string | null>(null);
export const currentPageStyle = ref('index');

export function syncPageStyle(): void {
  const name = overridePageStyle.value ?? currentPageStyle.value;
  const href = `/assets/css/${name}.css`;
  const existing = document.querySelector('link[data-acsaver-page]');
  if (existing && existing.getAttribute('href') === href) return;
  document.querySelectorAll('link[data-acsaver-page]').forEach((el) => el.remove());
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset.acsaverPage = '1';
  document.head.appendChild(link);
}

export function setRefererMeta(url: string): void {
  let meta = document.querySelector('meta[name="referer"]') as HTMLMetaElement | null;
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'referer');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', url || 'https://www.acfun.cn');
}
