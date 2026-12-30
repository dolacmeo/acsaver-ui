import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import AnimeView from '../views/AnimeView.vue';
import FeedView from '../views/FeedView.vue';
import MediaDetailView from '../views/MediaDetailView.vue';
import ArticleView from '../views/ArticleView.vue';
import MomentView from '../views/MomentView.vue';
import LiveView from '../views/LiveView.vue';
import MemberView from '../views/MemberView.vue';
import NotFoundView from '../views/NotFoundView.vue';

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: HomeView, meta: { title: '近期保存' } },
  { path: '/anime', name: 'anime', component: AnimeView, meta: { title: '番剧' } },
  { path: '/feed', name: 'feed', component: FeedView, meta: { title: '动态' } },
  { path: '/video/:id', name: 'video', component: MediaDetailView, props: { type: 'video' }, meta: { title: '视频' } },
  { path: '/bangumi/:id', name: 'bangumi', component: MediaDetailView, props: { type: 'bangumi' }, meta: { title: '番剧' } },
  { path: '/article/:id', name: 'article', component: ArticleView, meta: { title: '文章' } },
  { path: '/moment/:id', name: 'moment', component: MomentView, meta: { title: '动态' } },
  { path: '/live/:id', name: 'live', component: LiveView, meta: { title: '直播' } },
  { path: '/member/:id', name: 'member', component: MemberView, meta: { title: 'UP 主' } },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundView, meta: { title: '页面不存在' } },
];

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.path === from.path) return false;
    return { top: 0 };
  },
});
