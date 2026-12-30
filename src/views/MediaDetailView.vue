<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { fetchComments, fetchDanmaku } from '../api/client';
import { mediaUrl } from '../api/paths';
import type { CommentsFile, DanmakuItem, VideoDetail, VideoPart } from '../api/types';
import { useDetail } from '../composables/useDetail';
import OldPlayer from '../components/OldPlayer.vue';
import OldDanmakuList from '../components/OldDanmakuList.vue';
import OldComments from '../components/OldComments.vue';
import OldRecommend from '../components/OldRecommend.vue';
import OldErrorState from '../components/OldErrorState.vue';
import { pageBread, pageReferer } from '../state/page';
import { useDocumentTitle } from '../composables/useDocumentTitle';
import { formatCount, formatDate, formatDateTime } from '../utils/format';

const props = defineProps<{ type: 'video' | 'bangumi' }>();
const route = useRoute();
const router = useRouter();
const id = computed(() => String(route.params.id ?? ''));
const { detail, error, loading } = useDetail(() => props.type, id);
const videoDetail = computed(() => detail.value as VideoDetail | null);
const parts = computed<VideoPart[]>(() => videoDetail.value?.parts ?? []);
const currentIndex = ref(0);
const comments = ref<CommentsFile | null>(null);
const danmakuItems = ref<DanmakuItem[]>([]);
const playerRef = ref<InstanceType<typeof OldPlayer> | null>(null);
let seq = 0;

watch(detail, (value) => {
  if (!value) return;
  pageReferer.value = value.url;
  const meta = (((value as any).meta) ?? {}) as Record<string, any>;
  const ch = meta.channel;
  if (props.type === 'bangumi') pageBread.value = { parentName: '番剧' };
  else if (ch && typeof ch === 'object') pageBread.value = { parentName: ch.parentName, name: ch.name, parentId: ch.parentId, id: ch.id };
  else pageBread.value = { parentName: '视频' };
}, { immediate: true });
watch(() => route.query.part, (value) => {
  const n = Number(value);
  if (Number.isInteger(n) && n >= 0 && n < parts.value.length) currentIndex.value = n;
}, { immediate: true });
watch(parts, (list) => { if (currentIndex.value >= list.length) currentIndex.value = 0; });
const currentPart = computed(() => parts.value[currentIndex.value] ?? null);
const currentTitle = computed(() => {
  const d = videoDetail.value;
  if (!d) return '';
  if (props.type === 'bangumi' && currentPart.value?.title) return `${d.title}：${currentPart.value.title}`;
  return d.title;
});
useDocumentTitle(() => videoDetail.value?.title ?? '');
const up = computed(() => videoDetail.value?.up ?? null);
const upAvatar = computed(() => {
  const d = videoDetail.value;
  if (!d?.up || d.up.uid == null) return '/acassets/img/defaultAvatar.jpg';
  return mediaUrl(d.members?.[String(d.up.uid)]?.avatar) ?? '/acassets/img/defaultAvatar.jpg';
});
const videoUrl = computed(() => mediaUrl(currentPart.value?.video?.path));
const posterUrl = computed(() => mediaUrl(videoDetail.value?.cover));
const danmakuCount = computed(() => danmakuItems.value.length);
const tags = computed(() => videoDetail.value?.meta.tags ?? []);
const description = computed(() => videoDetail.value?.meta.description ?? '');
const publishText = computed(() => formatDateTime(videoDetail.value?.meta.publish_time ?? 0));
const savedText = computed(() => formatDate(videoDetail.value?.saved_at ?? 0));
const latestItem = computed(() => String(((videoDetail.value?.meta ?? {}) as Record<string, any>).latest_item ?? '') || currentPart.value?.title || '');
const partStatusText = computed(() => currentPart.value?.status === 'failed' ? `视频缺失：${currentPart.value.error || '下载失败'}` : '');

async function loadPartData() {
  const d = videoDetail.value;
  const part = currentPart.value;
  const my = ++seq;
  danmakuItems.value = [];
  if (!d || !part) return;
  const tasks: Promise<void>[] = [];
  if (part.danmaku) {
    tasks.push(fetchDanmaku(part.danmaku, d.type, d.id, part.index).then((file) => {
      if (my === seq) danmakuItems.value = file.items;
    }).catch(() => undefined));
  }
  if (d.comments) {
    tasks.push(fetchComments(d.comments, d.type, d.id).then((file) => {
      if (my === seq) comments.value = file;
    }).catch(() => undefined));
  } else {
    comments.value = null;
  }
  await Promise.all(tasks);
}
watch([videoDetail, currentIndex], () => { void loadPartData(); }, { immediate: true });
function selectPart(index: number) {
  if (index === currentIndex.value || index < 0 || index >= parts.value.length) return;
  currentIndex.value = index;
  void router.replace({ query: { ...route.query, part: String(index) } });
}
function seekFromDanmaku(timeMs: number) { playerRef.value?.seek(timeMs / 1000); }
function countOf(key: string): number { return Number(((videoDetail.value?.meta ?? {}) as Record<string, any>)[key] ?? 0); }
</script>

