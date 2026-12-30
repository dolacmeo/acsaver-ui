<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { CommentEntry, CommentsFile } from '../api/types';
import LegacyCommentItem from './LegacyCommentItem.vue';
import LegacyFloorItem from './LegacyFloorItem.vue';
import { sliceComments, sliceFloorChains } from '../legacy/data';

const props = withDefaults(
  defineProps<{
    comments: CommentsFile | null;
    referer?: string;
    modelValue?: number;
    fallbackTotal?: number;
  }>(),
  { referer: 'https://www.acfun.cn', modelValue: 1, fallbackTotal: 0 },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: number): void;
  (e: 'update:totalPages', value: number): void;
}>();

type CommentMode = 'SECONDARY' | 'FLOOR';

const emptyComments: CommentsFile = {
  schema: 1,
  type: 'video',
  id: '',
  total: 0,
  hot: [],
  root: [],
  sub: {},
};

const mode = ref<CommentMode>('SECONDARY');
const modeMenuOpen = ref(false);
const reloadKey = ref(0);
const jumpText = ref('');

const activeComments = computed(() => props.comments ?? emptyComments);
const slice = computed(() => sliceComments(activeComments.value, props.modelValue));
const floorSlice = computed(() => sliceFloorChains(activeComments.value, props.modelValue, 46));
const pages = computed(() => (mode.value === 'FLOOR' ? floorSlice.value.pages : slice.value.pages));
const currentPage = computed(() => Math.min(Math.max(1, props.modelValue), Math.max(1, pages.value)));

const totalText = computed(() => String(props.comments?.total ?? props.fallbackTotal ?? 0));
const hasAnyComment = computed(() => {
  const c = props.comments;
  if (!c) return false;
  if (mode.value === 'FLOOR') return floorSlice.value.pages > 1 || floorSlice.value.chains.length > 0;
  return c.hot.length > 0 || c.root.length > 0;
});

watch(
  pages,
  (value) => {
    emit('update:totalPages', value);
    if (props.modelValue > value) emit('update:modelValue', value);
  },
  { immediate: true },
);

type PagerNode =
  | { type: 'prev'; disabled: boolean }
  | { type: 'next'; disabled: boolean }
  | { type: 'num'; label: number; selected: boolean }
  | { type: 'ellipsis' }
  | { type: 'jump' };

const pagerNodes = computed<PagerNode[]>(() => {
  if (!hasAnyComment.value) return [];
  const total = pages.value;
  const cur = currentPage.value;
  const list: PagerNode[] = [{ type: 'prev', disabled: cur <= 1 }];
  const cMax = 4;
  const cLeft = cur - cMax;
  const cRight = cur + cMax;
  const pStart = cLeft < 1 ? 1 : cLeft;
  const pEnd = cRight > total ? total : cRight;
  for (let i = pStart; i <= pEnd; i++) {
    if (i === cur) {
      list.push({ type: 'num', label: i, selected: true });
    } else if (cur - i === cMax) {
      if (i !== 1) {
        list.push({ type: 'num', label: 1, selected: false });
        list.push({ type: 'ellipsis' });
      } else {
        list.push({ type: 'num', label: i, selected: false });
      }
    } else if (i - cur === cMax) {
      if (i !== total) {
        list.push({ type: 'ellipsis' });
        list.push({ type: 'num', label: total, selected: false });
      } else {
        list.push({ type: 'num', label: i, selected: false });
      }
    } else if (Math.abs(cur - i) < cMax) {
      list.push({ type: 'num', label: i, selected: false });
    }
  }
  list.push({ type: 'next', disabled: cur >= total });
  list.push({ type: 'jump' });
  return list;
});

function go(page: number): void {
  if (!Number.isInteger(page) || page < 1 || page > pages.value || page === currentPage.value) return;
  emit('update:modelValue', page);
}

function setMode(next: CommentMode): void {
  modeMenuOpen.value = false;
  if (mode.value === next) return;
  mode.value = next;
  if (props.modelValue !== 1) emit('update:modelValue', 1);
}

function refreshLocal(): void {
  reloadKey.value += 1;
  if (props.modelValue !== 1) emit('update:modelValue', 1);
}

function jump(): void {
  const target = Number.parseInt(jumpText.value, 10);
  jumpText.value = '';
  if (!Number.isFinite(target)) return;
  if (target < 1 || target > pages.value || target === currentPage.value) return;
  emit('update:modelValue', target);
}

const hot = computed<CommentEntry[]>(() => slice.value.hot);
const root = computed<CommentEntry[]>(() => slice.value.root);
const subMap = computed<Record<string, CommentEntry[]>>(() => props.comments?.sub ?? {});
</script>

