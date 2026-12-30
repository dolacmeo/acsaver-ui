<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import UserAvatar from './UserAvatar.vue';

const props = defineProps<{
  name: string;
  uid?: number | string | null;
  avatar?: string | null;
  label?: string;
  to?: string | null;
  description?: string;
}>();

const labelText = computed(() => props.label ?? 'UP 主');
const memberLink = computed(() => {
  if (props.to !== undefined) return props.to;
  if (props.uid === null || props.uid === undefined || props.uid === '') return null;
  return `/member/${encodeURIComponent(String(props.uid))}`;
});
</script>

<template>
  <section class="up-card surface">
    <p class="up-card__label">{{ labelText }}</p>
    <div class="up-card__main">
      <UserAvatar :src="avatar ?? null" :name="name || '未知 UP 主'" :size="52" />
      <div class="up-card__text">
        <h3>{{ name || '未知 UP 主' }}</h3>
        <p v-if="uid !== null && uid !== undefined && uid !== ''" class="up-card__uid">UID {{ uid }}</p>
        <p v-else class="up-card__uid">未记录 UID</p>
      </div>
    </div>
    <p v-if="description" class="up-card__desc">{{ description }}</p>
    <RouterLink v-if="memberLink" :to="memberLink" class="btn btn--ghost btn--sm up-card__link">
      查看 UP 资料
      <span aria-hidden="true">→</span>
    </RouterLink>
    <slot />
  </section>
</template>

<style scoped>
.up-card {
  padding: 18px;
}

.up-card__label {
  margin: 0 0 12px;
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 750;
  letter-spacing: 0.1em;
}

.up-card__main {
  display: flex;
  align-items: center;
  gap: 12px;
}

.up-card__text {
  min-width: 0;
}

.up-card__text h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 750;
  overflow-wrap: anywhere;
}

.up-card__uid {
  margin: 3px 0 0;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 12px;
}

.up-card__desc {
  margin: 12px 0 0;
  color: var(--text-soft);
  font-size: 13px;
  line-height: 1.65;
}

.up-card__link {
  width: 100%;
  margin-top: 14px;
}
</style>
