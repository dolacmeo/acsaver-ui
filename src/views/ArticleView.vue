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
import LegacyArticleShare from '../components/LegacyArticleShare.vue';
import LegacyRecommend from '../components/LegacyRecommend.vue';
import { buildArticleView, loadUpContext, resolveDetailAvatar } from '../legacy/data';
import { setRefererMeta } from '../legacy/pageStyle';
import { fillQrCodes } from '../legacy/qr';
import { unix2datestr, type AnyObj } from '../legacy/util';

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const view = ref<AnyObj | null>(null);
const errorMessage = ref('');
const commentsData = ref<CommentsFile | null>(null);
const commentPage = ref(1);
const commentPages = ref(1);
const mainRef = ref<HTMLElement | null>(null);
let loadSeq = 0;
let viewer: any = null;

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
const prevEnabled = computed(() => Boolean(commentsData.value) && commentPage.value > 1);
const nextEnabled = computed(() => Boolean(commentsData.value) && commentPage.value < commentPages.value);
const sourceHref = computed(() => (view.value ? `https://www.acfun.cn/a/ac${view.value.id}` : 'https://www.acfun.cn'));
const upHref = computed(() => (view.value?.raw?.user?.href ? `https://www.acfun.cn/u/${view.value.raw.user.href}` : 'https://www.acfun.cn'));
const messageHref = computed(() => `https://message.acfun.cn/im?targetid=${view.value?.raw?.user?.href ?? ''}`);
const articlePublishDate = computed(() => {
  const n = Number(view.value?.raw?.createTimeMillis ?? 0);
  if (!Number.isFinite(n) || n <= 0) return unix2datestr(view.value?.raw?.createTimeMillis, 'date');
  const d = new Date(n);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
});

