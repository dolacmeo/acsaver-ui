<script setup lang="ts">
import { computed } from 'vue';
import type { FloorChain } from '../legacy/data';
import { useCommentAvatar } from '../legacy/avatar';
import { useAvatarFrame } from '../legacy/avatarFrames';
import LegacyFloorCard from './LegacyFloorCard.vue';

const props = defineProps<{ chain: FloorChain; referer: string; last?: boolean }>();

const userHref = computed(() => {
  const uid = props.chain.main.user.uid;
  return uid != null && uid !== '' ? `https://www.acfun.cn/u/${uid}` : 'https://www.acfun.cn';
});
const { src: avatarSrc, onError: onAvatarError, onLoad: onAvatarLoad } = useCommentAvatar(() => props.chain.main.user);
const { src: frameSrc, onError: onFrameError } = useAvatarFrame(() => ({
  id: props.chain.main.user.avatar_frame,
  url: props.chain.main.user.avatar_frame_url,
}));
</script>

<template>
  <div
    class="main-comment-item"
    :class="[`main-comment-item-${chain.main.id}`, { last: last }]"
    :data-cid="chain.main.id"
    :id="`comment-${chain.main.id}`"
  >
    <div :id="`quote-area-${chain.main.id}`">
      <div v-if="chain.parents.length">
        <div
          v-for="parent in chain.parents"
          :key="parent.id"
          class="quoted-comment-item first-level-floor"
          :data-cid="parent.id"
        >
          <div :id="`quote-area-${parent.id}`"></div>
          <LegacyFloorCard :entry="parent" :referer="referer" />
        </div>
      </div>
    </div>
    <div class="mci-avatar">
      <a target="_blank" rel="noopener" class="fc-avatar" :href="userHref">
        <img
          class="fc-avatar fc-hcenter"
          :src="avatarSrc"
          :data-name="chain.main.user.name"
          alt=""
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          @error="onAvatarError"
          @load="onAvatarLoad"
        />
        <img
          v-if="frameSrc"
          class="avatar-bg-2018062102 fc-avatar-frame"
          :src="frameSrc"
          alt=""
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          @error="onFrameError"
        />
      </a>
    </div>
    <div class="content">
      <LegacyFloorCard :entry="chain.main" :referer="referer" :show-floor="chain.parents.length === 0" />
    </div>
  </div>
</template>
