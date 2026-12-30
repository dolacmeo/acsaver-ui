<script setup lang="ts">
import { computed, ref } from 'vue';
import type { CommentEntry } from '../api/types';
import SafeHtml from './SafeHtml.vue';
import { useCommentAvatar } from '../legacy/avatar';
import { useAvatarFrame } from '../legacy/avatarFrames';
import { formatCountAcfun, pos2time } from '../legacy/util';

const props = withDefaults(
  defineProps<{
    entry: CommentEntry;
    referer: string;
    subMap?: Record<string, CommentEntry[]> | null;
    top?: boolean;
    nohr?: boolean;
  }>(),
  { subMap: null, top: false, nohr: false },
);

const expanded = ref(false);
const uid = computed(() => (props.entry.user.uid != null ? String(props.entry.user.uid) : ''));
const userHref = computed(() => (uid.value ? `https://www.acfun.cn/u/${uid.value}` : 'https://www.acfun.cn'));
const sourceHref = computed(() => `${props.referer || 'https://www.acfun.cn'}#ncid=${props.entry.id}`);
const { src: avatarSrc, onError: onAvatarError, onLoad: onAvatarLoad } = useCommentAvatar(() => props.entry.user);
const { src: frameSrc, onError: onFrameError } = useAvatarFrame(() => ({
  id: props.entry.user.avatar_frame,
  url: props.entry.user.avatar_frame_url,
}));
const nameStyle = computed(() => {
  const color = props.entry.name_color;
  if (color === 1) return 'color: #fd4c5c';
  if (color === 2) return 'color: #964cfd';
  if (color === 3) return 'color: #ff862a';
  return '';
});
const likeText = computed(() => {
  if (!(props.entry.like_count > 0)) return '赞';
  return `赞${formatCountAcfun(props.entry.like_count)}`;
});
const replyUid = computed(() => {
  const value = props.entry.reply_to_uid;
  return value && value !== '0' ? value : '';
});
const children = computed<CommentEntry[]>(() => (props.top && props.subMap ? props.subMap[props.entry.id] ?? [] : []));
const visibleChildren = computed<CommentEntry[]>(() =>
  expanded.value ? children.value : children.value.slice(0, 2),
);
const timeText = computed(() => pos2time(props.entry.time));
const hasFloor = computed(() => props.top && typeof props.entry.floor === 'number' && (props.entry.floor ?? 0) > 0);

function openSource(): void {
  window.open(sourceHref.value, '_blank', 'noopener');
}

</script>

<template>
  <div>
    <div
      class="area-comment-top clearfix"
      :class="[`comment-item-${entry.id}`, `main-comment-item-${entry.id}`, { sec: !top }]"
      :data-commentid="entry.id"
      :data-uuid="entry.id"
      :id="`comment-${entry.id}`"
    >
      <div class="area-comment-first clearfix" :id="`comment-first-${entry.id}`">
        <div class="area-comment-left">
          <a class="thumb" target="_blank" rel="noopener" :href="userHref">
            <img
              class="avatar lazy"
              :alt="uid"
              :src="avatarSrc"
              :data-src="avatarSrc"
              loading="lazy"
              decoding="async"
              referrerpolicy="no-referrer"
              @error="onAvatarError"
              @load="onAvatarLoad"
            />
            <img
              v-if="frameSrc"
              class="avatar-bg-2018062102"
              :src="frameSrc"
              alt=""
              loading="lazy"
              decoding="async"
              referrerpolicy="no-referrer"
              @error="onFrameError"
            />
          </a>
        </div>
        <div class="area-comment-right">
          <div class="area-comment-title">
            <a class="name" target="_blank" rel="noopener" :href="userHref" :data-userid="uid" :style="nameStyle || undefined">{{ entry.user.name }}</a>
            <span class="time_day">发表于</span>
            <span class="time_times">{{ timeText }}</span>
          </div>
          <div class="area-comment-des">
            <p class="area-comment-des-content">
              <template v-if="replyUid">回复<a :data-uid="replyUid">@{{ entry.reply_to_name || '' }}</a>: </template>
              <SafeHtml v-if="entry.html" tag="span" :html="entry.html" :emoticons="true" />
              <template v-else>{{ entry.content }}</template>
            </p>
          </div>
          <div class="area-comment-tool">
            <a
              class="area-comment-like area-comment-up"
              :class="`area-comment-like-${entry.id}`"
              target="_blank"
              rel="noopener"
              :href="sourceHref"
              >{{ likeText }}</a
            >
            <a class="area-comment-reply" :class="`area-comment-reply-${entry.id}`" target="_blank" rel="noopener" :href="sourceHref">回复</a>
            <span class="area-comment-from">
              <span>来自</span>
              <a
                v-if="entry.device_model && entry.device_model !== '网页端'"
                class="deviceModel"
                target="_blank"
                rel="noopener"
                href="https://www.acfun.cn/app/"
                >{{ entry.device_model }}</a
              >
              <span v-else style="margin-left: 3px">{{ entry.device_model || '网页端' }}</span>
            </span>
            <span class="area-comment-more" :class="`area-comment-more-${entry.id}`"></span>
            <div class="area-comm-more">
              <span class="area-comm-report" :class="`area-comm-report-${entry.id}`" @click="openSource">举报</span>
            </div>
          </div>
        </div>
        <span v-if="hasFloor" class="index-comment">#{{ entry.floor }}</span>
      </div>
      <div class="editor-holder" :class="top ? 'editor-holder-main' : 'editor-holder-sec'" :id="`editor-holder-${entry.id}`"></div>
      <div :id="`comment-sec-${entry.id}`">
        <div v-if="children.length" class="area-comment-sec area-sec-close clearfix">
          <div class="area-sec-list" :id="`area-sec-list-${entry.id}`">
            <LegacyCommentItem
              v-for="child in visibleChildren"
              :key="child.id"
              :entry="child"
              :referer="referer"
              :top="false"
              :sub-map="null"
            />
          </div>
          <div v-if="children.length > 2" class="area-sec-more" :class="`area-sec-more-${entry.id}`">
            <span class="total-count">共 {{ children.length }} 条回复,</span>
            <span class="area-sec-seemore" :data-commentid="entry.id" @click="expanded = !expanded">{{ expanded ? '收起' : '点击查看' }}</span>
          </div>
          <div v-else></div>
        </div>
      </div>
      <hr v-if="top && !nohr" />
    </div>
  </div>
</template>
