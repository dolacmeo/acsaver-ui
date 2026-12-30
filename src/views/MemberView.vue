<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { fetchDetail, fetchShard } from '../api/client';
import { legacyErrorMessage } from '../api/errors';
import { mediaUrl } from '../api/paths';
import type { ArticleDetail, MemberDetail, MemberProfile } from '../api/types';
import SiteHeader from '../components/SiteHeader.vue';
import SiteFooter from '../components/SiteFooter.vue';
import SiteToolbar from '../components/SiteToolbar.vue';
import OldErrorState from '../components/OldErrorState.vue';
import SafeHtml from '../components/SafeHtml.vue';
import { buildMemberRows, type MemberContributionRow } from '../legacy/data';
import { setRefererMeta } from '../legacy/pageStyle';
import { formatCountAcfun, legacyHref, slashDate, unix2datestr } from '../legacy/util';

type SpaceTab = 'contribute' | 'dynamic' | 'following' | 'followed';
type SubTab = 'video' | 'article' | 'album';
type SortMode = 'newest' | 'hotest';

interface SpaceMomentRow {
  id: string;
  html: string;
  publishTime: number;
  commentCount: number;
  bananaCount: number;
  likeCount: number;
  localUrl: string;
}

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const detail = ref<MemberDetail | null>(null);
const rows = ref<MemberContributionRow[]>([]);
const activeTab = ref<SpaceTab>('contribute');
const activeSub = ref<SubTab>('video');
const sortMode = ref<SortMode>('newest');
const sortOpen = ref(false);
const shareOpen = ref(false);
const moments = ref<SpaceMomentRow[]>([]);
const momentsLoaded = ref(false);
const momentsLoading = ref(false);
const errorMessage = ref('');
let seq = 0;

const uid = computed(() => String(detail.value?.member.uid ?? id.value));
const displayName = computed(() => detail.value?.member.name || detail.value?.title || '');
const avatarUrl = computed(() => {
  const d = detail.value;
  return mediaUrl(d?.member.avatar ?? d?.members?.[String(d?.member.uid ?? '')]?.avatar ?? null) ?? '/assets/img/defaultAvatar.jpg';
});
const signatureText = computed(() => detail.value?.member.signature?.trim() || '这个人很懒，神马都没有写…');
const memberUrl = computed(() => detail.value?.url || `https://www.acfun.cn/u/${uid.value}`);
const messageHref = computed(() => `https://message.acfun.cn/im?targetId=${encodeURIComponent(uid.value)}`);

const profile = computed<Partial<MemberProfile>>(() => detail.value?.member.profile ?? {});
const rowCountByKind = computed(() => ({
  video: rows.value.filter((r) => r.kind === 'video').length,
  article: rows.value.filter((r) => r.kind === 'article').length,
  album: rows.value.filter((r) => r.kind === 'album').length,
}));
const videoTotal = computed(() => Number(profile.value.video_count ?? 0) || rowCountByKind.value.video);
const articleTotal = computed(() => Number(profile.value.article_count ?? 0) || rowCountByKind.value.article);
const albumTotal = computed(() => Number(profile.value.album_count ?? 0) || rowCountByKind.value.album);
const contributeTotal = computed(() => videoTotal.value + articleTotal.value);
const followingRaw = computed(() => Number(profile.value.following_count ?? 0));
const followedRaw = computed(() => Number(profile.value.followed_count ?? 0));
const followingText = computed(() => formatCountAcfun(followingRaw.value));
const followedText = computed(() => formatCountAcfun(followedRaw.value));

const sortLabel = computed(() => (sortMode.value === 'newest' ? '最新' : '最热'));
const shareLinks = computed(() => {
  const u = encodeURIComponent(memberUrl.value);
  const t = encodeURIComponent(`${displayName.value}的个人空间`);
  return {
    weibo: `https://service.weibo.com/share/share.php?url=${u}&title=${t}`,
    qzone: `https://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey?url=${u}&title=${t}`,
    tieba: `https://tieba.baidu.com/f/commit/share/share?url=${u}&title=${t}`,
  };
});

function sortRows(list: MemberContributionRow[]): MemberContributionRow[] {
  return list
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const va = sortMode.value === 'newest' ? a.row.publishTime ?? 0 : a.row.viewCount ?? 0;
      const vb = sortMode.value === 'newest' ? b.row.publishTime ?? 0 : b.row.viewCount ?? 0;
      return vb - va || a.index - b.index;
    })
    .map((x) => x.row);
}

const videoRows = computed(() => sortRows(rows.value.filter((r) => r.kind === 'video')));
const articleRows = computed(() => sortRows(rows.value.filter((r) => r.kind === 'article')));
const albumRows = computed(() => sortRows(rows.value.filter((r) => r.kind === 'album')));

