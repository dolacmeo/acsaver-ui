<script setup lang="ts">
/**
 * 唯一允许使用 v-html 的组件。
 * 入参必须来自数据契约的 html 字段（由 SDK 白名单消毒后输出），
 * 前端不拼接、不改造 HTML，也不渲染未消毒的 content 原文。
 */
defineProps<{ html: string }>();
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -->
  <div class="contract-html" v-html="html"></div>
</template>
