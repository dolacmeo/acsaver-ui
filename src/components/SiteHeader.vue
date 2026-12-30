<script setup lang="ts">
import { computed, ref } from 'vue';
import { NAV_DATA } from '../data/navData';
import { onlineResourcesEnabled, toggleOnlineResources } from '../legacy/onlineResources';

interface Breadcrumb {
  parentName?: string;
  name?: string;
  parentId?: string | number;
  id?: string | number;
  parentHref?: string;
}

const props = withDefaults(
  defineProps<{
    variant?: 'main' | 'detail';
    referer?: string;
    breadcrumb?: Breadcrumb | null;
    bangumiBreadcrumb?: boolean;
    logoHref?: string;
  }>(),
  {
    variant: 'detail',
    referer: 'https://www.acfun.cn',
    breadcrumb: null,
    bangumiBreadcrumb: false,
    logoHref: '/index.html',
  },
);

const keyword = ref('');
const navItems = NAV_DATA as unknown as Array<{
  navName: string;
  link: string;
  children: Array<{ navName: string; link: string }>;
}>;

function absoluteAcfun(link: string): string {
  return /^https?:\/\//i.test(link) ? link : `https://www.acfun.cn${link}`;
}

function channelHref(id: string | number | undefined): string {
  return id !== undefined && id !== null && String(id) !== ''
    ? `https://www.acfun.cn/v/list${id}/index.htm`
    : 'https://www.acfun.cn';
}

function search(): void {
  const q = keyword.value;
  window.open(`https://www.acfun.cn/search?keyword=${encodeURIComponent(q)}`, '_blank');
}

const isMain = computed(() => props.variant === 'main');
const resolvedReferer = computed(() => props.referer || 'https://www.acfun.cn');
</script>

