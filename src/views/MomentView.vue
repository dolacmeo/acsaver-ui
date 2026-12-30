<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { fetchComments } from '../api/client';
import { mediaUrl } from '../api/paths';
import type { ArticleDetail, CommentsFile } from '../api/types';
import { useDetail } from '../composables/useDetail';
import OldComments from '../components/OldComments.vue';
import OldErrorState from '../components/OldErrorState.vue';
import { pageBread, pageReferer } from '../state/page';
import { useDocumentTitle } from '../composables/useDocumentTitle';
import { formatCount, formatDateTime } from '../utils/format';

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const { detail, error, loading } = useDetail('moment', id);
const moment = computed(() => detail.value as ArticleDetail | null);
const up = computed(() => moment.value?.up ?? null);
useDocumentTitle(() => `${up.value?.name || ''}动态`);
const comments = ref<CommentsFile | null>(null);
let seq = 0;
watch(detail, (value) => { if (value) { pageReferer.value = value.url; pageBread.value = null; } }, { immediate: true });
watch(moment, (value) => {
  if (!value) return;
  const my = ++seq;
  if (value.comments) {
    fetchComments(value.comments, 'moment', value.id).then((file) => { if (my === seq) comments.value = file; }).catch(() => undefined);
  }
}, { immediate: true });
const meta = computed(() => (moment.value?.meta ?? {}) as Record<string, any>);
const avatar = computed(() => {
  const d = moment.value;
  if (!d?.up || d.up.uid == null) return '/acassets/img/defaultAvatar.jpg';
  return mediaUrl(d.members?.[String(d.up.uid)]?.avatar) ?? '/acassets/img/defaultAvatar.jpg';
});
const images = computed(() => (moment.value?.images ?? []).map((rel) => mediaUrl(rel)).filter((x): x is string => Boolean(x)));
const timeText = computed(() => formatDateTime(Number(meta.value.publish_time ?? moment.value?.saved_at ?? 0)));
const imageClass = computed(() => `member-feed-moment-image member-feed-moment-image-${images.value.length}`);
</script>

<template>
  <OldErrorState v-if="error" :message="error.message" />
  <div v-else-if="loading" class="loading"><img src="/acassets/img/loading.gif" alt="" />Loading...</div>
  <div v-else-if="moment" class="ac-moment">
    <div class="ac-moment-wrap">
      <div class="ac-moment-feed">
        <div class="member-feed-user">
          <div class="feed-up">
            <div class="feed-up-avatar">
              <a :href="up?.uid != null ? `https://www.acfun.cn/u/${up.uid}` : 'https://www.acfun.cn'" target="_blank" rel="noopener">
                <img :src="avatar" :alt="up?.name || ''" @error="($event.target as HTMLImageElement).src = '/acassets/img/defaultAvatar.jpg'" />
                <div class="live-status">直播</div>
              </a>
            </div>
            <div class="feed-up-info">
              <div class="up-name no-color">
                <a class="text-overflow" :href="up?.uid != null ? `https://www.acfun.cn/u/${up.uid}` : 'https://www.acfun.cn'" target="_blank" rel="noopener">{{ up?.name || 'AcFun UP主' }}</a>
              </div>
              <div class="verify"></div>
              <span class="feed-time">{{ timeText }}</span>
            </div>
          </div>
        </div>
        <div class="feed-content">
          <div class="member-feed-moment">
            <a id="srcUrl" :href="moment.url" target="_blank" rel="noopener"></a>
            <div class="member-feed-text" v-html="moment.content.html"></div>
            <div v-if="images.length" :class="imageClass">
              <img v-for="(src, index) in images" :key="index" :src="src" alt="" />
              <div></div>
            </div>
          </div>
        </div>
        <div class="member-feed-interactive">
          <div class="feed-interactive">
            <div class="feed-interactive-comment active">
              <span class="ac-icon"><i class="iconfont">&#xe627;</i></span>
              <span>{{ formatCount(Number(meta.comment_count ?? comments?.total ?? 0)) }}</span>
            </div>
            <div class="feed-interactive-banana">
              <span class="icon_path ac-icon"><i class="iconfont">&#xe62a;</i></span>
              <span class="icon_fill ac-icon"><i class="iconfont">&#xe154;</i></span>
              <span>{{ formatCount(Number(meta.banana_count ?? 0)) }}</span>
            </div>
            <div class="feed-interactive-like">
              <span class="icon_path ac-icon"><i class="iconfont">&#xe629;</i></span>
              <span class="icon_fill ac-icon"><i class="iconfont">&#xe660;</i></span>
              <span>{{ formatCount(Number(meta.like_count ?? 0)) }}</span>
            </div>
            <div class="feed-interactive-repost">
              <span class="ac-icon"><i class="iconfont">&#xe628;</i></span>
              <span>{{ formatCount(Number(meta.share_count ?? 0)) }}</span>
              <div class="ac-trigger-content" data-popper-placement="bottom-start">
                <div class="member-feed-share">
                  <div class="share-title">分享本动态给朋友吧</div>
                  <div class="share-action-area">
                    <div class="share-action-area-left"><div class="qrcode"><img src="/acassets/img/logo-gray.png" alt="" /></div><p>打开右侧app</p><p>扫码转发</p></div>
                    <div class="share-action-area-right">
                      <div class="share-type"><a class="share-icon acfun-app"></a><a title="分享到百度贴吧" class="share-icon bds_tieba"></a><a title="分享到新浪微博" class="share-icon weibo bds_tsina"></a><a title="分享到QQ空间" class="share-icon qzone bds_qzone"></a></div>
                      <p>分享动态到博客或论坛</p>
                      <div class="share-copy"><input aria-label="" readonly class="share-copy-content" :value="moment.url" /><div class="share-copy-btn">复制动态地址</div></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="pagelet_newcomment">
            <OldComments :comments="comments" :referer="moment.url" />
          </div>
        </div>
        <div class="feed-more"><span class="ac-icon"><i class="iconfont">&#xe167;</i></span></div>
      </div>
    </div>
  </div>
</template>
