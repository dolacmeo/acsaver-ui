<script setup lang="ts">
import { onBeforeUnmount } from 'vue';

const props = withDefaults(
  defineProps<{
    variant?: 'main' | 'detail';
    showComments?: boolean;
    prevEnabled?: boolean;
    nextEnabled?: boolean;
  }>(),
  { variant: 'detail', showComments: true, prevEnabled: false, nextEnabled: false },
);

const emit = defineEmits<{
  (e: 'prev'): void;
  (e: 'next'): void;
}>();

let timer: number | undefined;

function scrollTop(): void {
  if (timer !== undefined) window.clearInterval(timer);
  timer = window.setInterval(() => {
    if (document.documentElement.scrollTop !== 0) {
      document.documentElement.scrollTop -= 100;
    } else {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
    }
  }, 2);
}

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer);
});
</script>

<template>
  <div id="pagelet_toolbar" style="visibility: visible">
    <!-- 主页面：原版 part/main_toolbar.html -->
    <div v-if="variant === 'main'" id="toolbar" class="toolbar showAll">
      <a href="#app">
        <div id="to-top" title="返回顶部" class="icon icon-arrow-slim-up tool-item tool-to-top toBottom"></div>
      </a>
    </div>

    <!-- 详情页：原版 acsaver.js SAVER.html.pagelet_toolbar -->
    <div v-else id="toolbar" class="toolbar showAll">
      <div id="to-lab" title="实验室" class="icon icon-to-lab tool-item tool-to-lab" style="display: none">
        <span class="lab">实验室</span>
      </div>
      <a v-if="showComments" href="#area-comment">
        <div id="to-comm" title="前往评论" class="icon icon-to-comm tool-item tool-to-comm">
          <span class="pts"></span>
        </div>
      </a>
      <a>
        <div id="to-top" title="返回顶部" class="icon icon-arrow-slim-up tool-item tool-to-top toBottom" @click="scrollTop"></div>
      </a>
      <div
        v-if="showComments"
        id="comment-lastPage"
        title="上一页评论"
        class="icon icon-to-comm tool-item tool-to-comm"
        :style="{ display: prevEnabled ? '' : 'none' }"
        @click="prevEnabled && emit('prev')"
      >
        <span class="pts">上一页</span>
      </div>
      <div
        v-if="showComments"
        id="comment-nextPage"
        title="下一页评论"
        class="icon icon-to-comm tool-item tool-to-comm"
        :style="{ display: nextEnabled ? '' : 'none' }"
        @click="nextEnabled && emit('next')"
      >
        <span class="pts">下一页</span>
      </div>
    </div>
  </div>
</template>
