<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { fetchDetail, fetchShard } from '../api/client';
import type { ArticleDetail, ShardItem } from '../api/types';
import OldMomentCard from '../components/OldMomentCard.vue';
import { useDocumentTitle } from '../composables/useDocumentTitle';

useDocumentTitle(() => 'AcFun近期保存动态');
const moments = ref<Array<{ item: ShardItem; detail: ArticleDetail | null }>>([]);
const loading = ref(true);
const error = ref<string | null>(null);

onMounted(async () => {
  try {
    const shard = await fetchShard('moment');
    const details = await Promise.all(shard.items.map((item) => fetchDetail('moment', item.id).catch(() => null)));
    moments.value = shard.items.map((item, i) => ({ item, detail: details[i] as ArticleDetail | null }));
  } catch (cause) { error.value = cause instanceof Error ? cause.message : String(cause); }
  finally { loading.value = false; }
});
</script>

<template>
  <div class="ac-member">
    <div class="ac-member-main">
      <div class="ac-member-feeds">
        <div class="ac-member-feeds-header ac-tabs">
          <ul class="ac-tabs-nav"></ul>
          <div class="ac-tabs-container">
            <div class="ac-tabs-panel">
              <div class="feeds-panel" is-active="true">
                <div v-if="loading" id="feed-loading" class="loading"><img src="/acassets/img/loading.gif" alt="" />Loading...</div>
                <div v-else-if="error" class="ac-rank-error">加载失败：{{ error }}</div>
                <template v-else>
                  <template v-for="row in moments" :key="row.item.id">
                    <OldMomentCard v-if="row.detail" :detail="row.detail" :referer="row.detail.url" />
                  </template>
                  <div v-if="!moments.length" class="ac-rank-empty">还没有保存任何动态</div>
                </template>
                <div class="observer"></div>
                <div class="ac-back-top" style="display: none"><span class="ac-icon"><i class="iconfont">&#xe163;</i></span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
