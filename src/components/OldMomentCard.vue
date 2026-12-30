<script setup lang="ts">
import { computed } from 'vue';
import type { ArticleDetail } from '../api/types';
import { mediaUrl } from '../api/paths';
import { formatDate } from '../utils/format';

const props = defineProps<{ detail: ArticleDetail; referer?: string }>();
const d = computed(() => props.detail as Record<string, any>);
const avatar = computed(() => mediaUrl(d.value.up?.uid != null ? d.value.members?.[String(d.value.up.uid)]?.avatar : null) ?? '/acassets/img/defaultAvatar.jpg');
const images = computed(() => (props.detail.images ?? []).map((rel) => mediaUrl(rel)).filter((x): x is string => Boolean(x)));
const up = computed(() => props.detail.up ?? { uid: null, name: 'AcFun UP主' });
const time = computed(() => formatDate(Number(d.value.meta?.publish_time ?? props.detail.saved_at)));
const imageClass = computed(() => `member-feed-moment-image member-feed-moment-image-${images.value.length}`);
</script>

<template>
  <div class="ac-member-feed">
    <div class="member-feed-user">
      <div class="feed-up">
        <div class="feed-up-avatar">
          <RouterLink :to="`/moment/${encodeURIComponent(detail.id)}`">
            <img :src="avatar" :alt="up.name || ''" @error="($event.target as HTMLImageElement).src = '/acassets/img/defaultAvatar.jpg'" />
          </RouterLink>
        </div>
        <div class="feed-up-info">
          <div class="up-name no-color">
            <RouterLink class="text-overflow" :to="`/moment/${encodeURIComponent(detail.id)}`">{{ up.name || 'AcFun UP主' }}</RouterLink>
          </div>
          <div class="verify"></div>
          <span class="feed-time">{{ time }}</span>
        </div>
      </div>
    </div>
    <div class="feed-content">
      <div class="member-feed-moment">
        <RouterLink id="srcUrl" :to="`/moment/${encodeURIComponent(detail.id)}`"></RouterLink>
        <div class="member-feed-text" v-html="detail.content.html"></div>
        <div v-if="images.length" :class="imageClass">
          <img v-for="(src, index) in images" :key="index" :src="src" alt="" />
          <div></div>
        </div>
      </div>
    </div>
    <div class="member-feed-interactive">
      <div class="feed-interactive">
        <div class="feed-interactive-comment active">
          <span class="ac-icon"><i class="iconfont">&#xe627;</i></span>
          <span>{{ d.meta?.comment_count ?? 0 }}</span>
        </div>
        <div class="feed-interactive-banana">
          <span class="icon_path ac-icon"><i class="iconfont">&#xe62a;</i></span>
          <span class="icon_fill ac-icon"><i class="iconfont">&#xe154;</i></span>
          <span>{{ d.meta?.banana_count ?? 0 }}</span>
        </div>
        <div class="feed-interactive-like">
          <span class="icon_path ac-icon"><i class="iconfont">&#xe629;</i></span>
          <span class="icon_fill ac-icon"><i class="iconfont">&#xe660;</i></span>
          <span>{{ d.meta?.like_count ?? 0 }}</span>
        </div>
        <div class="feed-interactive-repost">
          <span class="ac-icon"><i class="iconfont">&#xe628;</i></span>
          <span>{{ d.meta?.share_count ?? 0 }}</span>
        </div>
      </div>
    </div>
    <div class="feed-separate"></div>
    <div class="feed-more">
      <RouterLink :to="`/moment/${encodeURIComponent(detail.id)}`"><span class="ac-icon"><i class="iconfont">&#xe167;</i></span></RouterLink>
    </div>
  </div>
</template>
