<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { fetchComments } from '../api/client';
import { mediaUrl } from '../api/paths';
import type { ArticleDetail, CommentsFile } from '../api/types';
import { useDetail } from '../composables/useDetail';
import OldComments from '../components/OldComments.vue';
import OldRecommend from '../components/OldRecommend.vue';
import OldErrorState from '../components/OldErrorState.vue';
import { pageBread, pageReferer } from '../state/page';
import { useDocumentTitle } from '../composables/useDocumentTitle';
import { formatCount, formatDate, formatDateTime, typeLabel } from '../utils/format';

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const { detail, error, loading } = useDetail('article', id);
const article = computed(() => detail.value as ArticleDetail | null);
useDocumentTitle(() => article.value?.title ?? '');
const comments = ref<CommentsFile | null>(null);
const contentRef = ref<HTMLElement | null>(null);
let viewer: any = null;
let seq = 0;

watch(detail, (value) => {
  if (!value) return;
  pageReferer.value = value.url;
  const meta = (((value as any).meta) ?? {}) as Record<string, any>;
  const ch = meta.channel;
  pageBread.value = ch && typeof ch === 'object'
    ? { parentName: ch.parentName, name: ch.name, parentId: ch.parentId, id: ch.id }
    : { parentName: '文章' };
}, { immediate: true });
watch(article, async (value) => {
  if (!value) return;
  const my = ++seq;
  if (value.comments) {
    fetchComments(value.comments, 'article', value.id).then((file) => { if (my === seq) comments.value = file; }).catch(() => undefined);
  }
  await nextTick();
  const ViewerCtor = (window as unknown as { Viewer?: any }).Viewer;
  if (ViewerCtor && contentRef.value && !viewer) {
    try { viewer = new ViewerCtor(contentRef.value); } catch { /* ignore */ }
  }
}, { immediate: true });
onBeforeUnmount(() => { if (viewer?.destroy) viewer.destroy(); });

const up = computed(() => article.value?.up ?? null);
const avatar = computed(() => {
  const d = article.value;
  if (!d?.up || d.up.uid == null) return '/acassets/img/defaultAvatar.jpg';
  return mediaUrl(d.members?.[String(d.up.uid)]?.avatar) ?? '/acassets/img/defaultAvatar.jpg';
});
const meta = computed(() => (article.value?.meta ?? {}) as Record<string, any>);
const tags = computed(() => article.value?.meta.tags ?? []);
const publishText = computed(() => formatDateTime(Number(meta.value.publish_time ?? 0)));
const commentTotal = computed(() => comments.value?.total ?? Number(meta.value.comment_count ?? 0));
</script>

