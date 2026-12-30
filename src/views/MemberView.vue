<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import type { ContributionItem, MemberDetail } from '../api/types';
import { useDetail } from '../composables/useDetail';
import { useDocumentTitle } from '../composables/useDocumentTitle';
import { formatCount, formatDateTime } from '../utils/format';
import ContributionCard from '../components/ContributionCard.vue';
import EmptyState from '../components/EmptyState.vue';
import ErrorState from '../components/ErrorState.vue';
import LoadingState from '../components/LoadingState.vue';
import TypeBadge from '../components/TypeBadge.vue';
import UserAvatar from '../components/UserAvatar.vue';

type ContributionKind = 'video' | 'article' | 'album';

interface ContributionSection {
  key: ContributionKind;
  title: string;
  items: ContributionItem[];
  emptyText: string;
}

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));

const { detail, error, loading, reload } = useDetail('member', id);
const memberDetail = computed<MemberDetail | null>(() => {
  const value = detail.value;
  return value && value.type === 'member' ? (value as MemberDetail) : null;
});

useDocumentTitle(() =>
  error.value
    ? error.value.kind === 'schema_mismatch' ? '数据契约不兼容' : '内容不存在'
    : memberDetail.value?.member.name || 'UP 主',
);

const profileStats = computed(() => {
  const profile = memberDetail.value?.member.profile;
  if (!profile) return [];
  return [
    { label: '视频', value: profile.video_count },
    { label: '文章', value: profile.article_count },
    { label: '相册', value: profile.album_count ?? 0 },
    { label: '关注', value: profile.following_count ?? 0 },
    { label: '粉丝', value: profile.followed_count ?? 0 },
  ];
});

const contributionSections = computed<ContributionSection[]>(() => {
  const contributions = memberDetail.value?.contributions;
  if (!contributions) return [];
  return [
    { key: 'video', title: '视频投稿', items: contributions.video, emptyText: '暂无视频投稿快照' },
    { key: 'article', title: '文章投稿', items: contributions.article, emptyText: '暂无文章投稿快照' },
    { key: 'album', title: '相册', items: contributions.album, emptyText: '暂无相册快照' },
  ];
});
</script>

<template>
  <div class="member-view page">
    <div class="container">
      <LoadingState v-if="loading" variant="detail" />

      <ErrorState v-else-if="error" :error="error" context="UP 主" @retry="reload" />

      <template v-else-if="memberDetail">
        <RouterLink to="/" class="back-link">
          <span aria-hidden="true">←</span> 返回资料库
        </RouterLink>

        <section class="profile-hero surface" aria-labelledby="member-name">
          <div class="profile-hero__glow" aria-hidden="true"></div>
          <div class="profile-hero__main">
            <div class="profile-avatar">
              <UserAvatar :src="memberDetail.member.avatar" :name="memberDetail.member.name" :size="108" />
            </div>
            <div class="profile-info">
              <div class="profile-badges">
                <TypeBadge type="member" />
                <span v-if="memberDetail.status === 'partial'" class="status-pill status-pill--partial">部分保存</span>
                <span v-else class="status-pill status-pill--ok">已保存</span>
                <span class="profile-saved">保存于 {{ formatDateTime(memberDetail.saved_at) }}</span>
              </div>
              <h1 id="member-name">{{ memberDetail.member.name || '未知 UP 主' }}</h1>
              <p class="profile-uid">UID {{ memberDetail.member.uid }} · 资料与头像来自本地保存数据</p>
              <p class="profile-signature">{{ memberDetail.member.signature || '这位 UP 主还没有填写签名。' }}</p>
            </div>
          </div>

          <dl class="profile-stats">
            <div v-for="stat in profileStats" :key="stat.label">
              <dt>{{ stat.label }}</dt>
              <dd>{{ formatCount(stat.value) }}</dd>
            </div>
          </dl>
        </section>

        <div v-if="memberDetail.status === 'partial'" class="partial-banner member-partial" role="status">
          <span aria-hidden="true">⚠</span>
          <p><strong>部分内容保存失败。</strong> 该成员资料的状态为 partial，部分资料或投稿快照可能不完整。</p>
        </div>

        <section class="contributions" aria-labelledby="contributions-title">
          <div class="contributions__head">
            <div>
              <h2 id="contributions-title">首屏投稿快照</h2>
              <p>
                只展示保存时抓取到的首屏投稿，前端不访问 AcFun API。
                {{ memberDetail.contributions.complete ? '该快照标记为完整（complete = true）。' : '该快照未翻页（complete = false），不代表全部投稿。' }}
              </p>
            </div>
            <span class="snapshot-chip" :class="{ 'snapshot-chip--complete': memberDetail.contributions.complete }">
              {{ memberDetail.contributions.complete ? '完整快照' : '首屏快照' }}
            </span>
          </div>

          <div v-for="section in contributionSections" :key="section.key" class="contribution-group">
            <div class="section-heading">
              <h3>{{ section.title }}</h3>
              <span class="section-heading__hint">{{ section.items.length }} 条</span>
            </div>

            <div v-if="section.items.length" class="contribution-grid">
              <ContributionCard
                v-for="item in section.items"
                :key="`${section.key}-${item.id}`"
                :item="item"
                :kind="section.key"
              />
            </div>

            <EmptyState
              v-else
              compact
              :title="section.emptyText"
              description="保存成员资料时没有抓到该分类的首屏投稿。"
            />
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.profile-hero {
  position: relative;
  overflow: hidden;
  margin-top: 14px;
  padding: 30px 32px 0;
  border-radius: var(--radius-xl);
  background:
    radial-gradient(520px 260px at 92% -10%, rgba(124, 58, 237, 0.16), transparent 65%),
    radial-gradient(420px 240px at 4% 110%, rgba(255, 90, 0, 0.11), transparent 65%),
    var(--bg-elevated);
  box-shadow: var(--shadow-sm);
}

