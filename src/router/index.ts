import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import MediaDetailView from '../views/MediaDetailView.vue';
import ArticleView from '../views/ArticleView.vue';
import LiveView from '../views/LiveView.vue';
import MemberView from '../views/MemberView.vue';
import NotFoundView from '../views/NotFoundView.vue';

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: HomeView, meta: { title: '资料库' } },
  {
    path: '/video/:id',
    name: 'video',
    component: MediaDetailView,
    props: { type: 'video' },
    meta: { title: '视频' },
  },
  {
    path: '/bangumi/:id',
    name: 'bangumi',
    component: MediaDetailView,
    props: { type: 'bangumi' },
    meta: { title: '番剧' },
  },
  {
    path: '/article/:id',
    name: 'article',
    component: ArticleView,
    props: { type: 'article' },
    meta: { title: '文章' },
  },
  {
    path: '/moment/:id',
    name: 'moment',
    component: ArticleView,
    props: { type: 'moment' },
    meta: { title: '动态' },
  },
  { path: '/live/:id', name: 'live', component: LiveView, meta: { title: '直播' } },
  { path: '/member/:id', name: 'member', component: MemberView, meta: { title: 'UP 主' } },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundView, meta: { title: '页面不存在' } },
];

export const router = createRouter({
  // history 模式：依赖本地只读服务的 SPA fallback（仅 HTML 导航回退 index.html）。
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    // 仅 query 变化（首页筛选、分P切换）时不改变滚动位置。
    if (to.path === from.path) return false;
    return { top: 0 };
  },
});