<template>
  <div class="comment-area">
    <div class="clearfix comm">
      <div class="columen-left fl">
        <div id="area-comment" class="block"></div>
        <div class="ac-pc-comment" id="ac-pc-comment">
          <div class="ac-comment-title">
            <div class="area-comm-title-left">
              <span class="area-comm-str">评论</span>{{ ' ' }}<span class="area-comm-number">{{ totalText }}</span>
            </div>
            <div class="area-comm-title-right">
              <a class="area-update update" title="刷新" @click="refreshLocal">
                <img class="update" src="/assets/img/refresh-icon.png" alt="" />
              </a>
              <a
                class="area-switch switch area-switch-secondary"
                :class="{ hide: mode !== 'SECONDARY' }"
                title="默认模式"
                @click="modeMenuOpen = !modeMenuOpen"
              >
                <img class="switch" src="/assets/img/mode-icon.png" alt="" />
              </a>
              <a
                class="area-switch switch area-switch-floor"
                :class="{ hide: mode !== 'FLOOR' }"
                title="盖楼模式"
                @click="modeMenuOpen = !modeMenuOpen"
              >
                <img class="switch" src="/assets/img/mode-icon-2.png" alt="" />
              </a>
            </div>
            <div class="mode-container" :class="{ hide: !modeMenuOpen }" v-show="modeMenuOpen" @mouseleave="modeMenuOpen = false">
              <div
                class="mode-item mode-item-secondary"
                :class="{ active: mode === 'SECONDARY' }"
                data-usemode="SECONDARY"
                @click="setMode('SECONDARY')"
                >默认模式</div
              >
              <div
                class="mode-item mode-item-floor"
                :class="{ active: mode === 'FLOOR' }"
                data-usemode="FLOOR"
                @click="setMode('FLOOR')"
                >盖楼模式</div
              >
            </div>
          </div>
          <div class="ac-comment-warn"></div>
          <div class="ac-comment-top-editor">
            <div class="area-editor area-editor-login">
              <p>
                <a class="button btn-login" href="https://www.acfun.cn/login/" target="_blank" rel="noopener">登录</a>
                <span>后,才可以发表评论哟~</span>
              </p>
            </div>
          </div>
          <div class="ac-comment-top-pager">
            <div v-if="pagerNodes.length" id="page-main">
              <div class="pager__wrapper">
                <template v-for="(node, index) in pagerNodes" :key="index">
                  <a
                    v-if="node.type === 'prev'"
                    class="pager__btn pager__btn__prev"
                    :class="{ pager__btn__disabled: node.disabled }"
                    @click.prevent="!node.disabled && go(currentPage - 1)"
                    >上一页</a
                  >
                  <a
                    v-else-if="node.type === 'next'"
                    class="pager__btn pager__btn__next"
                    :class="{ pager__btn__disabled: node.disabled }"
                    @click.prevent="!node.disabled && go(currentPage + 1)"
                    >下一页</a
                  >
                  <a
                    v-else-if="node.type === 'num'"
                    class="pager__btn"
                    :class="{ pager__btn__selected: node.selected }"
                    @click.prevent="go(node.label)"
                    >{{ node.label }}</a
                  >
                  <span v-else-if="node.type === 'ellipsis'" class="pager__ellipsis">...</span>
                  <div v-else-if="node.type === 'jump'" class="pager__input">
                    跳至<input v-model="jumpText" type="text" @keydown.enter.prevent="jump" />页
                  </div>
                </template>
              </div>
            </div>
          </div>
          <div class="ac-comment-loading"></div>
          <div class="ac-comment-list" :key="reloadKey">
            <template v-if="mode === 'SECONDARY'">
              <div class="ac-comment-hot-list" id="comment-hot-list">
                <LegacyCommentItem
                  v-for="(item, index) in hot"
                  :key="`hot-${item.id}-${index}`"
                  :entry="item"
                  :referer="referer"
                  :sub-map="subMap"
                  :top="true"
                  :nohr="index === hot.length - 1"
                />
                <div v-if="hot.length">
                  <div class="hot-comment-divid">
                    <hr /><span>以上为热门评论</span><hr />
                  </div>
                </div>
              </div>
              <div class="ac-comment-root-list" id="comment-root-list">
                <LegacyCommentItem
                  v-for="(item, index) in root"
                  :key="`root-${item.id}-${index}`"
                  :entry="item"
                  :referer="referer"
                  :sub-map="subMap"
                  :top="true"
                />
              </div>
            </template>
            <div v-else class="fc-comment-list">
              <LegacyFloorItem
                v-for="(chain, index) in floorSlice.chains"
                :key="`floor-${chain.key}`"
                :chain="chain"
                :referer="referer"
                :last="index === floorSlice.chains.length - 1"
              />
            </div>
          </div>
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
