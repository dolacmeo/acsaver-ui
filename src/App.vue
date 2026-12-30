<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink, RouterView, useRoute } from 'vue-router';
import { pageBread, pageReferer } from './state/page';

const route = useRoute();
const keyword = ref('');

const pageCss: Record<string, string> = {
  home: 'index', anime: 'anime', feed: 'feed', video: 'video', bangumi: 'bangumi',
  article: 'article', moment: 'moment', live: 'video', member: 'index', 'not-found': 'error',
};
let cssLink: HTMLLinkElement | null = null;
function applyPageCss() {
  const name = pageCss[String(route.name ?? 'home')] ?? 'index';
  const href = `/acassets/css/${name}.css`;
  if (cssLink && cssLink.getAttribute('href') === href) return;
  cssLink?.remove();
  cssLink = document.createElement('link');
  cssLink.rel = 'stylesheet';
  cssLink.href = href;
  cssLink.dataset.acsaverPage = '1';
  document.head.appendChild(cssLink);
}
watch(() => route.name, applyPageCss, { immediate: true });
onBeforeUnmount(() => cssLink?.remove());

const isMain = computed(() => ['home', 'anime', 'feed'].includes(String(route.name)));
const showToolbar = computed(() => !isMain.value);
const mainStyle = computed(() => (isMain.value ? { margin: '60px 0 0' } : undefined));
const logoLink = computed(() => route.name === 'moment' ? '/feed' : route.name === 'bangumi' ? '/anime' : '/');
const channelHref = (id: number | string | undefined, fallback = 'https://www.acfun.cn') =>
  id != null ? `https://www.acfun.cn/v/list${id}/index.htm` : fallback;

