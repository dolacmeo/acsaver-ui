<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { mediaUrl } from '../api/paths';
import MediaImage from './MediaImage.vue';

const props = defineProps<{ images: string[] }>();

const items = computed(() =>
  props.images
    .map((rel) => ({ rel, url: mediaUrl(rel) }))
    .filter((item): item is { rel: string; url: string } => Boolean(item.url)),
);

const activeIndex = ref<number | null>(null);
const current = computed(() => (activeIndex.value === null ? null : items.value[activeIndex.value] ?? null));

function open(index: number): void {
  activeIndex.value = index;
}
function close(): void {
  activeIndex.value = null;
}
function prev(): void {
  if (activeIndex.value === null || items.value.length === 0) return;
  activeIndex.value = (activeIndex.value - 1 + items.value.length) % items.value.length;
}
function next(): void {
  if (activeIndex.value === null || items.value.length === 0) return;
  activeIndex.value = (activeIndex.value + 1) % items.value.length;
}
function onKeydown(event: KeyboardEvent): void {
  if (activeIndex.value === null) return;
  if (event.key === 'Escape') close();
  else if (event.key === 'ArrowLeft') prev();
  else if (event.key === 'ArrowRight') next();
}

watch(activeIndex, (value) => {
  if (value === null) {
    window.removeEventListener('keydown', onKeydown);
    document.body.style.overflow = '';
  } else {
    window.addEventListener('keydown', onKeydown);
    document.body.style.overflow = 'hidden';
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  document.body.style.overflow = '';
});
</script>

<template>
  <div v-if="items.length" class="image-gallery">
    <div class="image-gallery__grid">
      <button
        v-for="(image, index) in items"
        :key="image.rel"
        type="button"
        class="image-gallery__item"
        :aria-label="`放大查看第 ${index + 1} 张图片`"
        @click="open(index)"
      >
        <MediaImage :src="image.rel" :alt="`正文图片 ${index + 1}`" type="article" />
        <span class="image-gallery__zoom" aria-hidden="true">放大</span>
      </button>
    </div>

    <Teleport to="body">
      <div
        v-if="activeIndex !== null && current"
        class="lightbox"
        role="dialog"
        aria-modal="true"
        aria-label="图片预览"
        @click.self="close"
      >
        <button type="button" class="lightbox__close" aria-label="关闭预览" @click="close">×</button>
        <button
          v-if="items.length > 1"
          type="button"
          class="lightbox__nav lightbox__nav--prev"
          aria-label="上一张"
          @click.stop="prev"
        >
          ‹
        </button>
        <figure class="lightbox__figure">
          <img :src="current.url" :alt="`正文图片 ${activeIndex + 1}`" />
          <figcaption>{{ activeIndex + 1 }} / {{ items.length }}</figcaption>
        </figure>
        <button
          v-if="items.length > 1"
          type="button"
          class="lightbox__nav lightbox__nav--next"
          aria-label="下一张"
          @click.stop="next"
        >
          ›
        </button>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.image-gallery__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px;
}

.image-gallery__item {
  position: relative;
  display: block;
  overflow: hidden;
  aspect-ratio: 16 / 10;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-inset);
  cursor: zoom-in;
}

.image-gallery__item :deep(.media-image) {
  transition: transform 0.3s ease;
}

.image-gallery__item:hover :deep(.media-image) {
  transform: scale(1.04);
}

.image-gallery__zoom {
  position: absolute;
  right: 10px;
  bottom: 10px;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 650;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.image-gallery__item:hover .image-gallery__zoom,
.image-gallery__item:focus-visible .image-gallery__zoom {
  opacity: 1;
}

.lightbox {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 64px 72px;
  background: rgba(8, 11, 18, 0.9);
  backdrop-filter: blur(8px);
}

.lightbox__figure {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  max-width: 100%;
  max-height: 100%;
  margin: 0;
}

.lightbox__figure img {
  max-width: 100%;
  max-height: calc(100vh - 150px);
  border-radius: var(--radius-md);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.45);
  object-fit: contain;
}

.lightbox__figure figcaption {
  color: rgba(255, 255, 255, 0.78);
  font-family: var(--font-mono);
  font-size: 12.5px;
}

.lightbox__close,
.lightbox__nav {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  font-size: 30px;
  line-height: 1;
  transition: background-color 0.15s ease;
}

.lightbox__close:hover,
.lightbox__nav:hover {
  background: rgba(255, 255, 255, 0.24);
}

.lightbox__close {
  top: 18px;
  right: 20px;
  font-size: 26px;
}

.lightbox__nav--prev {
  top: 50%;
  left: 18px;
  transform: translateY(-50%);
}

.lightbox__nav--next {
  top: 50%;
  right: 18px;
  transform: translateY(-50%);
}

@media (max-width: 640px) {
  .lightbox {
    padding: 60px 16px;
  }

  .lightbox__nav--prev {
    left: 8px;
  }

  .lightbox__nav--next {
    right: 8px;
  }
}
</style>
