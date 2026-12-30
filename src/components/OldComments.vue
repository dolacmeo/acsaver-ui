<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { CommentEntry, CommentsFile } from '../api/types';
import OldCommentBlock from './OldCommentBlock.vue';

const props = defineProps<{
  comments: CommentsFile | null;
  referer?: string;
}>();

const hot = computed(() => props.comments?.hot ?? []);
const root = computed(() => props.comments?.root ?? []);
const subMap = computed(() => props.comments?.sub ?? {});
const page = ref(1);
const jump = ref('');

// 旧 acsaver 按楼层每 100 楼一页，区块倒序（最新楼层在第一页）；热评只出现在第一页。
const groups = computed<CommentEntry[][]>(() => {
  const sorted = [...root.value].sort((a, b) => (b.floor ?? 0) - (a.floor ?? 0));
  const map = new Map<number, CommentEntry[]>();
  sorted.forEach((entry, index) => {
    const key = entry.floor != null ? Math.floor(entry.floor / 100) : Math.floor((sorted.length - 1 - index) / 100);
    const list = map.get(key) ?? [];
    list.push(entry);
    map.set(key, list);
  });
  return [...map.entries()].sort((a, b) => b[0] - a[0]).map(([, items]) => items);
});
const pageCount = computed(() => Math.max(1, groups.value.length));
const shownRoot = computed(() => groups.value[page.value - 1] ?? []);
const shownHot = computed(() => (page.value === 1 ? hot.value : []));
const pageList = computed<Array<number | 'left' | 'right'>>(() => {
  const totalPages = pageCount.value;
  const current = page.value;
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const result: Array<number | 'left' | 'right'> = [1];
  if (current > 4) result.push('left');
  for (let i = Math.max(2, current - 2); i <= Math.min(totalPages - 1, current + 2); i++) result.push(i);
  if (current < totalPages - 3) result.push('right');
  result.push(totalPages);
  return result;
});
watch(() => props.comments, () => { page.value = 1; jump.value = ''; });
watch(pageCount, (value) => { if (page.value > value) page.value = value; });
function go(target: number) {
  if (target < 1 || target > pageCount.value || target === page.value) return;
  page.value = target;
}
function jumpTo() {
  const target = Number(jump.value);
  jump.value = '';
  if (Number.isInteger(target)) go(target);
}
</script>

<template>
  <div class="comment-area">
    <div class="clearfix comm">
      <div class="columen-left fl">
        <div id="area-comment" class="block"></div>
        <div class="ac-pc-comment" id="ac-pc-comment">
          <div class="ac-comment-title">
            <div class="area-comm-title-left">
              <span class="area-comm-str">评论</span>
              <span class="area-comm-number"></span>
            </div>
            <div class="area-comm-title-right">
              <a class="area-update update" title="刷新">
                <img class="update" src="/acassets/img/refresh-icon.png" alt="" />
              </a>
            </div>
          </div>
          <div class="ac-comment-warn"></div>
          <div class="ac-comment-top-editor"></div>
          <div class="ac-comment-top-pager">
            <div v-if="pageCount > 1" id="page-main">
              <div class="pager__wrapper">
                <a class="pager__btn pager__btn__prev" :class="{ pager__btn__disabled: page === 1 }" @click.prevent="go(page - 1)">上一页</a>
                <template v-for="item in pageList" :key="String(item)">
                  <span v-if="item === 'left' || item === 'right'" class="pager__ellipsis">...</span>
                  <a v-else class="pager__btn" :class="{ pager__btn__selected: item === page }" @click.prevent="go(item)">{{ item }}</a>
                </template>
                <a class="pager__btn pager__btn__next" :class="{ pager__btn__disabled: page === pageCount }" @click.prevent="go(page + 1)">下一页</a>
                <div class="pager__input">跳至<input v-model="jump" type="text" @keydown.enter.prevent="jumpTo" />页</div>
              </div>
            </div>
          </div>
          <div class="ac-comment-loading"></div>
          <div class="ac-comment-list">
            <div class="ac-comment-hot-list" id="comment-hot-list">
              <OldCommentBlock v-for="item in shownHot" :key="item.id" :entry="item" :sub-map="subMap" :referer="referer" top />
              <div v-if="shownHot.length">
                <div class="hot-comment-divid"><hr /><span>以上为热门评论</span><hr /></div>
              </div>
            </div>
            <div class="ac-comment-root-list" id="comment-root-list">
              <OldCommentBlock v-for="item in shownRoot" :key="item.id" :entry="item" :sub-map="subMap" :referer="referer" top />
            </div>
          </div>
          <div v-if="!shownHot.length && !shownRoot.length" class="ac-comment-empty">还没有评论</div>
          <div class="ac-comment-bottom-pager"></div>
          <div class="ac-comment-bottom-editor"></div>
          <div class="ac-comment-toast"></div>
          <div class="ac-comment-usercard hide"></div>
          <div class="ac-comment-dialog"></div>
          <div class="ac-comment-message"></div>
        </div>
      </div>
    </div>
  </div>
</template>
