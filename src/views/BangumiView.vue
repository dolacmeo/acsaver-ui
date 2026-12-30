<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { fetchComments, fetchDanmaku, fetchDetail } from '../api/client';
import { legacyErrorMessage } from '../api/errors';
import type { CommentsFile, DanmakuFile, VideoDetail } from '../api/types';
import SiteHeader from '../components/SiteHeader.vue';
import SiteFooter from '../components/SiteFooter.vue';
import SiteToolbar from '../components/SiteToolbar.vue';
import OldErrorState from '../components/OldErrorState.vue';
import LegacyPlayer from '../components/LegacyPlayer.vue';
import LegacyComments from '../components/LegacyComments.vue';
import LegacyDanmakuPanel from '../components/LegacyDanmakuPanel.vue';
import LegacyRecommend from '../components/LegacyRecommend.vue';
import {
  buildBangumiView,
  loadUpContext,
  resolveDetailAvatar,
  toLegacyDanmaku,
  type LegacyDanmakuItem,
} from '../legacy/data';
import { setRefererMeta } from '../legacy/pageStyle';
import { fillQrCodes } from '../legacy/qr';
import { copyText, formatCountAcfun, sharePlatformLinks, type AnyObj } from '../legacy/util';

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const view = ref<AnyObj | null>(null);
const detail = ref<VideoDetail | null>(null);
const errorMessage = ref('');
const commentsData = ref<CommentsFile | null>(null);
const danmakuItems = ref<LegacyDanmakuItem[] | null>(null);
const currentIndex = ref(0);
const episodeText = ref('');
const commentPage = ref(1);
const commentPages = ref(1);
const mainRef = ref<HTMLElement | null>(null);
const playerRef = ref<InstanceType<typeof LegacyPlayer> | null>(null);
const descExpanded = ref(false);
const descFoldable = ref(false);
const descRef = ref<HTMLElement | null>(null);
let loadSeq = 0;
let danmakuSeq = 0;

const currentPart = computed<AnyObj | null>(() => view.value?.parts?.[currentIndex.value] ?? null);
const nextPartLabel = computed<string | null>(() => {
  const parts = view.value?.parts as AnyObj[] | undefined;
  const next = parts?.[currentIndex.value + 1];
  return next ? String(next.label || next.title || '') : null;
});
const prevEnabled = computed(() => Boolean(commentsData.value) && commentPage.value > 1);
const nextEnabled = computed(() => Boolean(commentsData.value) && commentPage.value < commentPages.value);
const sourceHref = computed(() => (view.value ? `https://www.acfun.cn/bangumi/aa${view.value.id}` : 'https://www.acfun.cn'));
const displayDanmakuCount = computed(() => {
  const rawData = view.value?.raw?.data ?? {};
  const rawCount = Number(rawData.danmakuCount ?? detail.value?.meta?.danmaku_count ?? 0);
  if (rawCount > 0) return String(rawData.danmakuCountShow ?? formatCountAcfun(rawCount));
  return formatCountAcfun(danmakuItems.value?.length ?? 0);
});
const introText = computed(() => String(view.value?.raw?.data?.bangumiIntro || ''));
const canFoldIntro = computed(() => descFoldable.value);
const shareLinks = computed(() => sharePlatformLinks(sourceHref.value, String(view.value?.raw?.data?.bangumiTitle || '')));

/** 按线上逻辑判断简介是否需要“展开”：仅当简介正文本身超过两行（44px）时才折叠。 */
async function measureIntroFold(): Promise<void> {
  descFoldable.value = false;
  descExpanded.value = false;
  await nextTick();
  const el = descRef.value;
  if (el) descFoldable.value = el.offsetHeight > 44;
}

function openOnline(url: string): void {
  window.open(url, '_blank', 'noopener');
}

function copyShare(): void {
  if (view.value) void copyText(String(view.value.url || sourceHref.value));
}

async function loadDanmaku(part: AnyObj | null): Promise<void> {
  const my = ++danmakuSeq;
  const d = detail.value;
  if (!d || !part || !part.danmakuRel) {
    danmakuItems.value = null;
    return;
  }
  try {
    const file: DanmakuFile = await fetchDanmaku(String(part.danmakuRel), 'bangumi', d.id, part.danmakuPart);
    if (my === danmakuSeq) danmakuItems.value = toLegacyDanmaku(file);
  } catch {
    if (my === danmakuSeq) danmakuItems.value = null;
  }
}

function selectPart(indexValue: string | number): void {
  const index = Number(indexValue);
  if (index === currentIndex.value || !view.value) return;
  currentIndex.value = index;
  const part = view.value.parts?.[index];
  if (part) episodeText.value = part.label;
}

