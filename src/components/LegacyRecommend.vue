<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { fetchDetail } from '../api/client';
import { mediaUrl } from '../api/paths';
import type { SaverType } from '../api/types';
import { loadRaw, loadShardCached } from '../legacy/data';
import { formatCountAcfun, isObj, legacyHref, type AnyObj } from '../legacy/util';

const props = defineProps<{
  variant: SaverType;
  currentId: string;
}>();

interface Row {
  id: string;
  title: string;
  link: string;
  cover: string;
  view: string;
  comments: string;
  upName: string;
  upHref: string;
  latest: string;
}

const rows = ref<Row[]>([]);
let seq = 0;

function buildRow(variant: SaverType, detail: AnyObj, raw: AnyObj | null): Row {
  const meta = isObj(detail.meta) ? detail.meta : {};
  const rawUser = isObj(raw?.user) ? raw.user : {};
  const up = isObj(detail.up) ? detail.up : {};
  const rawData = isObj(raw?.data) ? raw.data : {};
  const id = String(detail.id);
  const title = String(detail.title ?? '');
  const cover = mediaUrl(typeof detail.cover === 'string' ? detail.cover : null) ?? '/assets/img/default_cover.png';
  let view = '';
  let comments = '';
  let latest = '';
  if (variant === 'video') {
    view = String(raw?.viewCountShow || formatCountAcfun(meta.view_count));
    comments = String(raw?.commentCountShow || formatCountAcfun(meta.comment_count));
  } else if (variant === 'bangumi') {
    view = String(rawData.stowCountShow || formatCountAcfun(meta.stow_count));
    latest = String(rawData.latestItem ?? meta.latest_item ?? '');
  } else {
    view = String(raw?.formatViewCount || formatCountAcfun(meta.view_count));
    comments = String(raw?.commentCount ?? meta.comment_count ?? 0);
  }
  const uid = String(rawUser.href ?? rawUser.id ?? up.uid ?? '');
  return {
    id,
    title,
    link: legacyHref(variant, id),
    cover,
    view,
    comments,
    upName: String(rawUser.name ?? up.name ?? ''),
    upHref: variant === 'bangumi' ? `https://www.acfun.cn/bangumi/aa${id}` : uid ? `https://www.acfun.cn/u/${uid}` : 'https://www.acfun.cn',
    latest,
  };
}

async function load(): Promise<void> {
  const my = ++seq;
  if (!['video', 'bangumi', 'article'].includes(props.variant)) {
    rows.value = [];
    return;
  }
  try {
    const shard = await loadShardCached(props.variant);
    const picked = shard.items.filter((item) => String(item.id) !== String(props.currentId)).slice(0, 9);
    const loaded = await Promise.all(
      picked.map(async (item) => {
        try {
          const detail = await fetchDetail(item.type, item.id);
          const raw = await loadRaw(detail);
          return buildRow(props.variant, detail, raw);
        } catch {
          return null;
        }
      }),
    );
    if (my !== seq) return;
    rows.value = loaded.filter((row): row is Row => row !== null);
  } catch {
    if (my === seq) rows.value = [];
  }
}

onMounted(() => {
  void load();
});
watch(
  () => [props.variant, props.currentId],
  () => {
    void load();
  },
);

function onCoverError(event: Event): void {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.dataset.fallbackApplied) return;
  img.dataset.fallbackApplied = '1';
  img.src = '/assets/img/default_cover.png';
}
</script>

<template>
  <!-- 文章右栏推荐：原版 article.html + resentItem[3] -->
  <section
    v-if="variant === 'article'"
    class="up-contributions"
    id="pagelet_newrecommend"
    :style="{ display: rows.length ? 'block' : 'none' }"
  >
    <div class="ctb-head">
      <h1 class="ctb-title">最新保存</h1>
      <a href="/index.html" target="_blank" class="showall">全部</a>
    </div>
    <div id="recommends">
      <div v-for="row in rows" :key="row.id" class="contribution weblog-item">
        <p class="contb-title tit">
          <a :href="row.link">{{ row.title }}</a>
        </p>
        <div class="contb-count">
          <div class="view-count">
            <i class="view"></i>
            <span class="count num">{{ row.view }}</span>
          </div>
          <div class="comm-count">
            <i class="commv"></i>
            <span class="count num">{{ row.comments }}</span>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- 视频/番剧右栏推荐：原版 video.html/bangumi.html + resentItem[2]/resentItem[1] -->
  <div v-else id="pagelet_newrecommend" :style="{ display: rows.length ? 'block' : 'none' }">
    <div class="recmd">
      <h2 class="recommend-title">最新保存</h2>
      <div class="clearfix area recommendation" id="recommends">
        <figure
          v-for="row in rows"
          :key="row.id"
          class="fl block-box block-video no-animate auto-recommend block-show"
        >
          <a class="block-img has-danmu" :href="row.link">
            <div class="action-data">
              <span class="viewCount">{{ row.view }}</span>
              <span v-if="variant === 'video'" class="commentCount">{{ row.comments }}</span>
            </div>
            <img :src="row.cover" :alt="row.title" @error="onCoverError" />
          </a>
          <figcaption class="block-title">
            <h3>
              <a :title="row.title" :href="row.link">{{ row.title }}</a>
            </h3>
            <a
              v-if="variant === 'bangumi'"
              class="uper-name"
              target="_blank"
              rel="noopener"
              :href="row.upHref"
            >{{ row.latest || row.title }}</a>
            <a v-else class="uper-name" target="_blank" rel="noopener" :href="row.upHref">UP：{{ row.upName }}</a>
          </figcaption>
        </figure>
      </div>
    </div>
  </div>
</template>
