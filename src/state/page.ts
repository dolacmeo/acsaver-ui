import { ref } from 'vue';

/** 当前详情页对应的 AcFun 原页面地址（供旧版 header 的“看线上”按钮使用）。 */
export const pageReferer = ref('https://www.acfun.cn');

/** 详情页旧版 header 的面包屑（来自 raw channel）。 */
export const pageBread = ref<{ parentName?: string; name?: string; parentId?: number | string; id?: number | string } | null>(null);