async function load(): Promise<void> {
  const my = ++loadSeq;
  errorMessage.value = '';
  view.value = null;
  detail.value = null;
  commentsData.value = null;
  danmakuItems.value = null;
  currentIndex.value = 0;
  episodeText.value = '';
  commentPage.value = 1;
  commentPages.value = 1;
  try {
    const d = (await fetchDetail('bangumi', id.value)) as VideoDetail;
    const ctx = await loadUpContext(d);
    const uid = String(ctx.user.href || d.up?.uid || '');
    const avatarUrl = await resolveDetailAvatar(d, uid, d.members?.[uid]?.avatar);
    const built = buildBangumiView(d, ctx, avatarUrl);
    if (my !== loadSeq) return;
    detail.value = d;
    view.value = built;
    descExpanded.value = false;
    episodeText.value = built.initialEpisode;
    document.title = `${built.raw.data.bangumiTitle} - AcSaver`;
    setRefererMeta(built.url);
    await nextTick();
    await measureIntroFold();
    fillQrCodes(mainRef.value, built.url);
    void loadDanmaku(built.parts?.[0] ?? null);
    if (d.comments) {
      fetchComments(d.comments, 'bangumi', d.id)
        .then((file) => {
          if (my === loadSeq) commentsData.value = file;
        })
        .catch(() => {
          /* keep empty comment shell */
        });
    }
  } catch (cause) {
    if (my !== loadSeq) return;
    errorMessage.value = legacyErrorMessage(cause);
  }
}

watch(currentIndex, () => {
  void loadDanmaku(currentPart.value);
});
watch(
  () => route.params.id,
  () => {
    void load();
  },
);

function seekFromDanmaku(seconds: number): void {
  playerRef.value?.seek(seconds);
}

onMounted(() => {
  void load();
});
</script>

