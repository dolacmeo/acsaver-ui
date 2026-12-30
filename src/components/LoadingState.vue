<script setup lang="ts">
withDefaults(defineProps<{ variant?: 'grid' | 'detail' | 'compact'; label?: string; count?: number }>(), {
  variant: 'detail',
  label: '正在加载…',
  count: 6,
});
</script>

<template>
  <div class="loading-state" :class="`loading-state--${variant}`" role="status" aria-live="polite">
    <span class="sr-only">{{ label }}</span>

    <div v-if="variant === 'grid'" class="loading-grid" aria-hidden="true">
      <div v-for="i in count" :key="i" class="loading-card surface">
        <div class="skeleton loading-card__cover"></div>
        <div class="loading-card__body">
          <div class="skeleton" style="width: 42%; height: 12px"></div>
          <div class="skeleton" style="width: 92%; height: 18px; margin-top: 12px"></div>
          <div class="skeleton" style="width: 68%; height: 18px; margin-top: 8px"></div>
          <div class="loading-card__meta">
            <div class="skeleton" style="width: 34%; height: 12px"></div>
            <div class="skeleton" style="width: 26%; height: 12px"></div>
          </div>
        </div>
      </div>
    </div>

    <div v-else-if="variant === 'detail'" class="loading-detail" aria-hidden="true">
      <div class="skeleton" style="width: 110px; height: 14px"></div>
      <div class="skeleton" style="width: min(72%, 640px); height: 34px; margin-top: 20px"></div>
      <div class="skeleton" style="width: 280px; height: 14px; margin-top: 14px"></div>
      <div class="loading-detail__grid">
        <div class="skeleton loading-detail__stage"></div>
        <div class="loading-detail__side">
          <div class="skeleton" style="height: 138px; border-radius: 18px"></div>
          <div class="skeleton" style="height: 180px; border-radius: 18px"></div>
        </div>
      </div>
      <div class="skeleton" style="height: 92px; margin-top: 22px; border-radius: 18px"></div>
    </div>

    <div v-else class="loading-compact">
      <span class="spinner" aria-hidden="true"></span>
      <span>{{ label }}</span>
    </div>
  </div>
</template>

<style scoped>
.loading-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}

.loading-card {
  overflow: hidden;
}

.loading-card__cover {
  aspect-ratio: 16 / 9;
  border-radius: 0;
}

.loading-card__body {
  padding: 16px;
}

.loading-card__meta {
  display: flex;
  justify-content: space-between;
  margin-top: 16px;
}

.loading-detail > .skeleton {
  border-radius: 6px;
}

.loading-detail__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 22px;
  margin-top: 24px;
}

.loading-detail__stage {
  aspect-ratio: 16 / 9;
  border-radius: 18px;
}

.loading-detail__side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.loading-compact {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 26px 16px;
  color: var(--text-muted);
  font-size: 13.5px;
}

.spinner {
  width: 16px;
  height: 16px;
  border: 2px solid var(--border-strong);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 0.75s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 960px) {
  .loading-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .loading-detail__grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .loading-grid {
    grid-template-columns: 1fr;
  }
}
</style>
