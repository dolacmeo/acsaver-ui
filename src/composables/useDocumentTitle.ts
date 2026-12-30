import { onBeforeUnmount, watchEffect } from 'vue';

const BASE_TITLE = 'AcSaver 资料库';

export function useDocumentTitle(getTitle: () => string | null | undefined): void {
  watchEffect(() => {
    const title = getTitle();
    document.title = title ? `${title} - ${BASE_TITLE}` : BASE_TITLE;
  });
  onBeforeUnmount(() => {
    document.title = BASE_TITLE;
  });
}
