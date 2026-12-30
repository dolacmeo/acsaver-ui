<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { fetchDetail, fetchIndex, fetchShard } from '../api/client';
import { legacyErrorMessage } from '../api/errors';
import { mediaUrl } from '../api/paths';
import type { ArticleDetail, ShardItem, VideoDetail } from '../api/types';
import SiteHeader from '../components/SiteHeader.vue';
import SiteFooter from '../components/SiteFooter.vue';
import SiteToolbar from '../components/SiteToolbar.vue';
import OldErrorState from '../components/OldErrorState.vue';
import { loadRaw, resolveDetailAvatar } from '../legacy/data';
import { setRefererMeta } from '../legacy/pageStyle';
import { formatCountAcfun, isObj, legacyHref, unix2datestr } from '../legacy/util';

interface HomeRow {
  type: 'video' | 'article';
  id: string;
  link: string;
  title: string;
  description: string;
  cover: string;
  createTime: string;
  view: string;
  comment: string;
  stow: string;
  danmaku: string;
  channelText: string;
  upName: string;
  upSign: string;
  avatar: string;
  userHref: string;
  following: string;
  fan: string;
}

const rows = ref<HomeRow[]>([]);
const errorMessage = ref('');
let seq = 0;

async function buildRow(item: ShardItem, allowAvatarProbe: boolean): Promise<HomeRow | null> {
  if (item.type !== 'video' && item.type !== 'article') return null;
  let detail: VideoDetail | ArticleDetail;
  try {
    detail = (await fetchDetail(item.type, item.id)) as VideoDetail | ArticleDetail;
  } catch {
    return null;
  }
  const raw = await loadRaw(detail);
  const meta = (detail.meta ?? {}) as Record<string, any>;
  const rawUser = isObj(raw?.user) ? raw.user : {};
  const up = (detail.up ?? {}) as Record<string, any>;
  const uid = String(rawUser.href ?? rawUser.id ?? up.uid ?? '');
  const channel = isObj(raw?.channel) ? raw.channel : isObj(meta.channel) ? meta.channel : {};
  const realm = isObj(raw?.realm) ? raw.realm : isObj(meta.realm) ? meta.realm : {};
  const type = item.type;
  const channelText = type === 'article'
    ? [realm.realmName, channel.name].filter(Boolean).join(' / ')
    : String(channel.name ?? '');
  const view = type === 'article'
    ? String(raw?.formatViewCount ?? raw?.viewCountShow ?? formatCountAcfun(meta.view_count ?? 0))
    : String(raw?.viewCountShow ?? raw?.formatViewCount ?? formatCountAcfun(meta.view_count ?? 0));
  const comment = String(raw?.formatCommentCount ?? raw?.commentCountShow ?? formatCountAcfun(meta.comment_count ?? item.summary?.comments ?? 0));
  const stow = String(raw?.formatStowCount ?? formatCountAcfun(meta.stow_count ?? 0));
  const danmaku = String(raw?.danmakuCountShow ?? formatCountAcfun(meta.danmaku_count ?? item.summary?.danmaku ?? 0));
  const memberAvatar = mediaUrl(detail.members?.[uid]?.avatar ?? null);
  const avatar = memberAvatar ?? (allowAvatarProbe ? await resolveDetailAvatar(detail, uid) : '/assets/img/defaultAvatar.jpg');
  return {
    type,
    id: String(item.id),
    link: legacyHref(type, String(item.id)),
    title: String(raw?.title ?? detail.title ?? ''),
    description: String(raw?.description ?? meta.description ?? ''),
    cover: mediaUrl(detail.cover ?? item.cover ?? null) ?? '/assets/img/default_cover.png',
    createTime: String(raw?.createTime ?? unix2datestr(meta.publish_time, 'date')),
    view,
    comment,
    stow,
    danmaku,
    channelText,
    upName: String(rawUser.name ?? up.name ?? ''),
    upSign: String(rawUser.signature || rawUser.verifiedText || rawUser.comeFrom || up.signature || ''),
    avatar,
    userHref: uid ? `https://www.acfun.cn/u/${uid}` : 'https://www.acfun.cn',
    following: String(rawUser.followingCount ?? (up.following_count != null ? formatCountAcfun(up.following_count) : '')),
    fan: String(rawUser.fanCount ?? (up.fan_count != null ? formatCountAcfun(up.fan_count) : '')),
  };
}

