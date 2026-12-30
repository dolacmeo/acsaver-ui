<script setup lang="ts">
import { computed } from 'vue';
import type { CommentsFile } from '../api/types';
import OldCommentBlock from './OldCommentBlock.vue';

const props = defineProps<{
  comments: CommentsFile | null;
  referer?: string;
}>();

const hot = computed(() => props.comments?.hot ?? []);
const root = computed(() => props.comments?.root ?? []);
const subMap = computed(() => props.comments?.sub ?? {});
const total = computed(() => props.comments?.total ?? 0);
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
              <span class="area-comm-number">{{ total }}</span>
            </div>
            <div class="area-comm-title-right">
              <a class="area-update update" title="刷新">
                <img class="update" src="/acassets/img/refresh-icon.png" alt="" />
              </a>
            </div>
          </div>
          <div class="ac-comment-warn"></div>
          <div class="ac-comment-top-editor"></div>
          <div class="ac-comment-top-pager"></div>
          <div class="ac-comment-loading"></div>
          <div class="ac-comment-list">
            <div class="ac-comment-hot-list" id="comment-hot-list">
              <OldCommentBlock v-for="item in hot" :key="item.id" :entry="item" :sub-map="subMap" :referer="referer" top />
              <div v-if="hot.length">
                <div class="hot-comment-divid"><hr /><span>以上为热门评论</span><hr /></div>
              </div>
            </div>
            <div class="ac-comment-root-list" id="comment-root-list">
              <OldCommentBlock v-for="item in root" :key="item.id" :entry="item" :sub-map="subMap" :referer="referer" top />
            </div>
          </div>
          <div v-if="!hot.length && !root.length" class="ac-comment-empty">还没有评论</div>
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
