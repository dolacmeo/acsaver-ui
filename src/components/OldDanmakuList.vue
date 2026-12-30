<script setup lang="ts">
import { ref } from 'vue';
import type { DanmakuItem } from '../api/types';
import { formatClock } from '../utils/format';

const props = defineProps<{ items: DanmakuItem[] }>();
const emit = defineEmits<{ (e: 'seek', timeMs: number): void }>();
const open = ref(false);
</script>

<template>
  <div class="danmaku-wrapper" :class="{ unfold: open }">
    <div class="danmaku-container">
      <div class="danmaku-list-container">
        <div class="danmaku-list">
          <div class="list-title">
            <div class="time-grid">时间<i></i></div>
            <div class="content-grid">弹幕内容<i></i></div>
          </div>
          <div class="list-body">
            <div class="scroll-content">
              <ul class="danmaku-items" id="danmaku-items">
                <li
                  v-for="(item, index) in props.items"
                  :key="index"
                  class="danmaku-item"
                  :data-time="(item.time_ms / 1000).toString()"
                  :data-message="item.text"
                  @click="emit('seek', item.time_ms)"
                >
                  <div class="danmaku-time">{{ formatClock(item.time_ms) }}</div>
                  <div class="danmaku-content">{{ item.text }}</div>
                  <div class="searchListUser" style="margin-right: 6px; font-size: 20px" title="UID:">⌂</div>
                </li>
              </ul>
            </div>
            <div class="message-box"></div>
            <div class="danmaku-page">
              <div class="last-page"></div>
              <div class="current-page">
                <div class="cur-page">
                  <span id="page-info">共{{ props.items.length }}条</span><i></i>
                </div>
                <ul class="page-pool"><li data-page="1">第1页</li></ul>
              </div>
              <div class="next-page"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="danmaku-fold" :class="{ unfold: open }" @click="open = !open">弹幕列表</div>
  </div>
</template>
