<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { fetchDetail, fetchIndex, fetchShard } from '../api/client';
import { legacyErrorMessage } from '../api/errors';
import { mediaUrl } from '../api/paths';
import type { VideoDetail } from '../api/types';
import SiteHeader from '../components/SiteHeader.vue';
import SiteFooter from '../components/SiteFooter.vue';
import SiteToolbar from '../components/SiteToolbar.vue';
import OldErrorState from '../components/OldErrorState.vue';
import { loadRaw } from '../legacy/data';
import { setRefererMeta } from '../legacy/pageStyle';
import { formatCountAcfun, isObj, legacyHref } from '../legacy/util';

interface AnimeRow {
  id: string;
  link: string;
  title: string;
  latest: string;
  stow: string;
  cover: string;
}

const rows = ref<AnimeRow[]>([]);
const errorMessage = ref('');
let seq = 0;

async function load(): Promise<void> {
  const my = ++seq;
  errorMessage.value = '';
  try {
    await fetchIndex();
    const shard = await fetchShard('bangumi');
    const sorted = [...shard.items].sort((a, b) => b.saved_at - a.saved_at);
    for (let i = 0; i < sorted.length; i += 6) {
      const batch = sorted.slice(i, i + 6);
      const built = await Promise.all(
        batch.map(async (item) => {
          try {
            const detail = (await fetchDetail('bangumi', item.id)) as VideoDetail;
            const raw = await loadRaw(detail);
            const rawData = isObj(raw?.data) ? raw.data : {};
            const meta = (detail.meta ?? {}) as Record<string, any>;
            return {
              id: String(item.id),
              link: legacyHref('bangumi', String(item.id)),
              title: String(rawData.bangumiTitle ?? detail.title ?? ''),
              latest: String(rawData.latestItem ?? meta.latest_item ?? ''),
              stow: String(rawData.stowCountShow ?? formatCountAcfun(meta.stow_count ?? 0)),
              cover: mediaUrl(detail.cover ?? item.cover ?? null) ?? '/assets/img/default_cover.png',
            } satisfies AnimeRow;
          } catch {
            return null;
          }
        }),
      );
      if (my !== seq) return;
      for (const row of built) if (row) rows.value.push(row);
    }
  } catch (cause) {
    if (my !== seq) return;
    errorMessage.value = legacyErrorMessage(cause);
  }
}

function onCoverError(event: Event): void {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.dataset.fallbackApplied) return;
  img.dataset.fallbackApplied = '1';
  img.src = '/assets/img/default_cover.png';
}

onMounted(() => {
  document.title = 'AcFun近期保存番剧 - AcSaver';
  setRefererMeta('https://www.acfun.cn/bangumilist');
  void load();
});
</script>

<template>
  <OldErrorState v-if="errorMessage" :message="errorMessage" />
  <template v-else>
    <div class="layout">
      <SiteHeader variant="main" referer="https://www.acfun.cn/bangumilist" />
      <main>
        <div class="ac-bangumi-list">
          <div id="bangumiList">
            <div class="ac-mod-list">
              <ul class="ac-mod-ul">
                <li v-for="row in rows" :key="row.id" class="ac-mod-li" :data-aid="row.id">
                  <a class="ac-mod-link" :href="row.link">
                    <div class="ac-mod-cover-wrap">
                      <img class="ac-mod-cover" :src="row.cover" alt="" @error="onCoverError" />
                      <div class="ac-mod-cover-stats ac-mod-cover-icon-zhuifan">{{ row.stow }}</div>
                    </div>
                    <div class="ac-mod-title" :title="row.title">
                      <span>{{ row.title }}</span><br />
                      <em>{{ row.latest }}</em>
                    </div>
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
    <SiteFooter />
    <SiteToolbar variant="main" />
  </template>
</template>
