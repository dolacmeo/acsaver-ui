<script setup lang="ts">
import { computed, ref } from 'vue';
import type { CommentEntry } from '../api/types';
import { formatCount, formatDateTime } from '../utils/format';
import ContractHtml from './ContractHtml.vue';
import UserAvatar from './UserAvatar.vue';

defineOptions({ name: 'CommentItem' });

const props = defineProps<{
  comment: CommentEntry;
  sub: Record<string, CommentEntry[]>;
  depth?: number;
}>();

const depthValue = computed(() => props.depth ?? 0);
const replies = computed(() => props.sub[props.comment.id] ?? []);
const repliesOpen = ref(true);
const showReplies = computed(() => depthValue.value < 12 && replies.value.length > 0);
const replyLabel = computed(() => (replies.value.length > 0 ? replies.value.length : props.comment.reply_count));
</script>

<template>
  <article class="comment-item" :class="{ 'comment-item--reply': depthValue > 0 }">
    <UserAvatar
      :src="comment.user.avatar"
      :name="comment.user.name || '匿名用户'"
      :size="depthValue > 0 ? 30 : 38"
    />

    <div class="comment-item__main">
      <header class="comment-item__head">
        <span class="comment-item__name">{{ comment.user.name || '匿名用户' }}</span>
        <span v-if="depthValue > 0" class="comment-item__reply-tag">回复</span>
        <time class="comment-item__time">{{ formatDateTime(comment.time) }}</time>
      </header>

      <ContractHtml v-if="comment.html" :html="comment.html" class="comment-item__body" />
      <p v-else class="comment-item__body comment-item__body--plain">{{ comment.content }}</p>

      <footer class="comment-item__meta">
        <span>赞 {{ formatCount(comment.like_count) }}</span>
        <span v-if="replyLabel > 0">回复 {{ formatCount(replyLabel) }}</span>
      </footer>

      <div v-if="showReplies" class="comment-item__replies">
        <button
          v-if="replies.length > 2"
          type="button"
          class="comment-item__toggle"
          :aria-expanded="repliesOpen"
          @click="repliesOpen = !repliesOpen"
        >
          {{ repliesOpen ? '收起回复' : `展开 ${replies.length} 条回复` }}
        </button>
        <div v-show="repliesOpen" class="comment-item__children">
          <CommentItem
            v-for="reply in replies"
            :key="reply.id"
            :comment="reply"
            :sub="sub"
            :depth="depthValue + 1"
          />
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
.comment-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.comment-item--reply {
  gap: 10px;
}

.comment-item__main {
  flex: 1;
  min-width: 0;
}

.comment-item__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 9px;
  line-height: 1.4;
}

.comment-item__name {
  color: var(--text);
  font-size: 13.5px;
  font-weight: 750;
  overflow-wrap: anywhere;
}

.comment-item__reply-tag {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--bg-inset);
  color: var(--text-muted);
  font-size: 10.5px;
  font-weight: 650;
}

.comment-item__time {
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 11.5px;
}

.comment-item__body {
  margin-top: 5px;
  color: #252b37;
  font-size: 14px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}

.comment-item__body :deep(p) {
  margin: 0 0 0.35em;
}

.comment-item__body :deep(p:last-child) {
  margin-bottom: 0;
}

.comment-item__body :deep(a) {
  color: var(--blue);
  text-decoration: underline;
}

.comment-item__body :deep(img) {
  height: auto;
  margin: 8px 0;
  border-radius: 8px;
}

.comment-item__body--plain {
  white-space: pre-wrap;
}

.comment-item__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin-top: 6px;
  color: var(--text-muted);
  font-size: 12px;
}

.comment-item__replies {
  margin-top: 10px;
}

.comment-item__toggle {
  margin-bottom: 8px;
  padding: 2px 0;
  color: var(--blue);
  font-size: 12.5px;
  font-weight: 650;
}

.comment-item__toggle:hover {
  color: var(--accent-strong);
}

.comment-item__children {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 12px 0 2px 14px;
  border-left: 2px solid var(--border);
}
</style>
