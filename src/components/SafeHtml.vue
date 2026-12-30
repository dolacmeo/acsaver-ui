<script setup lang="ts">
import { computed } from 'vue';
import { renderEmoticons } from '../legacy/emot';

const props = withDefaults(
  defineProps<{
    html: string;
    tag?: string;
    emoticons?: boolean;
    domId?: string;
    klass?: string;
  }>(),
  { tag: 'div', emoticons: true, domId: undefined, klass: undefined },
);

const rendered = computed(() => (props.emoticons ? renderEmoticons(props.html) : props.html));
</script>

<template>
  <component :is="tag" v-html="rendered" :id="domId" :class="klass"></component>
</template>
