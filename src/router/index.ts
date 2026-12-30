import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import AnimeView from '../views/AnimeView.vue';
import FeedView from '../views/FeedView.vue';
import VideoView from '../views/VideoView.vue';
import BangumiView from '../views/BangumiView.vue';
import ArticleView from '../views/ArticleView.vue';
import MomentView from '../views/MomentView.vue';
import LiveView from '../views/LiveView.vue';
import MemberView from '../views/MemberView.vue';
import NotFoundView from '../views/NotFoundView.vue';

// 保留原 acsaver 的 *.html 路径与本项目既有的 SPA 简洁路径两套入口。
const legacy = ':file(.+\\.html)';

const routes: RouteRecordRaw[] = [
  { path: '/', alias: ['/index.html'], name: 'home', component: HomeView, meta: { title: '内容', css: 'index' } },
  { path: '/anime', alias: ['/anime.html'], name: 'anime', component: AnimeView, meta: { title: '番剧', css: 'anime' } },
  { path: '/feed', alias: ['/feed.html'], name: 'feed', component: FeedView, meta: { title: '动态', css: 'feed' } },
  { path: '/video/:id', name: 'video', component: VideoView, meta: { title: '视频', css: 'video' } },
  { path: `/video/:id/${legacy}`, name: 'video-legacy', component: VideoView, meta: { title: '视频', css: 'video' } },
  { path: '/bangumi/:id', name: 'bangumi', component: BangumiView, meta: { title: '番剧', css: 'bangumi' } },
  { path: `/bangumi/:id/${legacy}`, name: 'bangumi-legacy', component: BangumiView, meta: { title: '番剧', css: 'bangumi' } },
  { path: '/article/:id', name: 'article', component: ArticleView, meta: { title: '文章', css: 'article' } },
  { path: `/article/:id/${legacy}`, name: 'article-legacy', component: ArticleView, meta: { title: '文章', css: 'article' } },
  { path: '/moment/:id', name: 'moment', component: MomentView, meta: { title: '动态', css: 'moment' } },
  { path: `/moment/:id/${legacy}`, name: 'moment-legacy', component: MomentView, meta: { title: '动态', css: 'moment' } },
  { path: '/live/:id', name: 'live', component: LiveView, meta: { title: '直播', css: 'video' } },
  { path: `/live/:id/${legacy}`, name: 'live-legacy', component: LiveView, meta: { title: '直播', css: 'video' } },
  { path: '/member/:id', name: 'member', component: MemberView, meta: { title: 'UP 主', css: 'space' } },
  { path: `/member/:id/${legacy}`, name: 'member-legacy', component: MemberView, meta: { title: 'UP 主', css: 'space' } },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundView, meta: { title: '页面不存在', css: 'error' } },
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