<template>
  <OldErrorState v-if="errorMessage" :message="errorMessage" />
  <template v-else-if="view && detail">
    <SiteHeader variant="detail" :referer="view.url" :bangumi-breadcrumb="true" logo-href="/anime.html" />
    <div id="main" ref="mainRef">
      <div id="movie-player"></div>
      <div id="main-content" class="clearfix" style="margin: 0px auto">
        <div class="left-column">
          <LegacyPlayer
            ref="playerRef"
            :video-url="currentPart?.videoUrl ?? null"
            :poster-url="currentPart?.posterUrl ?? null"
            :scenes="currentPart?.scenes ?? null"
            :video-width="currentPart?.videoWidth ?? null"
            :video-height="currentPart?.videoHeight ?? null"
            :danmaku="danmakuItems"
            :source-url="view.url"
            :error-text="currentPart?.error ?? ''"
            :quality-label="currentPart?.videoQuality ?? null"
            :next-label="nextPartLabel"
            @next="selectPart(currentIndex + 1)"
          />
          <div class="video-description clearfix dark-style">
            <h1 class="title" id="bangumiTitle">
              {{ view.raw.data.bangumiTitle }}&nbsp;：<span class="episode">{{ episodeText }}</span>
            </h1>
            <div class="action-area">
              <div class="left-area">
                <div class="views">
                  <span class="viewsCount">{{ view.raw.data.playCountShow }}</span>播放
                </div>
                <div class="danmu">
                  <span class="danmuCount sp2">{{ displayDanmakuCount }}</span>弹幕
                </div>
                <div class="comment">
                  <span class="commentCount">{{ view.raw.data.commentCountShow }}</span>评论
                </div>
              </div>
              <div class="right-area">
                <div class="like">
                  <span class="icon"></span>
                  <span class="likeCount">{{ view.raw.data.bangumiLikeCountShow }}</span>
                </div>
                <div class="banana">
                  <span class="icon"></span>
                  <span class="bananaCount">{{ view.raw.data.bangumiBananaCountShow }}</span>
                </div>
                <div class="share">
                  <span class="icon"></span>
                  <span class="shareCount">分享</span>
                  <div class="share-module">
                    <div class="share-title">分享本番剧给朋友吧</div>
                    <div class="share-action-area">
                      <div class="share-left-area">
                        <div class="qrcode"><img src="/assets/img/404img.png" data-qr alt="" /></div>
                        <p class="scan">扫一扫</p>
                        <p>分享到微信/朋友圈</p>
                      </div>
                      <div class="share-right-area">
                        <div class="share-type">
                          <a class="bds_tieba" title="分享到百度贴吧" :href="shareLinks.tieba" target="_blank" rel="noopener"></a>
                          <a class="weibo bds_tsina" title="分享到新浪微博" :href="shareLinks.weibo" target="_blank" rel="noopener"></a>
                          <a class="qzone bds_qzone" title="分享到QQ空间" :href="shareLinks.qzone" target="_blank" rel="noopener"></a>
                        </div>
                        <div class="share-container">
                          <div id="share-component">
                            <div class="share-desc">分享番剧到博客或论坛</div>
                            <div class="area-share clearfix">
                              <input
                                aria-label=""
                                id="videoUrl"
                                type="text"
                                readonly
                                class="ipt-url fl"
                                :value="sourceHref"
                              />
                              <span
                                data-clipboard-target="#videoUrl"
                                class="copy fl cp-url"
                                @click="copyShare"
                                >复制视频地址</span
                              >
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div class="mobile" style="display: inline-block">
                  <span class="icon"></span>
                  <span class="usemobile">手机看</span>
                  <div class="mobile-module">
                    <div class="mobile-title">手机扫码观看番剧</div>
                    <div class="mobile-action-area">
                      <div class="mobile-left-area">
                        <div class="qrcode"><img src="/assets/img/404img.png" data-qr alt="" /></div>
                        <p>扫一扫手机继续观看</p>
                      </div>
                      <div class="mobile-right-area"><p>{{ view.raw.data.bangumiTitle }}&nbsp;：{{ episodeText }}</p></div>
                    </div>
                  </div>
                </div>
                <div class="more-action">
                  <div class="report"><a class="report-btn" :href="sourceHref" target="_blank" rel="noopener">举报视频</a></div>
                </div>
                <div class="collection">
                  <span class="icon-ks icon-button_fast_zhuifan"></span>
                  <span class="collection-status">追番</span>
                  <span class="collectionCount">{{ view.raw.data.stowCountShow }}</span>
                </div>
              </div>
            </div>
          </div>
          <div class="introduction">
            <div class="content-description" :class="{ gheight: canFoldIntro && !descExpanded }">
              <div ref="descRef" class="description-container" :class="{ fold: canFoldIntro && !descExpanded }">{{ introText }}</div>
            </div>
            <div
              v-if="canFoldIntro"
              class="desc-operate"
              :class="descExpanded ? 'close' : 'open'"
              style="display: inline-block"
              @click="descExpanded = !descExpanded"
            >
              {{ descExpanded ? '收起' : '展开' }}
            </div>
            <div class="tag" id="bd_tag">
              <span v-for="(tag, index) in view.raw.data.bangumiStyleList" :key="index" class="tag-single fl">
                <a
                  :href="'https://www.acfun.cn/search?keyword=' + (tag.name || '')"
                  :data-tid="tag.id ?? ''"
                  target="_blank"
                  rel="noopener"
                  class="fl"
                  >{{ tag.name }}</a
                >
              </span>
            </div>
          </div>
          <div class="pagelet_newcomment" style="visibility: visible">
            <LegacyComments
              v-model="commentPage"
              :comments="commentsData"
              :referer="view.url"
              :fallback-total="Number(view.raw.data.commentCount ?? 0)"
              @update:total-pages="commentPages = $event"
            />
          </div>
        </div>
        <div class="right-column">
          <LegacyDanmakuPanel :items="danmakuItems" @seek="seekFromDanmaku" />
          <div class="right-list">
            <div class="basic-info">
              <div class="part-head clearfix">
                <div class="bangumi-info">
                  <h1 class="part-title" :title="view.raw.data.bangumiTitle">{{ view.raw.data.bangumiTitle }}</h1>
                  <p class="update-status" :title="view.raw.data.latestItem">{{ view.raw.data.latestItem }}</p>
                </div>
                <div
                  class="follow-bangumi icon-ks icon-button_fast_zhuifan"
                  title="前往线上番剧页"
                  @click="openOnline(sourceHref)"
                  >追番</div
                >
              </div>
            </div>
            <div v-if="view.raw.data.relatedBangumis.length > 1" class="bangumi-list showAll">
              <div
                v-for="season in view.raw.data.relatedBangumis"
                :key="season.id"
                class="bangumi-item"
                :class="{ active: String(season.id) === String(view.raw.data.bangumiId) }"
                :data-id="season.id"
              >
                <span class="bangumi-item-title" :title="season.name">{{ season.name }}</span>
              </div>
            </div>
            <div id="pagelet_partlist" style="visibility: visible">
              <div class="part">
                <div class="fl part-wrap">
                  <ul class="scroll-div over-parts" :class="{ 'double-column': view.parts.length > 20 }">
                    <li
                      v-for="(part, index) in view.parts"
                      :key="part.id + '-' + index"
                      class="single-p"
                      :class="{ active: index === currentIndex }"
                      :data-index="index"
                      :data-href="part.legacyHref"
                      :title="part.episodeTitle || part.title"
                      :data-id="view.raw.data.bangumiId"
                      :data-vid="part.videoId"
                      :data-title="part.label"
                      @click="selectPart(index)"
                    >
                      {{ part.label }}
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
          <LegacyRecommend variant="bangumi" :current-id="String(view.id)" />
        </div>
      </div>
    </div>
    <SiteFooter />
    <SiteToolbar
      variant="detail"
      :prev-enabled="prevEnabled"
      :next-enabled="nextEnabled"
      @prev="commentPage > 1 && commentPage--"
      @next="commentPage < commentPages && commentPage++"
    />
  </template>
</template>
