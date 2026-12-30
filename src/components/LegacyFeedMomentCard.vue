<script setup lang="ts">
import { computed } from 'vue';
import SafeHtml from './SafeHtml.vue';
import type { AnyObj } from '../legacy/util';

const props = withDefaults(
  defineProps<{
    view: AnyObj;
    avatarUrl?: string;
    repostLink?: string | null;
  }>(),
  { avatarUrl: '/assets/img/defaultAvatar.jpg', repostLink: null },
);

const raw = computed<AnyObj>(() => props.view.raw ?? {});
const user = computed<AnyObj>(() => raw.value.user ?? {});
const repost = computed<AnyObj | null>(() => (raw.value.repostSource ?? null) as AnyObj | null);
const images = computed<string[]>(() => props.view.images ?? []);
const localLink = computed(() => `/moment/${encodeURIComponent(String(props.view.id))}/${encodeURIComponent(String(props.view.id))}.html`);
const onlineUrl = computed(() => `https://www.acfun.cn/moment/am${encodeURIComponent(String(props.view.id))}`);
const verifyIcons: Record<number, { src: string; title: string }> = {
  1: { src: '/assets/img/icon_monkey_new.svg', title: 'AcFun管理员认证' },
  2: { src: '/assets/img/icon_v.svg', title: 'AcFun官方认证' },
  3: { src: '/assets/img/icon_avi.svg', title: 'AVI虚拟偶像标识' },
  4: { src: '/assets/img/icon_gjdm.svg', title: '高弹达人标识' },
  5: { src: '/assets/img/icon_up.svg', title: '阿普学院标志' },
};
const rtypeNames: Record<string, string> = { '1': '番剧', '2': '视频', '3': '文章', '4': '合辑', '5': '用户', '6': '评论', '10': '动态' };

function goMoment(): void {
  window.location.href = localLink.value;
}
function onAvatarError(event: Event): void {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.dataset.fallbackApplied) return;
  img.dataset.fallbackApplied = '1';
  img.src = '/assets/img/defaultAvatar.jpg';
}
</script>

<template>
  <div class="ac-member-feed">
    <div class="member-feed-user" @click="goMoment">
      <div class="feed-up">
        <div class="feed-up-avatar">
          <a :href="localLink">
            <img :src="avatarUrl" :alt="user.name || ''" @error="onAvatarError" />
          </a>
        </div>
        <div class="feed-up-info">
          <div class="up-name no-color">
            <a class="text-overflow" :href="localLink">{{ user.name }}</a>
          </div>
          <div class="verify">
            <template v-for="code in user.verifiedTypes" :key="code">
              <span
                v-if="verifyIcons[Number(code)]"
                class="ac-icon ac-icon-small"
                :class="{ 'ac-icon-academy': Number(code) === 5 }"
              >
                <img
                  class="icon-img"
                  :src="verifyIcons[Number(code)].src"
                  :title="verifyIcons[Number(code)].title"
                  :alt="verifyIcons[Number(code)].title"
                />
              </span>
            </template>
          </div>
          <span class="feed-time">{{ raw.createTime }}</span>
        </div>
      </div>
    </div>
    <div class="feed-content">
      <div class="member-feed-moment">
        <SafeHtml tag="div" klass="member-feed-text" :html="view.contentHtml || ''" :emoticons="true" />
        <div
          v-if="images.length"
          class="member-feed-moment-image"
          :class="`member-feed-moment-image-${images.length}`"
        >
          <img v-for="(src, index) in images" :key="index" :src="src" alt="" />
        </div>
        <div v-if="repost" class="member-feed-repost-content">
          <div class="repost-up">
            <a
              target="_blank"
              rel="noopener"
              :href="`https://www.acfun.cn/u/${repost.user?.userId ?? ''}`"
            >
              <span class="up-name">@{{ repost.user?.userName || '' }}</span>
              <span class="follow">关注</span>
            </a>
          </div>
          <div class="member-feed-resource">
            <div class="member-feed-text"></div>
            <template v-if="[2, 3].includes(Number(repost.resourceType))">
              <div class="member-feed-resource-content">
                <div class="content-left">
                  <a
                    class="member-feed-resource-link"
                    target="_blank"
                    rel="noopener"
                    :href="repostLink || repost.shareUrl || '#'"
                  >
                    <img class="cover" :src="repost.coverUrl" alt="" @error="onAvatarError" />
                    <span class="resource-tag">{{ rtypeNames[String(repost.resourceType)] || '' }}</span>
                    <div v-if="Number(repost.resourceType) === 2" class="video-time">{{ repost.playDuration || '' }}</div>
                  </a>
                </div>
                <div class="content-right">
                  <a
                    class="member-feed-resource-link"
                    target="_blank"
                    rel="noopener"
                    :href="repostLink || repost.shareUrl || '#'"
                  >
                    <h1 class="title text-overflow feed-link">{{ repost.caption || repost.articleTitle || '' }}</h1>
                    <div class="desc">{{ repost.articleBody || repost.detail?.description || '' }}</div>
                    <div class="info">
                      <span class="view">
                        <span class="ac-icon"><i class="iconfont" v-if="Number(repost.resourceType) === 2">&#xe62f;</i><i class="iconfont" v-else>&#xe1a8;</i></span>{{ repost.viewCount ?? '' }}
                      </span>
                      <span class="danmu">
                        <span class="ac-icon"><i class="iconfont" v-if="Number(repost.resourceType) === 2">&#xe630;</i><i class="iconfont" v-else>&#xe627;</i></span>{{ Number(repost.resourceType) === 2 ? (repost.detail?.danmakuCount ?? '') : (repost.commentCount ?? '') }}
                      </span>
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
        <div class="feed-interactive-comment">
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
        <div class="feed-interactive-repost">
          <span class="ac-icon"><i class="iconfont">&#xe628;</i></span>
          <span>{{ raw.shareCount }}</span>
        </div>
      </div>
      <div class="feed-separate"></div>
      <div class="feed-more">
        <a :href="onlineUrl">
          <span class="ac-icon"><i class="iconfont">&#xe167;</i></span>
        </a>
      </div>
    </div>
  </div>
</template>
