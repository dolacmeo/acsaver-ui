<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { fetchComments, fetchDetail } from '../api/client';
import { legacyErrorMessage } from '../api/errors';
import type { ArticleDetail, CommentsFile } from '../api/types';
import SiteHeader from '../components/SiteHeader.vue';
import SiteFooter from '../components/SiteFooter.vue';
import SiteToolbar from '../components/SiteToolbar.vue';
import OldErrorState from '../components/OldErrorState.vue';
import SafeHtml from '../components/SafeHtml.vue';
import LegacyComments from '../components/LegacyComments.vue';
import { buildMomentView, itemExistsInLibrary, loadUpContext, resolveDetailAvatar } from '../legacy/data';
import { setRefererMeta } from '../legacy/pageStyle';
import { fillQrCodes } from '../legacy/qr';
import { copyText, legacyHref, unix2datestr, type AnyObj } from '../legacy/util';

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const view = ref<AnyObj | null>(null);
const repostLink = ref<string | null>(null);
const errorMessage = ref('');
const commentsData = ref<CommentsFile | null>(null);
const commentPage = ref(1);
const commentPages = ref(1);
const mainRef = ref<HTMLElement | null>(null);
let loadSeq = 0;
let viewer: any = null;

const raw = computed<AnyObj>(() => view.value?.raw ?? {});
const user = computed<AnyObj>(() => raw.value.user ?? {});
const repost = computed<AnyObj | null>(() => (raw.value.repostSource ?? null) as AnyObj | null);
const images = computed<string[]>(() => view.value?.images ?? []);
const userHref = computed(() => (user.value.href ? `https://www.acfun.cn/u/${user.value.href}` : 'https://www.acfun.cn'));
const repostHref = computed(() => repostLink.value || String(repost.value?.shareUrl || '#'));
const feedTimeText = computed(() => {
  const s = String(raw.value.createTime || '');
  return /^\d{4}-\d{1,2}-\d{1,2}/.test(s) ? s.slice(0, 10) : unix2datestr(raw.value.createTimeMillis, 'date');
});
const prevEnabled = computed(() => Boolean(commentsData.value) && commentPage.value > 1);
const nextEnabled = computed(() => Boolean(commentsData.value) && commentPage.value < commentPages.value);
const rtypeNames: Record<string, string> = { '1': '番剧', '2': '视频', '3': '文章', '4': '合辑', '5': '用户', '6': '评论', '10': '动态' };

function hasVerify(code: number): boolean {
  return Array.isArray(user.value.verifiedTypes) && user.value.verifiedTypes.map(Number).includes(code);
}
function copyShare(): void {
  if (view.value) void copyText(String(view.value.url || ''));
}
function onAvatarError(event: Event): void {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.dataset.fallbackApplied) return;
  img.dataset.fallbackApplied = '1';
  img.src = '/assets/img/defaultAvatar.jpg';
}

function destroyViewer(): void {
  if (viewer) {
    try {
      viewer.destroy();
    } catch {
      /* ignore */
    }
    viewer = null;
  }
}
function initViewer(): void {
  destroyViewer();
  const Ctor = (globalThis as any).Viewer;
  const el = mainRef.value?.querySelector('.member-feed-moment-image');
  if (typeof Ctor === 'function' && el && el.querySelector('img')) {
    try {
      viewer = new Ctor(el);
    } catch {
      viewer = null;
    }
  }
}