function rowHref(row: MemberContributionRow): string {
  return row.localUrl || row.url;
}
function playInfoText(row: MemberContributionRow): string {
  if (row.viewCount == null && row.danmakuCount == null) return '本地未保存此条详情';
  const viewText = row.viewCount != null ? formatCountAcfun(row.viewCount) : '—';
  const dmText = row.danmakuCount != null ? formatCountAcfun(row.danmakuCount) : '—';
  return `观看${viewText} • 弹幕${dmText} `;
}
function videoDateText(row: MemberContributionRow): string {
  return row.publishTime ? slashDate(row.publishTime) : '线上快照';
}
function articleInfoText(row: MemberContributionRow): string {
  const parts: string[] = [row.publishTime ? `发布于 ${slashDate(row.publishTime)}` : '仅线上快照（本地未保存详情）'];
  if (row.commentCount != null) parts.push(`${row.commentCount}条评论`);
  if (row.viewCount != null) parts.push(`${row.viewCount}人围观`);
  return parts.join(' / ');
}

function selectSub(next: SubTab): void {
  activeSub.value = next;
  sortOpen.value = false;
}
function selectSort(next: SortMode): void {
  sortMode.value = next;
  sortOpen.value = false;
}
function onCoverError(event: Event): void {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.dataset.fallbackApplied) return;
  img.dataset.fallbackApplied = '1';
  img.src = '/assets/img/default_cover.png';
}

async function loadMoments(mySeq: number): Promise<void> {
  if (momentsLoaded.value || momentsLoading.value || !detail.value) return;
  momentsLoading.value = true;
  try {
    const shard = await fetchShard('moment').catch(() => null);
    const uidStr = uid.value;
    const items = (shard?.items ?? [])
      .filter((item) => String(item.up?.uid ?? '') === uidStr)
      .sort((a, b) => b.saved_at - a.saved_at)
      .slice(0, 30);
    const built = await Promise.all(
      items.map(async (item) => {
        try {
          const d = (await fetchDetail('moment', item.id)) as ArticleDetail;
          return {
            id: String(d.id),
            html: d.content.html,
            publishTime: Number(d.meta?.publish_time ?? d.saved_at ?? 0),
            commentCount: Number(d.meta?.comment_count ?? 0),
            bananaCount: Number((d.meta as Record<string, unknown>)?.banana_count ?? 0),
            likeCount: Number(d.meta?.like_count ?? 0),
            localUrl: legacyHref('moment', String(d.id)),
          } satisfies SpaceMomentRow;
        } catch {
          return null;
        }
      }),
    );
    if (mySeq !== seq) return;
    moments.value = built.filter((m): m is SpaceMomentRow => Boolean(m));
    momentsLoaded.value = true;
  } finally {
    if (mySeq === seq) momentsLoading.value = false;
  }
}

function switchTab(tab: SpaceTab): void {
  activeTab.value = tab;
  sortOpen.value = false;
  if (tab === 'dynamic') void loadMoments(seq);
}

async function load(): Promise<void> {
  const my = ++seq;
  errorMessage.value = '';
  detail.value = null;
  rows.value = [];
  moments.value = [];
  momentsLoaded.value = false;
  activeTab.value = 'contribute';
  activeSub.value = 'video';
  sortMode.value = 'newest';
  try {
    const d = (await fetchDetail('member', id.value)) as MemberDetail;
    const builtRows = await buildMemberRows(d);
    if (my !== seq) return;
    detail.value = d;
    rows.value = builtRows;
    document.title = `${d.member.name || d.title}的个人空间 - AcSaver`;
    setRefererMeta(d.url);
  } catch (cause) {
    if (my !== seq) return;
    errorMessage.value = legacyErrorMessage(cause);
  }
}

watch(() => route.params.id, () => { void load(); });
onMounted(() => { void load(); });
</script>

