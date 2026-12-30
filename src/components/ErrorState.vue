<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { describeSchema, toAppError, type AppError, type AppErrorKind } from '../api/errors';

const props = withDefaults(
  defineProps<{
    error: AppError | unknown;
    context?: string;
    compact?: boolean;
    showRetry?: boolean;
    homeLink?: boolean;
  }>(),
  { context: '', compact: false, showRetry: true, homeLink: true },
);

const emit = defineEmits<{ (event: 'retry'): void }>();

const appError = computed<AppError>(() => toAppError(props.error));

const content = computed(() => {
  const err = appError.value;
  const kind: AppErrorKind = err.kind;
  if (kind === 'schema_mismatch') {
    return {
      eyebrow: 'SCHEMA MISMATCH',
      title: '数据契约版本不兼容',
      description: err.message,
      tone: 'warning',
      detailRows: [
        { label: '当前前端支持', value: `schema ${err.expectedSchema ?? 1}` },
        { label: '实际数据 schema', value: describeSchema(err.actualSchema) },
      ],
    };
  }
  if (kind === 'not_found') {
    const isIndex = err.url === '/data/index.json';
    return {
      eyebrow: isIndex ? 'LIBRARY NOT FOUND' : '404 · NOT FOUND',
      title: isIndex ? '资料库索引不存在' : props.context ? `${props.context}不存在` : '内容不存在',
      description: isIndex
        ? '没有找到 /data/index.json。请确认资料库已完成保存，或检查本地服务的数据目录是否指向正确的保存根目录。'
        : '没有找到对应的数据文件，可能尚未保存、已被移除，或链接中的标识有误。',
      tone: 'info',
      detailRows: [],
    };
  }
  if (kind === 'invalid_data') {
    return {
      eyebrow: 'INVALID DATA',
      title: '数据格式不符合契约',
      description: err.message,
      tone: 'warning',
      detailRows: [],
    };
  }
  if (kind === 'network') {
    return {
      eyebrow: 'NETWORK ERROR',
      title: '无法连接本地资料库服务',
      description: err.message,
      tone: 'danger',
      detailRows: [],
    };
  }
  if (kind === 'http') {
    return {
      eyebrow: err.status ? `HTTP ${err.status}` : 'HTTP ERROR',
      title: '数据请求失败',
      description: err.message,
      tone: 'danger',
      detailRows: [],
    };
  }
  return {
    eyebrow: 'UNEXPECTED ERROR',
    title: '页面加载出错',
    description: err.message || '发生未知错误，请稍后重试。',
    tone: 'danger',
    detailRows: [],
  };
});

const retryable = computed(() => ['network', 'http', 'unknown'].includes(appError.value.kind));
</script>

<template>
  <section
    class="error-state"
    :class="[`error-state--${content.tone}`, { 'error-state--compact': compact }]"
    role="alert"
  >
    <div class="error-state__icon" aria-hidden="true">
      <svg v-if="appError.kind === 'schema_mismatch'" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.5 4.5l-3 15" />
      </svg>
      <svg v-else-if="appError.kind === 'not_found'" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m15.5 15.5 4.5 4.5M8 10.5h5" />
      </svg>
      <svg v-else-if="appError.kind === 'network'" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M4 15.5a5 5 0 0 1 2.2-8.5A6 6 0 0 1 17.8 8a4.2 4.2 0 0 1 1.8 8" />
        <path d="m5 5 14 14" />
      </svg>
      <svg v-else viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 3.5 22 20H2L12 3.5Z" />
        <path d="M12 9.5v4.5M12 17h.01" />
      </svg>
    </div>

    <p class="error-state__eyebrow">{{ content.eyebrow }}</p>
    <h2 class="error-state__title">{{ content.title }}</h2>
    <p class="error-state__desc">{{ content.description }}</p>

    <dl v-if="content.detailRows.length || appError.url" class="error-state__meta">
      <div v-for="row in content.detailRows" :key="row.label" class="error-state__row">
        <dt>{{ row.label }}</dt>
        <dd><code>{{ row.value }}</code></dd>
      </div>
      <div v-if="appError.url" class="error-state__row">
        <dt>请求地址</dt>
        <dd><code>{{ appError.url }}</code></dd>
      </div>
    </dl>

    <details v-if="appError.detail" class="error-state__details">
      <summary>技术细节</summary>
      <pre>{{ appError.detail }}</pre>
    </details>

    <div class="error-state__actions">
      <button v-if="showRetry && retryable" type="button" class="btn btn--primary" @click="emit('retry')">
        重试
      </button>
      <RouterLink v-if="homeLink" to="/" class="btn btn--ghost">返回资料库</RouterLink>
      <slot />
    </div>
  </section>
</template>

<style scoped>
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 760px;
  margin: 28px auto;
  padding: 42px 32px;
  border: 1px solid var(--border);
  border-radius: var(--radius-xl);
  background: var(--bg-elevated);
  box-shadow: var(--shadow-md);
  text-align: center;
}

.error-state--compact {
  margin: 0;
  padding: 24px 18px;
  border-radius: var(--radius-lg);
  box-shadow: none;
}

.error-state__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  margin-bottom: 16px;
  border-radius: 20px;
  background: #fff4e5;
  color: var(--amber);
}

.error-state--compact .error-state__icon {
  width: 48px;
  height: 48px;
  margin-bottom: 10px;
  border-radius: 14px;
}

.error-state--danger .error-state__icon {
  background: #fef0f0;
  color: var(--red);
}

.error-state--info .error-state__icon {
  background: #eef4ff;
  color: var(--blue);
}

.error-state__eyebrow {
  margin: 0;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.error-state__title {
  margin-top: 8px;
  font-size: 25px;
  font-weight: 800;
}

.error-state--compact .error-state__title {
  font-size: 19px;
}

.error-state__desc {
  max-width: 560px;
  margin-top: 10px;
  color: var(--text-soft);
  font-size: 14.5px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}

.error-state__meta {
  width: min(100%, 540px);
  margin: 20px 0 0;
  padding: 12px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
  text-align: left;
}

.error-state__row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  padding: 4px 0;
  font-size: 12.5px;
}

.error-state__row dt {
  flex: none;
  width: 116px;
  color: var(--text-muted);
  font-weight: 600;
}

.error-state__row dd {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
}

.error-state__row code {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-soft);
}

.error-state__details {
  width: min(100%, 540px);
  margin-top: 12px;
  text-align: left;
  color: var(--text-muted);
  font-size: 12.5px;
}

.error-state__details summary {
  cursor: pointer;
  font-weight: 600;
}

.error-state__details pre {
  margin: 8px 0 0;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: #10141d;
  color: #e6ebf5;
  font-family: var(--font-mono);
  font-size: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.error-state__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 24px;
}

.error-state--compact .error-state__actions {
  margin-top: 16px;
}

@media (max-width: 600px) {
  .error-state {
    padding: 30px 18px;
  }

  .error-state__row dt {
    width: 100%;
  }
}
</style>