async function load(): Promise<void> {
  const my = ++loadSeq;
  errorMessage.value = '';
  view.value = null;
  repostLink.value = null;
  commentsData.value = null;
  commentPage.value = 1;
  commentPages.value = 1;
  destroyViewer();
  try {
    const d = (await fetchDetail('moment', id.value)) as ArticleDetail;
    const ctx = await loadUpContext(d);
    const uid = String(ctx.user.href || d.up?.uid || '');
    const avatarUrl = await resolveDetailAvatar(d, uid, d.members?.[uid]?.avatar);
    const built = buildMomentView(d, ctx, avatarUrl);
    let localRepost: string | null = null;
    const rep = built.raw?.repostSource as AnyObj | null;
    if (rep && [2, 3].includes(Number(rep.resourceType))) {
      const rtype = Number(rep.resourceType) === 2 ? 'video' : 'article';
      const rid = String(rep.resourceId ?? '');
      if (rid && (await itemExistsInLibrary(rtype, rid))) localRepost = legacyHref(rtype, rid);
    }
    if (my !== loadSeq) return;
    view.value = built;
    repostLink.value = localRepost;
    document.title = `@${user.value.name || ''}动态 - AcSaver`;
    setRefererMeta(built.url);
    await nextTick();
    fillQrCodes(mainRef.value, built.url);
    initViewer();
    if (d.comments) {
      fetchComments(d.comments, 'moment', d.id)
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

watch(
  () => route.params.id,
  () => {
    void load();
  },
);
onMounted(() => {
  void load();
});
onBeforeUnmount(() => {
  destroyViewer();
});
</script>

<template>
  <OldErrorState v-if="errorMessage" :message="errorMessage" />
  <template v-else-if="view">
    <div class="layout">
      <SiteHeader variant="detail" :referer="view.url" logo-href="/feed.html" />
      <main ref="mainRef">
        <div class="ac-moment">
          <div class="ac-moment-wrap">
            <div class="ac-moment-feed">
              <div class="member-feed-user">
                <div class="feed-up">
                  <div class="feed-up-avatar">
                    <a :href="userHref" target="_blank" rel="noopener">
                      <img :src="view.avatarUrl" :alt="user.name || ''" @error="onAvatarError" />
                      <div class="live-status">直播</div>
                    </a>
                    <div class="ac-trigger-content" style="min-width: 0px; display: none"></div>
                  </div>
                  <div class="feed-up-info">
                    <div class="up-name no-color">
                      <a
                        :href="userHref"
                        target="_blank"
                        rel="noopener"
                        :style="user.nameColor === 1 ? user.nameStyle : undefined"
                        class="text-overflow"
                        >{{ user.name }}</a
                      >
                      <div class="ac-trigger-content" style="min-width: 0px; display: none"></div>
                    </div>
                    <div class="verify">
                      <span v-if="hasVerify(1)" class="ac-icon ac-icon-small">
                        <img
                          src="/assets/img/icon_monkey_new.svg"
                          class="icon-img"
                          alt="AcFun管理员认证"
                          title="AcFun官方认证"
                        />
                      </span>
                      <span v-if="hasVerify(2)" class="ac-icon ac-icon-small">
                        <img
                          src="/assets/img/icon_v.svg"
                          class="icon-img"
                          alt="AcFun官方认证"
                          title="AcFun官方认证"
                        />
                      </span>
                      <span v-if="hasVerify(3)" class="ac-icon ac-icon-small">
                        <img
                          src="/assets/img/icon_avi.svg"
                          class="icon-img"
                          alt="AVI虚拟偶像标识"
                          title="AVI虚拟偶像标识"
                        />
                      </span>
                      <span v-if="hasVerify(4)" class="ac-icon ac-icon-small">
                        <img
                          src="/assets/img/icon_gjdm.svg"
                          class="icon-img"
                          alt="高弹达人标识"
                          title="高弹达人标识"
                        />
                      </span>
                      <template v-if="hasVerify(5)">
                        <span class="ac-icon ac-icon-small ac-icon-academy">
                          <img src="/assets/img/icon_up.svg" class="icon-img" alt="阿普学院标志" />
                        </span>
                        <div
                          class="ac-trigger-content ac-verify-icon-dropdown"
                          style="min-width: 0px; margin: 0px; display: none"
                        >
                          <div>
                            <p style="color: rgb(153, 153, 153)">尊贵的阿普学院标志</p>
                            <a
                              rel="noopener"
                              href="//member.acfun.cn/academy"
                              target="_blank"
                              class="link"
                              style="display: block"
                              >如何获得标志？</a
                            >
                          </div>
                          <div data-popper-arrow="true" class="ac-trigger-content-arrow"><span></span></div>
                        </div>
                      </template>
                    </div>
                    <span class="feed-time">{{ feedTimeText }}</span>
                  </div>
                </div>
              </div>
              <div class="feed-content">
                <div class="member-feed-moment">
                  <a id="srcUrl" :href="view.url"></a>
                  <SafeHtml tag="div" klass="member-feed-text" :html="view.contentHtml" :emoticons="true" />
                  <div
                    v-if="images.length"
                    class="member-feed-moment-image"
                    :class="`member-feed-moment-image-${images.length}`"
                  >
                    <img v-for="(src, index) in images" :key="index" :src="src" alt="" />
                    <div></div>
                  </div>
                  <div v-if="repost" class="member-feed-repost-content">
                    <div class="repost-up">
                      <a :href="`https://www.acfun.cn/u/${repost.user?.userId ?? ''}`">
                        <span class="up-name">@{{ repost.user?.userName || '' }}</span>
                        <span class="follow">关注</span>
                      </a>
                    </div>
                    <div class="member-feed-resource" data-impr-show="true">
                      <div class="member-feed-text"></div>
                      <template v-if="[2, 3].includes(Number(repost.resourceType))">
                        <div
                          id="member-feed-resource-data"
                          :datatype="Number(repost.resourceType) === 2 ? 'video' : 'article'"
                          :datasrc="repost.resourceId"
                        ></div>
                        <div class="member-feed-resource-content">
                          <div class="content-left">
                            <a :href="repostHref" class="member-feed-resource-link">
                              <img :src="repost.coverUrl" alt="" class="cover" />
                              <span class="resource-tag">{{ rtypeNames[String(repost.resourceType)] || '' }}</span>
                              <div v-if="Number(repost.resourceType) === 2" class="video-time">
                                {{ repost.playDuration || '' }}
                              </div>
                            </a>
                          </div>
                          <div class="content-right">
                            <a :href="repostHref" class="member-feed-resource-link">
                              <h1 class="title text-overflow feed-link">
                                {{ repost.caption || repost.articleTitle || '' }}
                              </h1>
                              <div v-if="Number(repost.resourceType) === 2" class="desc">
                                {{ repost.detail?.description || '' }}
                              </div>
                              <div v-else-if="Number(repost.resourceType) === 3" class="desc">
                                {{ repost.articleBody || '' }}
                              </div>
                              <div class="info">
                                <template v-if="Number(repost.resourceType) === 2">
                                  <span class="view">
                                    <span class="ac-icon"><i class="iconfont">&#xe62f;</i></span>{{ repost.viewCount ?? '' }}
                                  </span>
                                  <span class="danmu">
                                    <span class="ac-icon"><i class="iconfont">&#xe630;</i></span>{{ repost.detail?.danmakuCount ?? '' }}
                                  </span>
                                </template>
                                <template v-else>
                                  <span class="view">
                                    <span class="ac-icon"><i class="iconfont">&#xe1a8;</i></span>{{ repost.viewCount ?? '' }}
                                  </span>
                                  <span class="danmu">
                                    <span class="ac-icon"><i class="iconfont">&#xe627;</i></span>{{ repost.commentCount ?? '' }}
                                  </span>
                                </template>
                              </div>
                            </a>
                          </div>
                        </div>
                      </template>
                    </div>
                  </div>
                </div>
              </div>
              <div class="member-feed-interactive">
                <div class="feed-interactive">
                  <div class="feed-interactive-repost">
                    <span class="ac-icon"><i class="iconfont">&#xe628;</i></span>
                    <span>分享</span>
                    <div class="ac-trigger-content" data-popper-placement="bottom-start">
                      <div class="member-feed-share">
                        <div class="share-title">分享本动态给朋友吧</div>
                        <div class="share-action-area">
                          <div class="share-action-area-left">
                            <div class="qrcode"><img src="/assets/img/404img.png" data-qr alt="" /></div>
                            <p>打开右侧app</p>
                            <p>扫码转发</p>
                          </div>
                          <div class="share-action-area-right">
                            <div class="share-type">
                              <a class="share-icon acfun-app"></a>
                              <a
                                title="分享到百度贴吧"
                                data-cmd="tieba"
                                data-plat="OTHER"
                                class="share-icon bds_tieba"
                              ></a>
                              <a
                                title="分享到新浪微博"
                                data-cmd="tsina"
                                data-plat="WEIBO"
                                class="share-icon weibo bds_tsina"
                              ></a>
                              <a
                                title="分享到QQ空间"
                                data-cmd="qzone"
                                data-plat="QQ_FRIENDZONE"
                                class="share-icon qzone bds_qzone"
                              ></a>
                            </div>
                            <p>分享动态到博客或论坛</p>
                            <div class="share-copy">
                              <input aria-label="" readonly class="share-copy-content" :value="view.url" />
                              <div class="share-copy-btn" @click="copyShare">复制动态地址</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="feed-interactive-comment active" @click="mainRef?.querySelector('.pagelet_newcomment')?.scrollIntoView({ behavior: 'smooth' })">
                    <span class="ac-icon"><i class="iconfont">&#xe627;</i></span>
                    <span>{{ raw.commentCount }}</span>
                  </div>
                  <div class="feed-interactive-banana">
                    <span class="icon_path ac-icon"><i class="iconfont">&#xe62a;</i></span>
                    <span class="icon_fill ac-icon"><i class="iconfont">&#xe65f;</i></span>
                    <span>{{ raw.bananaCount }}</span>
                  </div>
                  <div class="feed-interactive-like">
                    <span class="icon_path ac-icon"><i class="iconfont">&#xe629;</i></span>
                    <span class="icon_fill ac-icon"><i class="iconfont">&#xe660;</i></span>
                    <span>{{ raw.likeCount }}</span>
                  </div>
                </div>
                <div class="pagelet_newcomment" style="visibility: visible">
                  <LegacyComments
                    v-model="commentPage"
                    :comments="commentsData"
                    :referer="view.url"
                    :fallback-total="Number(raw.commentCount ?? 0)"
                    @update:total-pages="commentPages = $event"
                  />
                </div>
              </div>
              <div class="feed-more">
                <span class="ac-icon"><i class="iconfont">&#xe167;</i></span>
              </div>
            </div>
          </div>
        </div>
      </main>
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