function search() {
  const q = keyword.value.trim();
  if (q) window.open(`https://www.acfun.cn/search?keyword=${encodeURIComponent(q)}`, '_blank');
}
function toTop() { window.scrollTo({ top: 0, behavior: 'smooth' }); }
function toComment() {
  const el = document.getElementById('area-comment') ?? document.getElementById('ac-pc-comment');
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
</script>

<template>
  <div id="app">
    <div class="layout" :class="{ 'sub-page': !isMain }">
      <header id="header" style="width: 100%; margin: 0">
        <div v-if="isMain" class="nav" style="width: 1190px">
          <div class="nav-links">
            <RouterLink to="/" class="logo"><img src="/acassets/img/acfunlogo.svg" alt="AcFun" width="94" height="30" /></RouterLink>
          </div>
          <div class="nav-title" style="display: none"><a href="/"></a></div>
          <div class="nav-bread"></div>
          <div class="nav-entrance-wrap">
            <RouterLink to="/" class="nav-mall"><span class="ac-icon"><i class="iconfont">&#xe3c5;</i></span><span class="entrance-title">视频文章</span></RouterLink>
            <RouterLink to="/anime" class="nav-mall"><span class="ac-icon"><i class="iconfont">&#xe3cb;</i></span><span class="entrance-title">番剧</span></RouterLink>
            <RouterLink to="/feed" class="face-catcher"><span class="ac-icon"><i class="iconfont">&#xe3c4;</i></span><span class="entrance-title">动态</span></RouterLink>
          </div>
          <div class="nav-search">
            <span class="nav-search-input ac-input-wrapper ac-input-suffix">
              <input v-model="keyword" class="ac-input" id="nav-search" type="text" autocomplete="off" @keyup.enter="search" />
              <div class="ac-input-suffix-item" id="nav-search-btn" @click="search"><span class="ac-icon"><i class="iconfont">&#xe15d;</i></span></div>
            </span>
          </div>
          <div class="nav-user">
            <a href="https://github.com/dolaCmeo/acfunsdk" target="_blank" rel="noopener" class="nav-user-item"><span class="icon ac-icon"><i class="iconfont">&#xe353;</i></span><p class="desc">AcSDK</p></a>
            <a href="https://github.com/dolaCmeo/acsaver" target="_blank" rel="noopener" class="nav-user-item"><span class="icon ac-icon"><i class="iconfont">&#xe62e;</i></span><p class="desc">AcSaver</p></a>
            <a :href="pageReferer" target="_blank" rel="noopener" class="user-upload" id="online-link"><button type="button" class="ac-button ac-button-primary ac-button-normal"><span class="ac-icon" style="margin-right: 4px"><i class="iconfont">&#xe3c9;</i></span> 去线上</button></a>
          </div>
        </div>
        <div v-else class="nav">
          <div class="nav-links">
            <RouterLink :to="logoLink" class="logo"><img src="/acassets/img/acsaverlogo.svg" alt="AcFun" width="94" height="30" /></RouterLink>
          </div>
          <div class="nav-title" style="display: none"><a href="/"></a></div>
          <div class="nav-bread">
            <template v-if="pageBread?.parentName"><a :href="channelHref(pageBread.parentId)" target="_blank" rel="noopener" class="channel-second">{{ pageBread.parentName }}</a></template>
            <template v-if="pageBread?.name"><a :href="channelHref(pageBread.id)" target="_blank" rel="noopener" class="channel-third">{{ pageBread.name }}</a></template>
          </div>
          <div class="nav-guide">
            <span class="nav-guide-main">导航<span class="ac-icon"><i class="iconfont">&#xe15c;</i></span></span>
            <ul class="nav-guide-2"></ul>
          </div>
          <div class="nav-entrance-wrap" style="display: none">
            <a href="/" class="nav-mall"><span class="ac-icon"><i class="iconfont">&#xe3c5;</i></span><span class="entrance-title">近期保存内容</span></a>
            <a href="/feed" class="face-catcher"><span class="ac-icon"><i class="iconfont">&#xe3c4;</i></span><span class="entrance-title">近期保存动态</span></a>
          </div>
          <div class="nav-search">
            <span class="nav-search-input ac-input-wrapper ac-input-suffix">
              <input v-model="keyword" class="ac-input" id="nav-search" type="text" autocomplete="off" @keyup.enter="search" />
              <div class="ac-input-suffix-item" id="nav-search-btn" @click="search"><span class="ac-icon"><i class="iconfont">&#xe15d;</i></span></div>
            </span>
          </div>
          <div class="nav-user">
            <a href="https://github.com/dolaCmeo/acfunsdk" target="_blank" rel="noopener" class="user-favourite nav-user-item"><span class="icon ac-icon"><i class="iconfont">&#xe353;</i></span><p class="desc">AcSDK</p></a>
            <a href="https://github.com/dolaCmeo/acsaver" target="_blank" rel="noopener" class="user-creative nav-user-item"><span class="icon ac-icon"><i class="iconfont">&#xe62e;</i></span><p class="desc">AcSaver</p></a>
            <a :href="pageReferer" target="_blank" rel="noopener" class="user-upload" id="online-link"><button type="button" class="ac-button ac-button-primary ac-button-normal"><span class="ac-icon" style="margin-right: 4px"><i class="iconfont">&#xe3c9;</i></span> 看线上</button></a>
          </div>
        </div>
      </header>
      <main :style="mainStyle"><RouterView /></main>
    </div>
  </div>
  <div id="pagelet_footer" style="visibility: visible">
    <div id="footer"><div class="wp footer-con"><div class="footer-bottom">
      <a href="https://www.acfun.cn" target="_blank" rel="noopener"><img src="/acassets/img/logo-gray.png" width="78" height="24" loading="lazy" alt="AcFun" /></a>
      <p>Copyright © 2007-{{ new Date().getFullYear() }} AcFun. 保留所有权利</p>
    </div></div></div>
  </div>
  <div v-if="showToolbar" id="pagelet_toolbar" style="visibility: visible">
    <div id="toolbar" class="toolbar showAll">
      <a href="javascript:void(0)" @click="toComment"><div id="to-comm" title="前往评论" class="icon icon-to-comm tool-item tool-to-comm"><span class="pts"></span></div></a>
      <a href="javascript:void(0)" @click="toTop"><div id="to-top" title="返回顶部" class="icon icon-arrow-slim-up tool-item tool-to-top toBottom"></div></a>
    </div>
  </div>
</template>