.profile-hero__glow {
  position: absolute;
  top: -80px;
  right: -60px;
  width: 280px;
  height: 280px;
  border-radius: 50%;
  background: linear-gradient(135deg, rgba(180, 155, 255, 0.3), rgba(255, 138, 61, 0.18));
  filter: blur(10px);
  pointer-events: none;
}

.profile-hero__main {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 24px;
}

.profile-avatar {
  flex: none;
  padding: 5px;
  border-radius: 50%;
  background: linear-gradient(135deg, #ffb27a, #b49bff);
  box-shadow: 0 14px 32px -16px rgba(109, 40, 217, 0.55);
}

.profile-avatar :deep(.avatar) {
  border: 4px solid #ffffff;
  box-sizing: content-box;
}

.profile-info {
  min-width: 0;
  padding-top: 3px;
}

.profile-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.4;
}

.status-pill--ok {
  background: #eaf8f0;
  color: var(--green);
}

.status-pill--partial {
  background: #fff4e5;
  color: var(--amber);
}

.profile-saved {
  color: var(--text-muted);
  font-size: 12.5px;
}

.profile-info h1 {
  margin-top: 11px;
  font-size: clamp(25px, 3.2vw, 34px);
  font-weight: 800;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}

.profile-uid {
  margin: 5px 0 0;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 12px;
}

.profile-signature {
  max-width: 640px;
  margin: 13px 0 0;
  padding-left: 12px;
  border-left: 3px solid rgba(124, 58, 237, 0.35);
  color: var(--text-soft);
  font-size: 14px;
  line-height: 1.75;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.profile-stats {
  position: relative;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  margin: 26px -32px 0;
  border-top: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.56);
}

.profile-stats > div {
  display: flex;
  flex-direction: column-reverse;
  gap: 2px;
  padding: 14px 18px 15px;
  border-right: 1px solid var(--border);
}

.profile-stats > div:last-child {
  border-right: 0;
}

.profile-stats dt {
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 600;
}

.profile-stats dd {
  margin: 0;
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 20px;
  font-weight: 800;
  line-height: 1.25;
}

.member-partial {
  margin-top: 18px;
}

.contributions {
  margin-top: 28px;
}

.contributions__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px 24px;
}

.contributions__head h2 {
  font-size: 21px;
  font-weight: 800;
}

.contributions__head p {
  max-width: 720px;
  margin: 6px 0 0;
  color: var(--text-muted);
  font-size: 13px;
  line-height: 1.7;
}

.snapshot-chip {
  flex: none;
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-elevated);
  color: var(--text-soft);
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
}

.snapshot-chip--complete {
  border-color: #bfe6d1;
  background: #edfaf3;
  color: var(--green);
}

.contribution-group {
  margin-top: 22px;
}

.contribution-group .section-heading {
  margin-bottom: 10px;
}

.contribution-group .section-heading h3 {
  font-size: 16px;
  font-weight: 750;
}

.contribution-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

@media (max-width: 960px) {
  .contribution-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .profile-hero {
    padding: 22px 18px 0;
  }

  .profile-hero__main {
    flex-direction: column;
    gap: 16px;
  }

  .profile-stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    margin: 22px -18px 0;
  }

  .profile-stats > div:nth-child(3) {
    border-right: 0;
  }

  .profile-stats > div:nth-child(n + 4) {
    border-top: 1px solid var(--border);
  }

  .contribution-grid {
    grid-template-columns: 1fr;
  }
}
</style>
