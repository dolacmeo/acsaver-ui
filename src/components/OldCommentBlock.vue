<script setup lang="ts">
import { computed } from 'vue';
import type { CommentEntry } from '../api/types';
import { mediaUrl } from '../api/paths';
import { formatDateTime } from '../utils/format';

defineOptions({ name: 'OldCommentBlock' });

const props = defineProps<{
  entry: CommentEntry;
  subMap: Record<string, CommentEntry[]>;
  referer?: string;
  top?: boolean;
}>();

const fallbackAvatar = '/acassets/img/defaultAvatar.jpg';

function avatarSrc(entry: CommentEntry): string {
  return mediaUrl(entry.user.avatar) ?? fallbackAvatar;
}
function onAvatarError(event: Event) {
  const img = event.target as HTMLImageElement;
  if (img.src !== location.origin + fallbackAvatar) img.src = fallbackAvatar;
}
function userHref(entry: CommentEntry): string {
  return entry.user.uid != null ? `https://www.acfun.cn/u/${entry.user.uid}` : 'https://www.acfun.cn';
}
function sourceHref(entry: CommentEntry): string {
  const base = props.referer || 'https://www.acfun.cn';
  return `${base}#ncid=${entry.id}`;
}
const children = computed(() => props.subMap[props.entry.id] ?? []);
</script>

<template>
  <div>
    <div class="area-comment-top clearfix" :class="`main-comment-item-${entry.id}`" :data-commentid="entry.id" :id="`comment-${entry.id}`">
      <div class="area-comment-first clearfix" :id="`comment-first-${entry.id}`">
        <div class="area-comment-left">
          <a class="thumb" target="_blank" rel="noopener" :href="userHref(entry)">
            <img class="avatar lazy" :alt="String(entry.user.uid ?? '')" :src="avatarSrc(entry)" @error="onAvatarError" />
          </a>
        </div>
        <div class="area-comment-right">
          <div class="area-comment-title" :title="entry.id">
            <a class="name" target="_blank" rel="noopener" :href="userHref(entry)" :data-userid="String(entry.user.uid ?? '')">{{ entry.user.name }}</a>
            <span class="time_day">发表于</span>
            <span class="time_times">{{ formatDateTime(entry.time) }}</span>
          </div>
          <div class="area-comment-des">
            <p class="area-comment-des-content" v-html="entry.html"></p>
          </div>
          <div class="area-comment-tool">
            <a class="area-comment-like area-comment-up" target="_blank" rel="noopener" :href="sourceHref(entry)">赞{{ entry.like_count > 0 ? entry.like_count : '' }}</a>
            <a class="area-comment-reply" target="_blank" rel="noopener" :href="sourceHref(entry)">回复</a>
            <span class="area-comment-from"><span>来自</span><span style="margin-left: 3px">AcFun</span></span>
            <div class="area-comment-more"></div>
          </div>
        </div>
        <span class="index-comment">#{{ entry.id }}</span>
      </div>
      <div v-if="children.length" :id="`comment-sec-${entry.id}`">
        <div class="area-comment-sec area-sec-close clearfix">
          <div class="area-sec-list" :id="`area-sec-list-${entry.id}`">
            <OldCommentBlock v-for="child in children" :key="child.id" :entry="child" :sub-map="subMap" :referer="referer" />
          </div>
        </div>
      </div>
      <hr />
    </div>
  </div>
</template>
