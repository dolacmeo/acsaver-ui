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
  buildVideoView,
  loadUpContext,
  resolveDetailAvatar,
  toLegacyDanmaku,
  type LegacyDanmakuItem,
} from '../legacy/data';
import { setRefererMeta } from '../legacy/pageStyle';
import { fillQrCodes } from '../legacy/qr';
import { copyText, formatCountAcfun, sharePlatformLinks, unix2datestr, type AnyObj } from '../legacy/util';

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const view = ref<AnyObj | null>(null);
const detail = ref<VideoDetail | null>(null);
const errorMessage = ref('');
const commentsData = ref<CommentsFile | null>(null);
const danmakuItems = ref<LegacyDanmakuItem[] | null>(null);
const currentIndex = ref(0);
const commentPage = ref(1);
const commentPages = ref(1);
const mainRef = ref<HTMLElement | null>(null);
const playerRef = ref<InstanceType<typeof LegacyPlayer> | null>(null);
const descExpanded = ref(false);
const descFoldable = ref(false);
const descRef = ref<HTMLElement | null>(null);
const descWrapRef = ref<HTMLElement | null>(null);
let loadSeq = 0;
let danmakuSeq = 0;

const currentPart = computed<AnyObj | null>(() => view.value?.parts?.[currentIndex.value] ?? null);
const nextPartLabel = computed<string | null>(() => {
  const parts = view.value?.parts as AnyObj[] | undefined;
  const next = parts?.[currentIndex.value + 1];
  return next ? String(next.label || next.title || '') : null;
});
const breadcrumb = computed(() => {
  const channel = view.value?.raw?.channel as AnyObj | null | undefined;
  if (!channel) return null;
  return {
    parentName: channel.parentName,
    parentId: channel.parentId,
    name: channel.name,
    id: channel.id,
  };
});
const displayDanmakuCount = computed(() => {
  const rawCount = Number(view.value?.raw?.danmakuCount ?? 0);
  if (rawCount > 0) return String(view.value?.raw?.danmakuCountShow);
  return formatCountAcfun(danmakuItems.value?.length ?? 0);
});
const prevEnabled = computed(() => Boolean(commentsData.value) && commentPage.value > 1);
const nextEnabled = computed(() => Boolean(commentsData.value) && commentPage.value < commentPages.value);
const sourceHref = computed(() => (view.value ? `https://www.acfun.cn/v/ac${view.value.id}` : 'https://www.acfun.cn'));
const canFoldDesc = computed(() => descFoldable.value);
const shareLinks = computed(() => sharePlatformLinks(sourceHref.value, String(view.value?.raw?.title || '')));

/** 按线上逻辑判断简介是否需要“展开”：简介+标签整体超过 44px 时折叠，折叠态下标签由 CSS 整体隐藏。 */
async function measureDescFold(): Promise<void> {
  descFoldable.value = false;
  descExpanded.value = false;
  await nextTick();
  const el = descWrapRef.value ?? descRef.value;
  if (el) descFoldable.value = el.offsetHeight > 44;
}

function openOnline(url: string): void {
  window.open(url, '_blank', 'noopener');
}

function hasVerify(code: number): boolean {
  return Array.isArray(view.value?.raw?.user?.verifiedTypes) && view.value.raw.user.verifiedTypes.map(Number).includes(code);
}
function upHref(): string {
  const href = view.value?.raw?.user?.href;
  return href ? `https://www.acfun.cn/u/${href}` : 'https://www.acfun.cn';
}
function copyShare(): void {
  if (view.value) void copyText(String(view.value.url || sourceHref.value));
}
function onAvatarError(event: Event): void {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.dataset.fallbackApplied) return;
  img.dataset.fallbackApplied = '1';
  img.src = '/assets/img/defaultAvatar.jpg';
}

async function loadDanmaku(part: AnyObj | null): Promise<void> {
  const my = ++danmakuSeq;
  const d = detail.value;
  if (!d || !part || !part.danmakuRel) {
    danmakuItems.value = null;
    return;
  }
  try {
    const file: DanmakuFile = await fetchDanmaku(String(part.danmakuRel), 'video', d.id, part.danmakuPart);
    if (my === danmakuSeq) danmakuItems.value = toLegacyDanmaku(file);
  } catch {
    if (my === danmakuSeq) danmakuItems.value = null;
  }
}

function selectPart(indexValue: string | number): void {
  const index = Number(indexValue);
  if (index === currentIndex.value || !view.value) return;
  currentIndex.value = index;
}