<template>
  <OldErrorState v-if="error" :message="error.message" />
  <div v-else-if="loading" class="loading"><img src="/acassets/img/loading.gif" alt="" />Loading...</div>
  <div v-else-if="videoDetail" id="main" :class="{ 'single-part': type === 'video' }">
    <div id="main-content" class="clearfix" style="margin: 0 auto">
      <div class="left-column">
        <OldPlayer ref="playerRef" :video-url="videoUrl" :poster="posterUrl" :danmaku="danmakuItems" :source-url="videoDetail.url" />
        <div v-if="partStatusText" class="video-part-warning">{{ partStatusText }}</div>
        <div class="video-description clearfix dark-style">
          <h1 v-if="type === 'bangumi'" id="bangumiTitle" class="title">
            <a id="srcUrl" :href="videoDetail.url" target="_blank" rel="noopener">{{ videoDetail.title }}&nbsp;：
              <span class="episode">{{ currentPart?.title || '' }}</span></a>
          </h1>
          <h1 v-else class="title">
            <a id="srcUrl" :href="videoDetail.url" target="_blank" rel="noopener" style="cursor: default"><span>{{ currentTitle }}</span></a>
          </h1>
          <div class="action-area">
            <div class="left-area">
              <template v-if="type === 'bangumi'">
                <div class="views"><span class="viewsCount">{{ formatCount(videoDetail.meta.view_count) }}</span>播放</div>
                <div class="danmu"><span class="danmuCount sp2">{{ formatCount(danmakuCount) }}</span>弹幕</div>
                <div class="comment"><span class="commentCount">{{ formatCount(videoDetail.meta.comment_count) }}</span>评论</div>
              </template>
              <template v-else>
                <div class="views"><span class="viewsCount" :title="String(videoDetail.meta.view_count)">{{ formatCount(videoDetail.meta.view_count) }}</span>播放</div>
                <div class="danmu"><span class="danmuCount sp2" :title="String(danmakuCount)">{{ formatCount(danmakuCount) }}</span>弹幕</div>
                <div class="comment"><span class="commentCount" :title="String(videoDetail.meta.comment_count)">{{ formatCount(videoDetail.meta.comment_count) }}</span>评论</div>
                <div class="cache"><span>{{ savedText }}</span><span>缓存</span></div>
              </template>
            </div>
            <div class="right-area">
              <template v-if="type === 'bangumi'">
                <div class="like"><span class="icon"></span><span class="likeCount">{{ formatCount(videoDetail.meta.like_count) }}</span></div>
                <div class="banana"><span class="icon"></span><span class="bananaCount">{{ formatCount(countOf('banana_count')) }}</span></div>
                <div class="share"><span class="icon"></span><span>分享</span></div>
                <div class="collection active"><span class="icon-ks icon-button_fast_zhuifan_p"></span><span class="collection-status">已追番</span><span class="collectionCount">{{ formatCount(countOf('stow_count')) }}</span></div>
              </template>
              <template v-else>
                <div class="like"><span class="icon"></span><span class="likeCount" :title="String(videoDetail.meta.like_count)">{{ formatCount(videoDetail.meta.like_count) }}</span></div>
                <div class="collection"><span class="icon"></span><span class="collectionCount">{{ formatCount(countOf('stow_count')) }}</span></div>
                <div class="banana"><span class="icon"></span><span class="bananaCount">{{ formatCount(countOf('banana_count')) }}</span></div>
                <div class="share"><span class="icon"></span><span>{{ formatCount(countOf('share_count')) }}</span>
                  <div class="share-module">
                    <div class="share-title">分享本视频给朋友吧</div>
                    <div class="share-action-area">
                      <div class="share-left-area"><div class="qrcode"><img src="/acassets/img/logo-gray.png" alt="" /></div><p class="scan">扫一扫</p><p>分享到微信/朋友圈</p></div>
                      <div class="share-right-area"><div class="share-type"></div><div class="share-container"><div id="share-component"><div class="share-desc">获取原视频地址</div><div class="area-share clearfix"><input aria-label="" id="videoUrl" class="ipt-url fl" type="text" readonly :value="videoDetail.url" /><span class="copy fl cp-url">复制</span></div></div></div></div>
                    </div>
                  </div>
                </div>
                <div class="mobile" style="display: inline-block"><span class="icon"></span>
                  <div class="mobile-module">
                    <div class="mobile-title">手机扫码观看视频</div>
                    <div class="mobile-action-area"><div class="mobile-left-area"><div class="qrcode"><img src="/acassets/img/logo-gray.png" alt="" /></div><p>扫一扫手机继续观看</p></div><div class="mobile-right-area"><p>{{ videoDetail.title }}</p></div></div>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>
        <div class="introduction">
          <template v-if="type === 'video'">
            <div class="up-area">
              <div class="up-details">
                <a :href="up?.uid != null ? `https://www.acfun.cn/u/${up.uid}` : 'https://www.acfun.cn'" class="up-avatar up-avatar-wrapper" target="_blank" rel="noopener">
                  <img :src="upAvatar" class="avatar live-avatar" :alt="up?.name || ''" @error="($event.target as HTMLImageElement).src = '/acassets/img/defaultAvatar.jpg'" />
                </a>
                <div class="up-data">
                  <div class="up-info">
                    <a class="up-name" :href="up?.uid != null ? `https://www.acfun.cn/u/${up.uid}` : 'https://www.acfun.cn'" target="_blank" rel="noopener">{{ up?.name || 'AcFun UP主' }}</a>
                  </div>
                  <div class="publish-time">发布于&nbsp;{{ publishText }}</div>
                </div>
              </div>
              <div class="up-interactive">
                <div class="follow-up not-follow">关注&nbsp;{{ up?.fan_count != null ? formatCount(up.fan_count) : '' }}</div>
              </div>
            </div>
          </template>
          <div class="content-description">
            <div class="description-container">{{ description }}</div>
            <div v-if="type === 'video'" class="tag" id="bd_tag">
              <span v-for="tag in tags" :key="tag" class="tag-single fl">
                <a :href="`https://www.acfun.cn/search?keyword=${encodeURIComponent(tag)}`" target="_blank" rel="noopener" class="fl">{{ tag }}</a>
              </span>
            </div>
          </div>
          <div v-if="type === 'bangumi'" class="tag" id="bd_tag">
            <span v-for="tag in tags" :key="tag" class="tag-single fl">
              <a :href="`https://www.acfun.cn/search?keyword=${encodeURIComponent(tag)}`" target="_blank" rel="noopener" class="fl">{{ tag }}</a>
            </span>
          </div>
        </div>
        <div class="pagelet_newcomment">
          <OldComments :comments="comments" :referer="videoDetail.url" />
        </div>
      </div>
      <div class="right-column">
        <div id="danmaku" class="pagelet_danmaku">
          <OldDanmakuList :items="danmakuItems" @seek="seekFromDanmaku" />
        </div>
        <template v-if="type === 'bangumi'">
          <div class="right-list">
            <div class="basic-info">
              <div class="part-head clearfix">
                <div class="bangumi-info">
                  <h1 class="part-title" :title="videoDetail.title">{{ videoDetail.title }}</h1>
                  <p class="update-status" :title="latestItem">{{ latestItem }}</p>
                </div>
                <div class="follow-bangumi followed icon-ks">已追番</div>
              </div>
            </div>
            <div v-if="parts.length" id="pagelet_partlist">
              <div class="part">
                <div class="fl part-wrap">
                  <ul class="scroll-div over-parts" :class="{ 'double-column': parts.length > 20 }">
                    <li
                      v-for="(part, index) in parts"
                      :key="part.index"
                      class="single-p"
                      :class="{ active: index === currentIndex }"
                      :data-index="index"
                      :data-href="part.id"
                      :data-id="part.id"
                      :data-vid="part.id"
                      :data-title="part.title"
                      :title="part.title"
                      @click="selectPart(index)"
                    >{{ part.title }}</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </template>
        <template v-else>
          <div v-if="parts.length > 1" id="pagelet_partlist">
            <div class="part">
              <div class="part-title">
                <h3>分段列表</h3>
                <p>共{{ parts.length }}P, 当前正在播放<span class="current-priority">{{ currentIndex + 1 }}</span>P</p>
              </div>
              <div class="fl part-wrap">
                <ul class="scroll-div">
                  <li
                    v-for="(part, index) in parts"
                    :key="part.index"
                    class="single-p"
                    :class="{ active: index === currentIndex }"
                    :data-index="index"
                    :data-id="part.id"
                    :data-vid="part.id"
                    :data-title="part.title"
                    :title="part.title"
                    @click="selectPart(index)"
                  >{{ part.title }}</li>
                </ul>
              </div>
            </div>
          </div>
        </template>
        <OldRecommend :variant="type" :current-id="String(videoDetail.id)" />
      </div>
    </div>
  </div>
</template>
