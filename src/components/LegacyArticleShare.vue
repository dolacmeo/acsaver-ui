<script setup lang="ts">
import { computed } from 'vue';
import { copyText, sharePlatformLinks } from '../legacy/util';

const props = withDefaults(defineProps<{ url: string; top?: boolean }>(), { top: false });

const links = computed(() => sharePlatformLinks(props.url, 'AcFun 文章'));

function copy(): void {
  void copyText(props.url);
}
</script>

<template>
  <div class="sharehead">
    <div class="share-title">分享本文章给朋友吧</div>
    <div class="share-action-area bdsharebottom bdshare-button-style0-16">
      <div class="share-left-area">
        <div class="qrcode">
          <img src="/assets/img/404img.png" data-qr :alt="top ? '' : undefined" />
        </div>
        <p class="scan">扫一扫</p>
        <p>分享到微信/朋友圈</p>
      </div>
      <div class="share-right-area">
        <div class="share-type">
          <a class="bds_tieba" title="分享到百度贴吧" :href="links.tieba" target="_blank" rel="noopener"></a>
          <a class="weibo bds_tsina" title="分享到新浪微博" :href="links.weibo" target="_blank" rel="noopener"></a>
          <a class="qzone bds_qzone" title="分享到QQ空间" :href="links.qzone" target="_blank" rel="noopener"></a>
        </div>
        <div class="share-container">
          <div id="share-component">
            <div class="share-desc">分享文章到博客或论坛</div>
            <div class="area-share clearfix">
              <input
                :aria-label="top ? '' : undefined"
                id="videoUrl"
                class="ipt-url fl"
                type="text"
                readonly
                :value="url"
              />
              <span data-clipboard-target="#videoUrl" class="copy fl cp-url" @click="copy">复制文章地址</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