async function load(): Promise<void> {
  const my = ++loadSeq;
  errorMessage.value = '';
  view.value = null;
  detail.value = null;
  commentsData.value = null;
  danmakuItems.value = null;
  currentIndex.value = 0;
  commentPage.value = 1;
  commentPages.value = 1;
  try {
    const d = (await fetchDetail('video', id.value)) as VideoDetail;
    const ctx = await loadUpContext(d);
    const uid = String(ctx.user.href || d.up?.uid || '');
    const avatarUrl = await resolveDetailAvatar(d, uid, d.members?.[uid]?.avatar);
    const built = buildVideoView(d, ctx, avatarUrl);
    if (my !== loadSeq) return;
    detail.value = d;
    view.value = built;
    descExpanded.value = false;
    document.title = `${built.raw.title} - AcSaver`;
    setRefererMeta(built.url);
    await nextTick();
    await measureDescFold();
    fillQrCodes(mainRef.value, built.url);
    void loadDanmaku(built.parts?.[0] ?? null);
    if (d.comments) {
      fetchComments(d.comments, 'video', d.id)
        .then((file) => {
          if (my === loadSeq) commentsData.value = file;
        })
        .catch(() => {
          /* 评论拉取失败时保持原版空评论区 */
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
    <SiteHeader variant="detail" :referer="view.url" :breadcrumb="breadcrumb" logo-href="/index.html" />
    <div id="main" :class="{ 'single-part': (view.parts?.length ?? 0) <= 1 }" ref="mainRef">
      <div id="main-content" class="clearfix" style="margin: 0 auto">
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
            <h1 class="title">
              <span>{{ view.raw.title }}</span>
            </h1>
            <div class="action-area">
              <div class="left-area">
                <div v-if="view.raw.originalDeclare" class="originalDeclare" style="display: inline-block">
                  <span class="originalDeclareText icon-ks icon-icon_-jin-zhi-zhuan-zai">未经作者授权，禁止转载</span>
                </div>
                <div class="views">
                  <span class="viewsCount" :title="String(view.raw.viewCount)">{{ view.raw.viewCountShow }}</span>播放
                </div>
                <div class="danmu">
                  <span class="danmuCount sp2" :title="String(view.raw.danmakuCount || danmakuItems?.length || 0)">{{ displayDanmakuCount }}</span>弹幕
                </div>
                <div class="comment">
                  <span class="commentCount" :title="String(view.raw.commentCount)">{{ view.raw.commentCountShow }}</span>评论
                </div>
              </div>
              <div class="right-area">
                <div class="like">
                  <span class="icon"></span>
                  <span class="likeCount" :title="String(view.raw.likeCount)">{{ view.raw.likeCountShow }}</span>
                </div>
                <div class="collection">
                  <span class="icon"></span>
                  <span class="collectionCount" :title="String(view.raw.stowCount)">{{ view.raw.stowCountShow }}</span>
                </div>
                <div class="banana">
                  <span class="icon"></span>
                  <span class="bananaCount" :title="String(view.raw.bananaCount)">{{ view.raw.bananaCountShow }}</span>
                </div>
                <div class="share">
                  <span class="icon"></span>
                  <span class="shareCount" :title="String(view.raw.shareCount)">分享</span>
                  <div class="share-module">
                    <div class="share-title">分享本视频给朋友吧</div>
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
                            <div class="share-desc">分享视频到博客或论坛</div>
                            <div class="area-share clearfix">
                              <input
                                aria-label=""
                                id="videoUrl"
                                class="ipt-url fl"
                                type="text"
                                readonly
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
                    <div class="mobile-title">手机扫码观看视频</div>
                    <div class="mobile-action-area">
                      <div class="mobile-left-area">
                        <div class="qrcode"><img src="/assets/img/404img.png" data-qr alt="" /></div>
                        <p>扫一扫手机继续观看</p>
                      </div>
                      <div class="mobile-right-area"><p>{{ view.raw.title }}</p></div>
                    </div>
                  </div>
                </div>
                <div class="more-action">
                  <div class="report"><a class="report-btn" :href="sourceHref" target="_blank" rel="noopener">举报视频</a></div>
                </div>
              </div>
            </div>
          </div>
          <div class="introduction">
            <div class="up-area">
              <template v-if="!view.raw.staffContribute">
                <div class="up-details">
                  <a :href="upHref()" class="up-avatar up-avatar-wrapper" target="_blank" rel="noopener">
                    <img
                      :src="view.avatarUrl"
                      class="avatar live-avatar"
                      alt=""
                      @error="onAvatarError"
                    />
                  </a>
                  <div class="up-data">
                    <div class="up-info">
                      <a
                        class="up-name"
                        :href="upHref()"
                        target="_blank"
                        rel="noopener"
                        :title="view.up.registerTime ? '注册于 ' + unix2datestr(view.up.registerTime) : undefined"
                        :style="view.raw.user.nameColor === 1 ? view.raw.user.nameStyle : undefined"
                        >{{ view.raw.user.name }}</a
                      >
                      <span v-if="hasVerify(1)" class="verified-icon monkey-verified-icon" title="AcFun管理员认证"></span>
                      <span
                        v-if="hasVerify(2)"
                        class="verified-icon official-verified-icon"
                        :title="'AcFun官方认证\n' + (view.raw.user.verifiedText || '')"
                      ></span>
                      <span v-if="hasVerify(3)" class="verified-icon avi-verified-icon" title="AVI虚拟偶像标识"></span>
                      <span v-if="hasVerify(4)" class="verified-icon advanced-danmaku-verified-icon" title="高弹达人标识"></span>
                      <span v-if="hasVerify(5)" class="up-college-verified verified-icon">
                        <span class="verified-icon up-college-verified-icon"></span>
                        <span class="up-college-verified-content">
                          <span class="up-college-verified-content-text"
                            >尊贵的阿普学院标志
                            <a rel="noopener" class="link" href="//member.acfun.cn/academy" target="_blank">如何获得标志？</a>
                          </span>
                        </span>
                      </span>
                    </div>
                    <div class="publish-time">发布于&nbsp;{{ unix2datestr(view.raw.createTimeMillis, 'date') }}</div>
                  </div>
                </div>
              </template>
              <template v-else>
                <div class="up-details staff-details">
                  <a :href="`/u/${view.raw.user.href}`" class="up-avatar up-avatar-wrapper" target="_blank">
                    <img :src="view.avatarUrl" class="avatar live-avatar" alt="" />
                  </a>
                  <a :href="`/u/${view.raw.user.href}`" class="up-name">{{ view.raw.user.name }}</a>
                  <div class="role">{{ view.raw.upInfo?.staffRoleName || '' }}</div>
                  <div class="follow hidden">+</div>
                </div>
                <div v-for="(staff, index) in view.raw.staffInfos" :key="index" class="staff-details">
                  <div>
                    <a :href="`https://www.acfun.cn/u/${staff.href}`" target="_blank" rel="noopener" class="staff-avatar">
                      <img alt="" :src="'/assets/img/defaultAvatar.jpg'" class="avatar live-avatar" />
                    </a>
                  </div>
                  <a :href="`https://www.acfun.cn/u/${staff.href}`" class="staff-name">{{ staff.name }}</a>
                  <div class="role">{{ staff.staffRoleName || '' }}</div>
                  <div class="follow hidden">+</div>
                </div>
              </template>
              <div class="up-interactive">
                <div
                  class="follow-up not-follow"
                  :title="'前往线上空间：' + String(view.up.fanCountValue ?? '')"
                  @click="openOnline(upHref())"
                >
                  关注&nbsp;{{ view.raw.user.fanCount }}
                </div>
                <a class="btn-reward" :href="sourceHref" target="_blank" rel="noopener" style="text-decoration: none; line-height: 28px; text-align: center">鼓励</a>
              </div>
            </div>
            <div ref="descWrapRef" class="content-description" :class="{ gheight: canFoldDesc && !descExpanded }">
              <div ref="descRef" class="description-container" :class="{ fold: canFoldDesc && !descExpanded }">{{ view.raw.description || '' }}</div>
              <div class="tag" id="bd_tag">
                <span v-for="(tag, index) in view.raw.tagList" :key="index" class="tag-single fl">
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
            <div
              v-if="canFoldDesc"
              class="desc-operate"
              :class="descExpanded ? 'close' : 'open'"
              style="display: inline-block"
              @click="descExpanded = !descExpanded"
            >
              {{ descExpanded ? '收起' : '展开' }}
            </div>
          </div>
          <div class="pagelet_newcomment" style="visibility: visible">
            <LegacyComments
              v-model="commentPage"
              :comments="commentsData"
              :referer="view.url"
              :fallback-total="Number(view.raw.commentCount ?? 0)"
              @update:total-pages="commentPages = $event"
            />
          </div>
        </div>
        <div class="right-column">
          <LegacyDanmakuPanel :items="danmakuItems" @seek="seekFromDanmaku" />
          <div id="pagelet_partlist" :style="{ display: view.parts.length < 2 ? 'none' : undefined }">
            <div class="part">
              <div class="part-title">
                <h3>分段列表</h3>
                <p>
                  共{{ view.parts.length }}P, 当前正在播放<span class="current-priority">{{ currentIndex + 1 }}</span>P
                </p>
              </div>
              <div class="fl part-wrap">
                <ul class="scroll-div">
                  <li
                    v-for="(part, index) in view.parts"
                    :key="part.id + '-' + index"
                    class="single-p"
                    :class="{ active: index === currentIndex }"
                    :data-index="index"
                    :data-href="part.legacyHref"
                    :title="view.raw.title"
                    :data-id="view.raw.dougaId ?? view.id"
                    :data-vid="part.videoId"
                    :data-title="part.title"
                    @click="selectPart(index)"
                  >
                    {{ part.title }}
                  </li>
                </ul>
              </div>
            </div>
          </div>
          <LegacyRecommend variant="video" :current-id="String(view.id)" />
        </div>
      </div>
    </div>
    <SiteToolbar
      variant="detail"
      :prev-enabled="prevEnabled"
      :next-enabled="nextEnabled"
      @prev="commentPage > 1 && commentPage--"
      @next="commentPage < commentPages && commentPage++"
    />
    <SiteFooter />
  </template>
</template>
