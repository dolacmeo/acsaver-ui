<script setup lang="ts">
import { ref } from 'vue';
import type { LegacyDanmakuItem } from '../legacy/data';
import { playtime } from '../legacy/util';

const props = withDefaults(defineProps<{ items?: LegacyDanmakuItem[] | null }>(), { items: null });
const emit = defineEmits<{ (e: 'seek', seconds: number): void }>();

const unfold = ref(false);

function jump(position: number): void {
  emit('seek', Math.floor(Math.max(0, position) / 1000));
}
</script>

<template>
  <div id="danmaku" class="pagelet_danmaku" style="visibility: visible">
    <div class="danmaku-wrapper" :class="{ unfold }">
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
                    v-for="(item, index) in props.items || []"
                    :key="index"
                    class="danmaku-item"
                    :data-id="item.danmakuId"
                    :data-user="item.userId"
                    :data-time="(item.position / 1000).toString()"
                    :data-message="item.body"
                    @click="jump(item.position)"
                  >
                    <div class="danmaku-time">{{ playtime(item.position) }}</div>
                    <div class="danmaku-content">{{ item.body }}</div>
                    <div
                      class="searchListUser"
                      style="margin-right: 6px; font-size: 20px"
                      :title="'UID:' + item.userId"
                    >⌂</div>
                  </li>
                </ul>
              </div>
              <div class="message-box"></div>
              <div class="danmaku-page">
                <div class="last-page"></div>
                <div class="current-page">
                  <div class="cur-page">
                    <span id="page-info">{{ props.items ? `共${props.items.length}条` : '' }}</span>
                    <i></i>
                  </div>
                  <ul class="page-pool">
                    <li data-page="1">第1页</li>
                  </ul>
                </div>
                <div class="next-page"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="danmaku-fold" :class="{ unfold }" @click="unfold = !unfold">弹幕列表</div>
    </div>
  </div>
</template>