<template>
  <OldErrorState v-if="errorMessage" :message="errorMessage" />
  <template v-else-if="detail">
    <SiteHeader variant="detail" :referer="detail.url" :breadcrumb="{ parentName: '个人空间', parentHref: detail.url }" logo-href="/index.html" />
    <div id="ac-space" :data-uid="uid">
      <div class="wp">
        <div id="ac-space-info" :data-uid="uid">
          <div class="container-cover">
            <div class="cover">
              <div class="user-photo live-avatar" :style="{ backgroundImage: `url('${avatarUrl}')` }"></div>
              <div class="authen"></div>
            </div>
            <div class="feed-num"></div>
            <div class="bubble"><div class="bubble-1 fl"></div><div class="bubble-2 fl"></div><div class="bubble-3 fl"></div></div>
            <div class="eating"></div>
          </div>
          <div class="info">
            <div class="fl main">
              <div class="top">
                <span class="name" :data-username="displayName">
                  <span class="text-overflow name" :title="displayName">{{ displayName }}</span>
                </span>
                <span class="common-info"><a target="_blank" rel="noopener" :href="messageHref">私信</a></span>
                <a class="report common-info" id="ac-space-report" :href="memberUrl" target="_blank" rel="noopener" style="text-decoration: none">举报</a>
                <span class="share common-info" @mouseenter="shareOpen = true" @mouseleave="shareOpen = false">
                  <span>分享</span><i class="arrow"></i>
                  <div id="space-share" class="share-content" :style="{ display: shareOpen ? 'block' : 'none' }" @mouseenter="shareOpen = true">
                    <a data-platform="weibo" class="weibo" :href="shareLinks.weibo" target="_blank" rel="noopener" title="分享到微博"></a>
                    <a data-platform="qzone" class="qzone" :href="shareLinks.qzone" target="_blank" rel="noopener" title="分享到QQ空间"></a>
                    <a data-platform="tieba" class="tieba" :href="shareLinks.tieba" target="_blank" rel="noopener" title="分享到贴吧"></a>
                    <a data-platform="wechat" class="wechat" :href="memberUrl" target="_blank" rel="noopener" title="打开线上空间"></a>
                  </div>
                </span>
              </div>
              <div class="verified text-overflow"></div>
              <div class="signature">
                <div class="preview">{{ signatureText }}</div>
                <i class="arrow" style="display: none"></i>
                <div class="complete" style="display: none">{{ signatureText }}</div>
              </div>
            </div>
            <div class="fr actions fans">
              <a
                class="button follow-btn icon-ks unfollowed"
                id="follow"
                :data-followed="followedRaw"
                data-isfollowed="false"
                :href="memberUrl"
                target="_blank"
                rel="noopener"
                title="前往线上空间关注"
                >+ 关注 {{ followedText }}</a
              >
              <a class="button btn-reward" :href="memberUrl" target="_blank" rel="noopener" title="前往线上空间鼓励">鼓励</a>
            </div>
          </div>
        </div>

        <div class="tab">
          <ul class="tab-list">
            <li :class="{ active: activeTab === 'contribute' }" data-index="contribute" @click="switchTab('contribute')">投稿<span>{{ contributeTotal }}</span></li>
            <li :class="{ active: activeTab === 'dynamic' }" data-index="dynamic" @click="switchTab('dynamic')">动态</li>
            <li :class="{ active: activeTab === 'following' }" data-index="following" @click="switchTab('following')">关注<span>{{ followingText }}</span></li>
            <li :class="{ active: activeTab === 'followed' }" data-index="followed" @click="switchTab('followed')">粉丝<span>{{ followedText }}</span></li>
          </ul>
        </div>

        <div class="tab-content" :class="{ active: activeTab === 'contribute' }" tab-index="contribute" v-show="activeTab === 'contribute'">
          <div class="ac-space-contribute-list">
            <ul class="tags">
              <li :class="{ active: activeSub === 'video' }" data-index="video" :data-count="videoTotal" @click="selectSub('video')">视频<span>{{ videoTotal }}</span></li>
              <li :class="{ active: activeSub === 'article' }" data-index="article" :data-count="articleTotal" @click="selectSub('article')">文章<span>{{ articleTotal }}</span></li>
              <li :class="{ active: activeSub === 'album' }" data-index="album" :data-count="albumTotal" @click="selectSub('album')">合辑<span>{{ albumTotal }}</span></li>
              <li @mouseenter="sortOpen = true" @mouseleave="sortOpen = false">
                <span id="ac-space-contribute-sort" @click="sortOpen = !sortOpen">{{ sortLabel }}</span>
                <i class="arrow"></i>
                <ul class="sort" :class="{ open: sortOpen }" :style="{ display: sortOpen ? 'block' : 'none' }">
                  <li data-sort="newest" :class="{ active: sortMode === 'newest' }" @click="selectSort('newest')">最新</li>
                  <li data-sort="hotest" :class="{ active: sortMode === 'hotest' }" @click="selectSort('hotest')">最热</li>
                </ul>
              </li>
            </ul>

            <div class="tag-content" :class="{ active: activeSub === 'video' }" data-index="video" v-show="activeSub === 'video'">
              <div id="ac-space-video-list">
                <a
                  v-for="row in videoRows"
                  :key="row.id"
                  :href="rowHref(row)"
                  target="_blank"
                  rel="noopener"
                  class="ac-space-video weblog-item"
                  :data-wbinfo="JSON.stringify({ atomid: row.id, mediaId: row.id })"
                  data-show="true"
                >
                  <figure class="video">
                    <img width="208" height="130" :src="row.cover" alt="" @error="onCoverError" />
                    <div class="mask"></div>
                    <div class="hints"></div>
                    <div class="icon-play"></div>
                    <figcaption>
                      <p class="title line" :title="row.title">{{ row.title }}</p>
                      <p class="play-info">{{ playInfoText(row) }}</p>
                      <p class="date">{{ videoDateText(row) }}</p>
                    </figcaption>
                  </figure>
                </a>
              </div>
              <div v-if="!videoRows.length" class="nothing"><div class="img"></div><span>TA还没有上传视频</span></div>
              <div class="pagination" data-index="video"></div>
            </div>

            <div class="tag-content" :class="{ active: activeSub === 'article' }" data-index="article" v-show="activeSub === 'article'">
              <div id="ac-space-article-list">
                <article
                  v-for="row in articleRows"
                  :key="row.id"
                  class="ac-space-article weblog-item"
                  :data-wbinfo="JSON.stringify({ atomid: row.id, mediaId: row.id })"
                >
                  <a class="title line" :href="rowHref(row)" target="_blank" rel="noopener" :title="row.title">{{ row.title }}</a>
                  <p class="info">{{ articleInfoText(row) }}</p>
                  <p class="desc">{{ row.description || row.title }}</p>
                </article>
              </div>
              <div v-if="!articleRows.length" class="nothing"><div class="img"></div><span>TA还没有发布文章</span></div>
              <div class="pagination" data-index="article"></div>
            </div>

            <div class="tag-content" :class="{ active: activeSub === 'album' }" data-index="album" v-show="activeSub === 'album'">
              <div v-if="albumRows.length" class="ac-space-album-grid">
                <article v-for="row in albumRows" :key="row.id" class="ac-space-article weblog-item">
                  <a class="title line" :href="row.url" target="_blank" rel="noopener" :title="row.title">{{ row.title }}</a>
                  <p class="info">合辑 · 仅线上信息</p>
                  <p class="desc">合辑需要前往线上页面查看完整内容</p>
                </article>
              </div>
              <div v-else class="nothing"><div class="img"></div><span>TA还没有创建合辑</span></div>
              <div class="pagination" data-index="album"></div>
            </div>
          </div>
        </div>

        <div class="tab-content" :class="{ active: activeTab === 'dynamic' }" tab-index="dynamic" v-show="activeTab === 'dynamic'">
          <div id="ac-space-dynamic">
            <div class="ac-space-dynamic-list">
              <article v-for="(m, index) in moments" :key="m.id" class="ac-dynamic-card" :data-index="index">
                <div class="ac-dynamic-user">
                  <a class="ac-dynamic-avatar" :href="m.localUrl" target="_blank" rel="noopener">
                    <img :src="avatarUrl" alt="" />
                  </a>
                  <div>
                    <a :href="m.localUrl" target="_blank" rel="noopener" style="color: #fd4c5c">{{ displayName }}</a>
                    <time>{{ unix2datestr(m.publishTime, 'date') }}</time>
                  </div>
                </div>
                <div class="ac-dynamic-content" data-detail-target="self">
                  <div class="ac-dynamic-text"><SafeHtml klass="dynamic-local-html" :html="m.html" :emoticons="true" /></div>
                </div>
                <div class="ac-dynamic-actions">
                  <a :href="m.localUrl" target="_blank" rel="noopener" style="margin-right: 16px; color: #666">查看详情</a>
                  <span style="margin-right: 16px; color: #999">评论 {{ m.commentCount }}</span>
                  <span style="margin-right: 16px; color: #999">投蕉 {{ m.bananaCount }}</span>
                  <span style="color: #999">点赞 {{ m.likeCount }}</span>
                </div>
                <div class="ac-dynamic-comment-host" hidden></div>
                <div class="ac-dynamic-popup-host"></div>
              </article>
            </div>
            <div v-if="momentsLoading" class="ac-dynamic-status">加载已保存动态中...</div>
            <div v-else-if="momentsLoaded && !moments.length" class="ac-dynamic-status">暂无该 UP 主已保存到本地的动态</div>
          </div>
        </div>

        <div class="tab-content" :class="{ active: activeTab === 'following' }" tab-index="following" v-show="activeTab === 'following'" style="position: relative; min-height: 360px">
          <div id="ac-space-following" style="position: relative; min-height: 340px">
            <div class="nothing"><div class="img"></div><span>未保存关注列表（共 {{ followingText }} 人）</span></div>
          </div>
        </div>

        <div class="tab-content" :class="{ active: activeTab === 'followed' }" tab-index="followed" v-show="activeTab === 'followed'" style="position: relative; min-height: 360px">
          <div id="ac-space-followed" style="position: relative; min-height: 340px">
            <div class="nothing"><div class="img"></div><span>未保存粉丝名单（共 {{ followedText }} 人）</span></div>
          </div>
        </div>
      </div>
    </div>
    <SiteFooter />
    <SiteToolbar variant="detail" :show-comments="false" />
  </template>
</template>