<template>
  <OldErrorState v-if="error" :message="error.message" />
  <div v-else-if="loading" class="loading"><img src="/acassets/img/loading.gif" alt="" />Loading...</div>
  <div v-else-if="article" id="main" class="main">
    <section class="clearfix area contentBottom wp">
      <div class="clearfix wp area head"></div>
      <div class="content wp clearfix area">
        <div class="fl" style="width: 800px">
          <section class="art-title">
            <div class="art-title-head">
              <div class="caption"><a id="srcUrl" :href="article.url" target="_blank" rel="noopener">{{ article.title }}</a></div>
              <div class="art-title-census">
                <div class="article-parent">
                  <a :href="meta.channel?.parentId != null ? `https://www.acfun.cn/v/list${meta.channel.parentId}/index.htm` : 'https://www.acfun.cn'" target="_blank" rel="noopener" class="art-channel">{{ meta.channel?.parentName || typeLabel(article.type) }}</a>
                  <span>&nbsp;&gt;&nbsp;</span>
                  <a :href="meta.channel?.id != null ? `https://www.acfun.cn/v/list${meta.channel.id}/index.htm` : 'https://www.acfun.cn'" target="_blank" rel="noopener" class="sort-channel">{{ meta.channel?.name || typeLabel(article.type) }}</a>
                  <template v-if="meta.realm?.realmName">
                    <span>&nbsp;&gt;&nbsp;</span>
                    <a :href="`https://www.acfun.cn/v/as${meta.realm.realmId ?? ''}`" target="_blank" rel="noopener" class="sort-channel">{{ meta.realm.realmName }}</a>
                  </template>
                </div>
                <div class="census-left">
                  <div class="viewcount"><span>阅读量: </span><span class="quanity">{{ formatCount(Number(meta.view_count ?? 0)) }}</span></div>
                  <div class="comcount"><span>评论: </span><span class="quanity">{{ formatCount(commentTotal) }}</span></div>
                  <div class="cache"><span>缓存: </span><span class="quanity">{{ formatDate(article.saved_at) }}</span></div>
                </div>
                <div class="census-right">
                  <div class="likecount"><i class="icon"></i><span>{{ formatCount(Number(meta.like_count ?? 0)) }}</span></div>
                  <div class="collectcount"><i class="icon"></i><span>{{ formatCount(Number(meta.stow_count ?? 0)) }}</span></div>
                  <div class="bananacount"><i class="icon"></i><span>{{ formatCount(Number(meta.banana_count ?? 0)) }}</span></div>
                  <div class="sharecount"><i class="icon"></i><span>{{ formatCount(Number(meta.share_count ?? 0)) }}</span></div>
                </div>
              </div>
            </div>
          </section>
          <section class="art-subject"><div id="filter" class="clearfix"></div></section>
          <section id="article-content">
            <div id="article-up" class="article-up">
              <a :href="up?.uid != null ? `https://www.acfun.cn/u/${up.uid}` : 'https://www.acfun.cn'" target="_blank" rel="noopener">
                <img class="up-cover live-avatar" :src="avatar" :alt="up?.name || ''" @error="($event.target as HTMLImageElement).src = '/acassets/img/defaultAvatar.jpg'" />
              </a>
              <div class="up-abstract">
                <div class="up-name">
                  <a class="upname" :href="up?.uid != null ? `https://www.acfun.cn/u/${up.uid}` : 'https://www.acfun.cn'" target="_blank" rel="noopener">{{ up?.name || 'AcFun UP主' }}</a>
                  <div class="up-type">UP主</div>
                </div>
                <div class="up-time">{{ publishText }}</div>
              </div>
            </div>
            <div ref="contentRef" class="article-content" v-html="article.content.html"></div>
            <div id="article-operation" class="clearfix">
              <div class="likecount"><i class="icon"></i><span>{{ formatCount(Number(meta.like_count ?? 0)) }}</span></div>
              <div class="collectcount"><i class="icon"></i><span>{{ formatCount(Number(meta.stow_count ?? 0)) }}</span></div>
              <div class="bananacount"><i class="icon"></i><span>{{ formatCount(Number(meta.banana_count ?? 0)) }}</span></div>
              <div class="sharecount"><i class="icon"></i><span>{{ formatCount(Number(meta.share_count ?? 0)) }}</span></div>
            </div>
            <div id="bd_tag" class="tag clearfix">
              <span v-for="tag in tags" :key="tag" class="tag-single fl">
                <a :href="`https://www.acfun.cn/search?keyword=${encodeURIComponent(tag)}`" target="_blank" rel="noopener" class="fl">{{ tag }}</a>
              </span>
            </div>
          </section>
          <div class="pagelet_newcomment">
            <OldComments :comments="comments" :referer="article.url" />
          </div>
        </div>
        <div class="fr" style="width: 280px">
          <section id="up-info">
            <div class="up-detail">
              <a :href="up?.uid != null ? `https://www.acfun.cn/u/${up.uid}` : 'https://www.acfun.cn'" target="_blank" rel="noopener">
                <img class="upcover live-avatar" :src="avatar" :alt="up?.name || ''" @error="($event.target as HTMLImageElement).src = '/acassets/img/defaultAvatar.jpg'" />
              </a>
              <div class="upname">
                <a class="name float" :href="up?.uid != null ? `https://www.acfun.cn/u/${up.uid}` : 'https://www.acfun.cn'" target="_blank" rel="noopener">{{ up?.name || 'AcFun UP主' }}</a>
                <div class="desc">{{ up?.signature || '' }}</div>
              </div>
            </div>
            <ul class="up-census">
              <li class="vote"><div class="count">{{ up?.contribute_count != null ? formatCount(up.contribute_count) : '-' }}</div><div class="type">投稿</div></li>
              <li class="focus"><div class="count">{{ up?.following_count != null ? formatCount(up.following_count) : '-' }}</div><div class="type">关注</div></li>
              <li class="follow"><div class="count">{{ up?.fan_count != null ? formatCount(up.fan_count) : '-' }}</div><div class="type">粉丝</div></li>
            </ul>
            <div class="up-operate">
              <div class="focus">关注</div>
              <a class="mail" :href="up?.uid != null ? `https://message.acfun.cn/im?targetid=${up.uid}` : 'https://message.acfun.cn'" target="_blank" rel="noopener">私信</a>
            </div>
          </section>
          <OldRecommend variant="article" :current-id="String(article.id)" />
        </div>
      </div>
    </section>
  </div>
</template>