function hasUpVerify(code: number): boolean {
  return Array.isArray(view.value?.up?.verifiedTypes) && view.value.up.verifiedTypes.map(Number).includes(code);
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
  const el = mainRef.value?.querySelector('.article-content');
  if (typeof Ctor === 'function' && el) {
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
  commentsData.value = null;
  commentPage.value = 1;
  commentPages.value = 1;
  destroyViewer();
  try {
    const d = (await fetchDetail('article', id.value)) as ArticleDetail;
    const ctx = await loadUpContext(d);
    const uid = String(ctx.user.href || d.up?.uid || '');
    const avatarUrl = await resolveDetailAvatar(d, uid, d.members?.[uid]?.avatar);
    const built = buildArticleView(d, ctx, avatarUrl);
    if (my !== loadSeq) return;
    view.value = built;
    document.title = `${built.raw.title} - AcSaver`;
    setRefererMeta(built.url);
    await nextTick();
    fillQrCodes(mainRef.value, built.url);
    initViewer();
    if (d.comments) {
      fetchComments(d.comments, 'article', d.id)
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
    <SiteHeader variant="detail" :referer="view.url" :breadcrumb="breadcrumb" logo-href="/index.html" />
    <div id="main" class="main" ref="mainRef">
      <section class="clearfix area contentBottom wp">
        <div class="clearfix wp area head"></div>
        <div class="content wp clearfix area">
          <div class="fl" style="width: 800px">
            <section class="art-title">
              <div class="art-title-head">
                <div class="caption">
                  {{ view.raw.title }}
                </div>
                <div class="art-title-census">
                  <div class="article-parent">
                    <a
                      :href="`https://www.acfun.cn/v/list${view.raw.channel.parentId}/index.htm`"
                      target="_blank"
                      rel="noopener"
                      class="art-channel"
                      >{{ view.raw.channel.parentName }}</a
                    >
                    <span>&nbsp;&gt;&nbsp;</span>
                    <a
                      :href="`https://www.acfun.cn/v/list${view.raw.channel.id}/index.htm`"
                      target="_blank"
                      rel="noopener"
                      class="sort-channel"
                      >{{ view.raw.channel.name }}</a
                    >
                    <span>&nbsp;&gt;&nbsp;</span>
                    <a
                      :href="`https://www.acfun.cn/v/as${view.raw.realm.realmId}`"
                      target="_blank"
                      rel="noopener"
                      class="sort-channel"
                      >{{ view.raw.realm.realmName }}</a
                    >
                  </div>
                  <div class="census-left">
                    <div class="viewcount">
                      <span>阅读量: </span><span class="quanity">{{ view.raw.formatViewCount }}</span>
                    </div>
                    <div class="comcount">
                      <span>评论: </span><span class="quanity">{{ view.raw.formatCommentCount }}</span>
                    </div>
                  </div>
                  <div class="census-right">
                    <div class="likecount">
                      <i class="icon"></i>
                      <span :title="String(view.raw.likeCount)">{{ view.raw.likeCountShow }}</span>
                    </div>
                    <div class="collectcount">
                      <i class="icon"></i>
                      <span :title="String(view.raw.stowCount)">{{ view.raw.formatStowCount }}</span>
                    </div>
                    <div data-status="0" class="bananacount J_banana">
                      <i class="icon"></i>
                      <span class="Jba_num" :title="String(view.raw.bananaCount)">{{ view.raw.formatBananaCount }}</span>
                    </div>
                    <div class="sharecount">
                      <i class="icon"></i>
                      <span class="Jba_num" :title="String(view.raw.shareCount)">分享</span>
                      <LegacyArticleShare :url="sourceHref" :top="true" />
                    </div>
                  </div>
                </div>
              </div>
            </section>
            <section class="art-subject"><div id="filter" class="clearfix"></div></section>
            <section id="article-content">
              <div id="article-up" class="article-up">
                <a :href="upHref" target="_blank" rel="noopener">
                  <div class="up-cover live-avatar" :style="{ backgroundImage: `url('${view.avatarUrl}')` }"></div>
                </a>
                <div class="up-abstract">
                  <div class="up-name">
                    <a
                      :href="upHref"
                      :style="view.raw.user.nameColor === 1 ? view.raw.user.nameStyle : undefined"
                      target="_blank"
                      rel="noopener"
                      class="upname"
                      :title="view.up.registerTime ? '注册于 ' + unix2datestr(view.up.registerTime) : undefined"
                      >{{ view.up.name }}</a
                    >
                    <div class="up-type">UP主</div>
                  </div>
                  <div class="up-time">{{ articlePublishDate }}</div>
                </div>
                <div class="action-up">
                  <a class="message-back" :href="messageHref" target="_blank" rel="noopener">回复</a>
                  <a class="reportAction" :href="sourceHref" target="_blank" rel="noopener">举报</a>
                </div>
                <div id="article-answer"></div>
                <div id="article-tags" class="clearfix"></div>
                <div class="article-content">
                  <SafeHtml dom-id="content-part1" :html="view.contentHtml" :emoticons="true" />
                </div>
                <div id="article-operation" class="clearfix">
                  <div class="likecount">
                    <i class="icon"></i>
                    <span :title="String(view.raw.likeCount)">{{ view.raw.likeCountShow }}</span>
                  </div>
                  <div class="collectcount">
                    <i class="icon"></i>
                    <span :title="String(view.raw.stowCount)">{{ view.raw.formatStowCount }}</span>
                  </div>
                  <div data-status="0" class="bananacount J_banana">
                    <i class="icon"></i>
                    <span class="Jba_num" :title="String(view.raw.bananaCount)">{{ view.raw.formatBananaCount }}</span>
                  </div>
                  <div class="sharecount">
                    <i class="icon"></i>
                    <span class="Jba_num" :title="String(view.raw.shareCount)">分享</span>
                    <LegacyArticleShare :url="sourceHref" :top="false" />
                  </div>
                </div>
                <div id="bd_tag" class="tag clearfix">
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
            </section>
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
          <div class="fr" style="width: 280px">
            <section id="up-info">
              <div class="up-detail">
                <a target="_blank" rel="noopener" :href="upHref">
                  <div class="upcover live-avatar" :style="{ backgroundImage: `url('${view.avatarUrl}')` }"></div>
                </a>
                <div class="upname">
                  <a
                    class="name float"
                    :href="upHref"
                    target="_blank"
                    rel="noopener"
                    :style="view.up.nameColor === 1 ? view.up.nameStyle : undefined"
                    >{{ view.raw.user.name }}</a
                  >
                  <span v-if="hasUpVerify(1)" class="verified-icon monkey-verified-icon" title="AcFun管理员认证(签约)"></span>
                  <span
                    v-if="hasUpVerify(2)"
                    class="verified-icon official-verified-icon"
                    :title="'AcFun官方认证\n' + (view.up.verifiedText || '')"
                  ></span>
                  <span v-if="hasUpVerify(5)" class="up-college-verified verified-icon">
                    <span class="verified-icon up-college-verified-icon"></span>
                    <span class="up-college-verified-content">
                      <span class="up-college-verified-content-text"
                        >尊贵的阿普学院标志
                        <a rel="noopener" class="link" href="//member.acfun.cn/academy" target="_blank">如何获得标志？</a>
                      </span>
                    </span>
                  </span>
                  <span
                    class="verified-icon avi-verified-icon"
                    title="AVI虚拟偶像标识"
                    style="display: none"
                  ></span>
                  <span
                    class="verified-icon advanced-danmaku-verified-icon"
                    title="高弹达人标识"
                    style="display: none"
                  ></span>
                  <div class="desc">{{ view.up.signature }}</div>
                </div>
              </div>
              <ul class="up-census">
                <li class="vote">
                  <div class="count" :title="String(view.raw.user.contributeCountValue)">
                    {{ view.raw.user.contributeCount }}
                  </div>
                  <div class="type">投稿</div>
                </li>
                <li data-status="0" class="focus">
                  <div class="count" :title="String(view.raw.user.followingCountValue)">
                    {{ view.raw.user.followingCount }}
                  </div>
                  <div class="type">关注</div>
                </li>
                <li class="follow">
                  <div class="count" :title="String(view.raw.user.fanCountValue)">{{ view.raw.user.fanCount }}</div>
                  <div class="type">粉丝</div>
                </li>
              </ul>
              <div class="up-operate">
                <div :data-uid="view.raw.user.href" class="focus">关注</div>
                <a :href="messageHref" target="_blank" rel="noopener" class="mail">私信</a>
              </div>
            </section>
            <LegacyRecommend variant="article" :current-id="String(view.id)" />
          </div>
        </div>
      </section>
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
