<script setup lang="ts">
import { computed } from 'vue';
import type { CommentEntry } from '../api/types';
import SafeHtml from './SafeHtml.vue';
import { pos2time } from '../legacy/util';

const props = withDefaults(defineProps<{ entry: CommentEntry; referer: string; showFloor?: boolean }>(), { showFloor: true });

const uid = computed(() => (props.entry.user.uid != null ? String(props.entry.user.uid) : ''));
const userHref = computed(() => (uid.value ? `https://www.acfun.cn/u/${uid.value}` : 'https://www.acfun.cn'));
const messageHref = computed(() => `https://message.acfun.cn/im?targetId=${encodeURIComponent(uid.value)}`);
const sourceHref = computed(() => `${props.referer || 'https://www.acfun.cn'}#ncid=${props.entry.id}`);
const nameStyle = computed(() => {
  const color = props.entry.name_color;
  if (color === 1) return 'color: #fd4c5c';
  if (color === 2) return 'color: #964cfd';
  if (color === 3) return 'color: #ff862a';
  return '';
});
const timeText = computed(() => pos2time(props.entry.time));
</script>

<template>
  <div class="fc-comment-item" :data-cid="entry.id" :id="`basic-comment-${entry.id}`">
    <div class="comment-name-bar">
      <ul>
        <li v-if="showFloor && entry.floor"><span class="comment-floor">#{{ entry.floor }}</span></li>
        <li>
          <a class="name" :data-uid="uid" :href="userHref" target="_blank" rel="noopener" :style="nameStyle || undefined">{{ entry.user.name }}</a>
        </li>
      </ul>
    </div>
    <div class="comment-content">
      <template v-if="entry.reply_to_name && entry.reply_to_name !== entry.user.name">回复 <a :href="userHref" target="_blank" rel="noopener">@{{ entry.reply_to_name }}</a> : </template>
      <SafeHtml v-if="entry.html" tag="span" :html="entry.html" :emoticons="true" />
      <template v-else>{{ entry.content }}</template>
    </div>
    <div class="comment-item-footer">
      <div class="comment-item-footer-left">
        <span class="post-time">发表于 {{ timeText }}</span>
        <span class="from-phone">
          <span class="fc-device">
            <span>来自</span>
            <a v-if="entry.device_model && entry.device_model !== '网页端'" class="deviceModel" target="_blank" rel="noopener" href="https://www.acfun.cn/app/">{{ entry.device_model }}</a>
            <span v-else style="margin-left: 3px">{{ entry.device_model || '网页端' }}</span>
          </span>
        </span>
      </div>
      <div class="comment-toolbar" :data-cid="entry.id" :data-uid="uid">
        <a class="btn-quote" :href="sourceHref" target="_blank" rel="noopener">引用</a>
        <a :href="messageHref" target="_blank" rel="noopener">私信</a>
        <a class="btn-report" :href="sourceHref" target="_blank" rel="noopener">举报</a>
      </div>
    </div>
    <div class="editor-holder" :id="`editor-holder-${entry.id}`"></div>
  </div>
</template>
