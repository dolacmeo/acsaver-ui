<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { mediaUrl } from '../api/paths';
import type { ContributionItem, MemberDetail } from '../api/types';
import { useDetail } from '../composables/useDetail';
import OldErrorState from '../components/OldErrorState.vue';
import { pageBread, pageReferer } from '../state/page';
import { useDocumentTitle } from '../composables/useDocumentTitle';
import { formatCount, formatDate } from '../utils/format';

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const { detail, error, loading } = useDetail('member', id);
const member = computed(() => detail.value as MemberDetail | null);
useDocumentTitle(() => member.value?.title ?? member.value?.member.name ?? '');
watch(detail, (value) => { if (value) { pageReferer.value = value.url; pageBread.value = { parentName: 'UP主' }; } }, { immediate: true });
const profile = computed(() => member.value?.member.profile ?? { video_count: 0, article_count: 0 });
const avatar = computed(() => mediaUrl(member.value?.member.avatar) ?? '/acassets/img/defaultAvatar.jpg');
interface Row { kind: 'video' | 'article' | 'album'; item: ContributionItem; index: number }
const rows = computed<Row[]>(() => {
  const c = member.value?.contributions;
  if (!c) return [];
  return [
    ...c.video.map((item, index) => ({ kind: 'video' as const, item, index })),
    ...c.article.map((item, index) => ({ kind: 'article' as const, item, index })),
    ...c.album.map((item, index) => ({ kind: 'album' as const, item, index })),
  ];
});
function coverOf(row: Row): string { return mediaUrl(row.item.cover) ?? '/acassets/img/default_cover.png'; }
function linkOf(row: Row): string {
  if (row.kind === 'album') return row.item.url;
  return `/${row.kind}/${encodeURIComponent(row.item.id)}`;
}
</script>

<template>
  <OldErrorState v-if="error" :message="error.message" />
  <div v-else-if="loading" class="loading"><img src="/acassets/img/loading.gif" alt="" />Loading...</div>
  <div v-else-if="member" class="ac-rank-wrapper">
    <div class="header">
      <div class="header__content">
        <a class="header__logo"></a>
        <div class="header__rank-banner">
          <div class="text-wrapper">
            <a href="/" class="text--ac">AcFun</a>
            <span class="text--rank">Cache</span>
          </div>
          <h1>{{ member.title || member.member.name }}</h1>
        </div>
      </div>
    </div>
    <div class="rlist" id="ac-list">
      <div class="rlist__banner">
        <div class="rlist__title rlist__title--rank"><p class="rlist__text--cn">内容</p><p class="rlist__text--en">Shows</p></div>
        <div class="rlist__title rist__title--author"><p class="rlist__text--cn">Up主</p><p class="rlist__text--en">Author</p></div>
      </div>
      <div class="rlist__cards">
        <div class="video-card">
          <div class="video-card__info">
            <span class="number">1</span>
            <a class="title" :href="member.url" target="_blank" rel="noopener">{{ member.member.name }}</a>
            <div class="description">{{ member.member.signature }}</div>
            <div class="extra">
              <span class="pts"><span class="icon shallow-gray ac-icon"><i class="iconfont">&#xe2f5;</i></span>{{ formatDate(member.saved_at) }}</span>
              <span class="pts"><span class="icon ac-icon"><i class="iconfont">&#xe15c;</i></span>UP主</span>
            </div>
          </div>
        </div>
        <div class="up-card">
          <a class="up-card__avatar" :href="member.url" target="_blank" rel="noopener">
            <img class="avatar" :src="avatar" :alt="member.member.name" @error="($event.target as HTMLImageElement).src = '/acassets/img/defaultAvatar.jpg'" />
          </a>
          <div class="up-card__info">
            <a class="name" :href="member.url" target="_blank" rel="noopener">{{ member.member.name }}</a>
            <p class="sign">{{ member.member.signature || 'AcFun UP主' }}</p>
            <div class="extra">
              <span class="pts"><span class="icon ac-icon"><i class="iconfont">&#xe15b;</i></span>{{ formatCount(Number(profile.following_count ?? 0)) }}</span>
              <span class="pts"><span class="icon ac-icon"><i class="iconfont">&#xe155;</i></span>{{ formatCount(Number(profile.followed_count ?? 0)) }}</span>
            </div>
          </div>
        </div>
      </div>
      <div v-for="row in rows" :key="row.kind + row.item.id" class="rlist__cards">
        <div class="video-card">
          <a class="video-card__img" :href="linkOf(row)" :target="row.kind === 'album' ? '_blank' : undefined" rel="noopener">
            <img class="preview" :src="coverOf(row)" :alt="row.item.title" @error="($event.target as HTMLImageElement).src = '/acassets/img/default_cover.png'" />
            <span class="play-hover ac-icon"><i class="iconfont" v-html="row.kind === 'article' ? '&#xe1a8;' : '&#xe164;'"></i></span>
          </a>
          <div class="video-card__info">
            <span class="number">{{ row.index + 1 }}</span>
            <a class="title" :href="linkOf(row)" :target="row.kind === 'album' ? '_blank' : undefined" rel="noopener">{{ row.item.title }}</a>
            <div class="description">{{ row.kind === 'video' ? '视频' : row.kind === 'article' ? '文章' : '合辑' }}</div>
          </div>
        </div>
        <div class="up-card">
          <a class="up-card__avatar" :href="member.url" target="_blank" rel="noopener"><img class="avatar" :src="avatar" :alt="member.member.name" /></a>
          <div class="up-card__info">
            <a class="name" :href="member.url" target="_blank" rel="noopener">{{ member.member.name }}</a>
            <p class="sign">{{ row.kind === 'video' ? '视频投稿' : row.kind === 'article' ? '文章投稿' : '合辑' }}</p>
            <div class="extra"><span class="pts"><span class="icon ac-icon"><i class="iconfont">&#xe15c;</i></span>{{ row.kind }}</span></div>
          </div>
        </div>
      </div>
      <div v-if="!rows.length" class="ac-rank-empty">没有已保存的投稿快照</div>
    </div>
  </div>
</template>