<template>
  <header id="header" :style="isMain ? { width: '100%', margin: '0' } : undefined">
    <!-- 主页面：原版 part/main_header.html -->
    <div v-if="isMain" class="nav" style="width: 1190px">
      <div class="nav-links">
        <a href="https://www.acfun.cn/" class="logo">
          <img src="/assets/img/acfunlogo.svg" alt="" width="94" height="30" />
        </a>
      </div>
      <div class="nav-title" style="display: none"><a href=""></a></div>
      <div class="nav-bread"></div>
      <div class="nav-guide" style="display: none">
        <span class="nav-guide-main">导航<span class="ac-icon"><i class="iconfont">&#xe15c;</i></span></span>
        <ul class="nav-guide-2">
          <li v-for="item in navItems" :key="item.navName" class="nav-guide-2-item">
            <a :href="absoluteAcfun(item.link)" target="_blank">{{ item.navName }}</a>
            <ul class="nav-guide-3">
              <li v-for="sub in item.children" :key="`${item.navName}-${sub.navName}`" class="nav-guide-3-item">
                <a :href="absoluteAcfun(sub.link)" target="_blank">{{ sub.navName }}</a>
              </li>
            </ul>
          </li>
          <div class="nav-guide-3-place"></div>
        </ul>
      </div>
      <div class="nav-entrance-wrap">
        <a href="/index.html" class="nav-mall">
          <span class="ac-icon"><i class="iconfont">&#xe3c5;</i></span>
          <span class="entrance-title">视频文章</span>
        </a>
        <a href="/anime.html" class="nav-mall">
          <span class="ac-icon"><i class="iconfont">&#xe3cb;</i></span>
          <span class="entrance-title">番剧</span>
        </a>
        <a href="/feed.html" class="face-catcher">
          <span class="ac-icon"><i class="iconfont">&#xe3c4;</i></span>
          <span class="entrance-title">动态</span>
        </a>
      </div>
      <div class="nav-search">
        <span class="nav-search-input ac-input-wrapper ac-input-suffix">
          <input
            v-model="keyword"
            aria-label=""
            placeholder=""
            autocomplete="off"
            minlength=""
            maxlength=""
            type="text"
            class="ac-input"
            id="nav-search"
            @keyup.enter="search"
          />
          <div class="ac-input-suffix-item" id="nav-search-btn" @click="search">
            <span class="ac-icon"><i class="iconfont">&#xe15d;</i></span>
          </div>
        </span>
      </div>
      <div class="nav-user">
        <a href="https://github.com/dolaCmeo/acfunsdk" target="_blank" rel="noopener" class="nav-user-item">
          <span class="icon ac-icon"><i class="iconfont">&#xe353;</i></span>
          <p class="desc">AcSDK</p>
        </a>
        <a href="https://github.com/dolaCmeo/acsaver" target="_blank" rel="noopener" class="nav-user-item">
          <span class="icon ac-icon"><i class="iconfont">&#xe62e;</i></span>
          <p class="desc">AcSaver</p>
        </a>
        <button
          type="button"
          class="online-resource-btn"
          :class="{ active: onlineResourcesEnabled }"
          :aria-pressed="onlineResourcesEnabled"
          :title="
            onlineResourcesEnabled
              ? '已关联在线资源：本地缺失的用户头像将临时从 AcFun 在线加载（不写入本地库）；点击关闭'
              : '关联在线资源：开启后本地缺失的用户头像将临时从 AcFun 在线加载（不写入本地库）'
          "
          @click="toggleOnlineResources()"
        >
          <span class="ac-icon"><i class="iconfont">&#xe3c9;</i></span>
          <span>{{ onlineResourcesEnabled ? '已关联在线资源' : '关联在线资源' }}</span>
        </button>
        <a :href="resolvedReferer" target="_blank" rel="noopener" class="user-upload" id="online-link">
          <button type="button" class="ac-button ac-button-primary ac-button-normal">
            <span class="ac-icon" style="margin-right: 4px"><i class="iconfont">&#xe3c9;</i></span> 去线上
          </button>
        </a>
      </div>
    </div>

    <!-- 详情页：原版 acsaver.js SAVER.html.header -->
    <div v-else class="nav">
      <div class="nav-links">
        <a :href="logoHref" class="logo">
          <img src="/assets/img/acsaverlogo.svg" width="94" height="30" alt="AcSaver" />
        </a>
      </div>
      <div class="nav-title" style="display: none"><a href=""></a></div>
      <div class="nav-bread">
        <template v-if="breadcrumb && breadcrumb.parentName">
          <a :href="breadcrumb.parentHref || channelHref(breadcrumb.parentId)" target="_blank" class="channel-second">{{ breadcrumb.parentName }}</a>
        </template>
        <template v-if="breadcrumb && breadcrumb.name">
          <a :href="channelHref(breadcrumb.id)" target="_blank" class="channel-third">{{ breadcrumb.name }}</a>
        </template>
        <a v-if="bangumiBreadcrumb" href="https://www.acfun.cn/bangumilist" target="blank" class="channel-second">番剧</a>
      </div>
      <div class="nav-guide">
        <span class="nav-guide-main">导航<span class="ac-icon"><i class="iconfont">&#xe15c;</i></span></span>
        <ul class="nav-guide-2">
          <li v-for="item in navItems" :key="item.navName" class="nav-guide-2-item">
            <a :href="absoluteAcfun(item.link)" target="_blank">{{ item.navName }}</a>
            <ul class="nav-guide-3">
              <li v-for="sub in item.children" :key="`${item.navName}-${sub.navName}`" class="nav-guide-3-item">
                <a :href="absoluteAcfun(sub.link)" target="_blank">{{ sub.navName }}</a>
              </li>
            </ul>
          </li>
          <div class="nav-guide-3-place"></div>
        </ul>
      </div>
      <div class="nav-entrance-wrap" style="display: none">
        <a href="/index.html" class="nav-mall">
          <span class="ac-icon"><i class="iconfont">&#xe3c5;</i></span>
          <span class="entrance-title">近期保存内容</span>
        </a>
        <a href="/feed.html" class="face-catcher">
          <span class="ac-icon"><i class="iconfont">&#xe3c4;</i></span>
          <span class="entrance-title">近期保存动态</span>
        </a>
      </div>
      <div class="nav-search">
        <span class="nav-search-input ac-input-wrapper ac-input-suffix">
          <input
            v-model="keyword"
            aria-label=""
            placeholder=""
            autocomplete="off"
            minlength=""
            maxlength=""
            type="text"
            class="ac-input"
            id="nav-search"
            @keyup.enter="search"
          />
          <div class="ac-input-suffix-item" id="nav-search-btn" @click="search">
            <span class="ac-icon"><i class="iconfont">&#xe15d;</i></span>
          </div>
        </span>
      </div>
      <div class="nav-user">
        <a href="https://github.com/dolaCmeo/acfunsdk" target="_blank" rel="noopener" class="user-favourite nav-user-item">
          <span class="icon ac-icon"><i class="iconfont">&#xe353;</i></span>
          <p class="desc">AcSDK</p>
        </a>
        <a href="https://github.com/dolaCmeo/acsaver" target="_blank" rel="noopener" class="user-creative nav-user-item">
          <span class="icon ac-icon"><i class="iconfont">&#xe62e;</i></span>
          <p class="desc">AcSaver</p>
        </a>
        <button
          type="button"
          class="online-resource-btn"
          :class="{ active: onlineResourcesEnabled }"
          :aria-pressed="onlineResourcesEnabled"
          :title="
            onlineResourcesEnabled
              ? '已关联在线资源：本地缺失的用户头像将临时从 AcFun 在线加载（不写入本地库）；点击关闭'
              : '关联在线资源：开启后本地缺失的用户头像将临时从 AcFun 在线加载（不写入本地库）'
          "
          @click="toggleOnlineResources()"
        >
          <span class="ac-icon"><i class="iconfont">&#xe3c9;</i></span>
          <span>{{ onlineResourcesEnabled ? '已关联在线资源' : '关联在线资源' }}</span>
        </button>
        <a :href="resolvedReferer" target="_blank" rel="noopener" class="user-upload" id="online-link">
          <button type="button" class="ac-button ac-button-primary ac-button-normal">
            <span class="ac-icon" style="margin-right: 4px"><i class="iconfont">&#xe3c9;</i></span> 看线上
          </button>
        </a>
      </div>
    </div>
  </header>
</template>