async function load(): Promise<void> {
  const my = ++seq;
  errorMessage.value = '';
  try {
    await fetchIndex();
    const [videoShard, articleShard] = await Promise.all([fetchShard('video'), fetchShard('article')]);
    const merged = [...videoShard.items, ...articleShard.items].sort((a, b) => b.saved_at - a.saved_at);
    for (let i = 0; i < merged.length; i += 6) {
      const batch = merged.slice(i, i + 6);
      const built = await Promise.all(
        batch.map((item, offset) => buildRow(item, i + offset < 60).catch(() => null)),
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
function onAvatarError(event: Event): void {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.dataset.fallbackApplied) return;
  img.dataset.fallbackApplied = '1';
  img.src = '/assets/img/defaultAvatar.jpg';
}

onMounted(() => {
  document.title = 'AcFun近期保存内容 - AcSaver';
  setRefererMeta('https://www.acfun.cn/');
  void load();
});
</script>

<template>
  <OldErrorState v-if="errorMessage" :message="errorMessage" />
  <template v-else>
    <div class="layout">
      <SiteHeader variant="main" referer="https://www.acfun.cn/" />
      <main style="margin: 60px 0 0">
        <div class="ac-rank-wrapper">
          <div class="header">
            <div class="header__content">
              <a class="header__logo"></a>
              <div class="header__rank-banner">
                <div class="text-wrapper">
                  <a href="/" class="text--ac">AcFun</a>
                  <span class="text--rank">Cache</span>
                </div>
                <h1>近期保存</h1>
              </div>
            </div>
          </div>
          <div class="rlist" id="ac-list">
            <div class="rlist__banner">
              <div class="rlist__title rlist__title--rank">
                <p class="rlist__text--cn">内容</p>
                <p class="rlist__text--en">Shows</p>
              </div>
              <div class="rlist__title rist__title--author">
                <p class="rlist__text--cn">Up主</p>
                <p class="rlist__text--en">Author</p>
              </div>
            </div>
            <div v-for="(row, index) in rows" :key="`${row.type}-${row.id}`" class="rlist__cards">
              <div class="video-card">
                <a class="video-card__img" :href="row.link">
                  <img class="preview" :src="row.cover" alt="" @error="onCoverError" />
                  <span class="play-hover ac-icon">
                    <i v-if="row.type === 'article'" class="iconfont">&#xe1a8;</i>
                    <i v-else class="iconfont">&#xe164;</i>
                  </span>
                </a>
                <div class="video-card__info">
                  <span class="number">{{ index + 1 }}</span>
                  <a class="title" :href="row.link">{{ row.title }}</a>
                  <div class="description">{{ row.description }}</div>
                  <div class="extra">
                    <span class="pts">
                      <span class="icon ac-icon">
                        <i v-if="row.type === 'article'" class="iconfont">&#xe1a8;</i>
                        <i v-else class="iconfont">&#xe164;</i>
                      </span>{{ row.view }}
                    </span>
                    <span class="shallow-gray">
                      <span class="icon ac-icon"><i class="iconfont">&#xe627;</i></span>{{ row.comment }}
                    </span>
                    <span>
                      <span class="icon shallow-gray ac-icon"><i class="iconfont">&#xe2f5;</i></span>发布于{{ row.createTime
                      }}<template v-if="row.channelText"> / {{ row.channelText }}<span v-if="row.type === 'video'">频道</span></template>
                    </span>
                  </div>
                </div>
              </div>
              <div class="up-card">
                <a class="up-card__avatar" target="_Blank" rel="noopener" :href="row.userHref">
                  <img class="avatar" :src="row.avatar" alt="" @error="onAvatarError" />
                </a>
                <div class="up-card__info">
                  <a class="name" target="_Blank" rel="noopener" :href="row.userHref">{{ row.upName }}</a>
                  <p class="sign">{{ row.upSign }}</p>
                  <div class="extra">
                    <span class="pts">
                      <span class="icon ac-icon"><i class="iconfont">&#xe15b;</i></span>{{ row.following }}
                    </span>
                    <span class="pts">
                      <span class="icon ac-icon"><i class="iconfont">&#xe155;</i></span>{{ row.fan }}
                    </span>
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
