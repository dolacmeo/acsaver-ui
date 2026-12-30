<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { fetchDetail, fetchIndex, fetchShard } from '../api/client';
import { legacyErrorMessage } from '../api/errors';
import type { ArticleDetail } from '../api/types';
import SiteHeader from '../components/SiteHeader.vue';
import SiteFooter from '../components/SiteFooter.vue';
import SiteToolbar from '../components/SiteToolbar.vue';
import OldErrorState from '../components/OldErrorState.vue';
import LegacyFeedMomentCard from '../components/LegacyFeedMomentCard.vue';
import { buildMomentView, itemExistsInLibrary, loadUpContext, resolveDetailAvatar } from '../legacy/data';
import { setRefererMeta } from '../legacy/pageStyle';
import { isObj, legacyHref, type AnyObj } from '../legacy/util';

interface FeedRow {
  id: string;
  view: AnyObj;
  avatarUrl: string;
  repostLink: string | null;
}

const rows = ref<FeedRow[]>([]);
const errorMessage = ref('');
let seq = 0;

async function buildRow(item: { id: string; cover: string | null; up: any }): Promise<FeedRow | null> {
  try {
    const detail = (await fetchDetail('moment', item.id)) as ArticleDetail;
    const ctx = await loadUpContext(detail);
    const uid = String(ctx.user.href || detail.up?.uid || '');
    const memberAvatar = uid ? detail.members?.[uid]?.avatar : null;
    const localUserAvatar = ctx.raw && isObj(ctx.raw.user) && typeof ctx.raw.user.avatar === 'string'
      ? (ctx.raw.user.avatar as string)
      : null;
    const avatarUrl = await resolveDetailAvatar(detail, uid, localUserAvatar ?? memberAvatar ?? null);
    const view = buildMomentView(detail, ctx, avatarUrl);
    let repostLink: string | null = null;
    const repost = view.raw?.repostSource as AnyObj | null;
    if (repost && [2, 3].includes(Number(repost.resourceType))) {
      const rtype = Number(repost.resourceType) === 2 ? 'video' : 'article';
      const rid = String(repost.resourceId ?? '');
      if (rid && (await itemExistsInLibrary(rtype, rid))) repostLink = legacyHref(rtype, rid);
    }
    return { id: String(item.id), view, avatarUrl, repostLink };
  } catch {
    return null;
  }
}

async function load(): Promise<void> {
  const my = ++seq;
  errorMessage.value = '';
  try {
    await fetchIndex();
    const shard = await fetchShard('moment');
    const picked = [...shard.items].sort((a, b) => b.saved_at - a.saved_at).slice(0, 9);
    const built = await Promise.all(picked.map((item) => buildRow(item)));
    if (my !== seq) return;
    rows.value = built.filter((row): row is FeedRow => row !== null);
  } catch (cause) {
    if (my !== seq) return;
    errorMessage.value = legacyErrorMessage(cause);
  }
}

onMounted(() => {
  document.title = 'AcFun近期保存动态 - AcSaver';
  setRefererMeta('https://www.acfun.cn/member/feeds');
  void load();
});
</script>

<template>
  <OldErrorState v-if="errorMessage" :message="errorMessage" />
  <template v-else>
    <div class="layout">
      <SiteHeader variant="main" referer="https://www.acfun.cn/member/feeds" />
      <main style="margin: 60px 0 0">
        <div class="ac-member">
          <div class="ac-member-main">
            <div class="ac-member-feeds">
              <div class="ac-member-feeds-header ac-tabs">
                <ul class="ac-tabs-nav"></ul>
                <div class="ac-tabs-container">
                  <div class="ac-tabs-panel">
                    <div class="feeds-panel" is-active="true">
                      <LegacyFeedMomentCard
                        v-for="row in rows"
                        :key="row.id"
                        :view="row.view"
                        :avatar-url="row.avatarUrl"
                        :repost-link="row.repostLink"
                      />
                      <div id="feed-loading" class="loading" style="display: none">
                        <img src="/assets/img/loading.gif" alt="" />Loading...
                      </div>
                      <div class="observer" style=""></div>
                      <div class="ac-back-top" style="display: none">
                        <span class="ac-icon"><i class="iconfont">&#xe163;</i></span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
    <SiteFooter />
    <SiteToolbar variant="main" />
  </template>
</template>
