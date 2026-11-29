<script setup lang="ts">
import { computed } from 'vue'
import { CS } from './classes'
import { cx } from './utils'

export type BadgeColor =
  | 'grey'
  | 'green'
  | 'blue'
  | 'red'
  | 'severity-critical'
  | 'severity-high'
  | 'severity-medium'
  | 'severity-low'
  | 'severity-neutral'

const props = withDefaults(
  defineProps<{
    color?: BadgeColor
  }>(),
  { color: 'grey' }
)

const classes = computed(() => cx(CS.badge.badge, CS.badge[`badge-color-${props.color}`], 'cs-badge'))
</script>

<template>
  <span :class="classes" :data-badge-color="props.color"><slot /></span>
</template>

<style>
/* 统一为柔和半透明底 + 1px 同色细边框 + 6px 中大圆角，
   浅色模式全系深色字、深色模式全系亮色字，消除黑白字混杂与刺眼色块。 */
span.cs-badge:not(#\9) {
  --awsui-style-border-radius: 6px;
  --awsui-style-border-width: 1px;
  --awsui-style-padding-block: 1px;
  --awsui-style-padding-inline: 8px;
  font-weight: 600;
  line-height: 18px;
}

/* ---- Light mode ---- */
span.cs-badge[data-badge-color='grey']:not(#\9),
span.cs-badge[data-badge-color='severity-neutral']:not(#\9) {
  --awsui-style-background-color: rgba(66, 70, 80, 0.08);
  --awsui-style-border-color: rgba(66, 70, 80, 0.22);
  --awsui-style-color: #424650;
}

span.cs-badge[data-badge-color='blue']:not(#\9) {
  --awsui-style-background-color: rgba(0, 108, 224, 0.1);
  --awsui-style-border-color: rgba(0, 108, 224, 0.28);
  --awsui-style-color: #0052b0;
}

span.cs-badge[data-badge-color='green']:not(#\9) {
  --awsui-style-background-color: rgba(0, 128, 47, 0.1);
  --awsui-style-border-color: rgba(0, 128, 47, 0.28);
  --awsui-style-color: #006626;
}

span.cs-badge[data-badge-color='red']:not(#\9) {
  --awsui-style-background-color: rgba(219, 0, 0, 0.09);
  --awsui-style-border-color: rgba(219, 0, 0, 0.26);
  --awsui-style-color: #b80000;
}

span.cs-badge[data-badge-color='severity-critical']:not(#\9) {
  --awsui-style-background-color: rgba(135, 3, 3, 0.11);
  --awsui-style-border-color: rgba(135, 3, 3, 0.3);
  --awsui-style-color: #870303;
}

span.cs-badge[data-badge-color='severity-high']:not(#\9) {
  --awsui-style-background-color: rgba(206, 51, 17, 0.1);
  --awsui-style-border-color: rgba(206, 51, 17, 0.28);
  --awsui-style-color: #a8280b;
}

span.cs-badge[data-badge-color='severity-medium']:not(#\9) {
  --awsui-style-background-color: rgba(217, 119, 6, 0.12);
  --awsui-style-border-color: rgba(217, 119, 6, 0.32);
  --awsui-style-color: #9a4d00;
}

span.cs-badge[data-badge-color='severity-low']:not(#\9) {
  --awsui-style-background-color: rgba(180, 130, 0, 0.12);
  --awsui-style-border-color: rgba(180, 130, 0, 0.32);
  --awsui-style-color: #7c5800;
}

/* ---- Dark mode ---- */
.awsui-dark-mode span.cs-badge[data-badge-color='grey']:not(#\9),
.awsui-dark-mode span.cs-badge[data-badge-color='severity-neutral']:not(#\9) {
  --awsui-style-background-color: rgba(164, 172, 186, 0.14);
  --awsui-style-border-color: rgba(164, 172, 186, 0.3);
  --awsui-style-color: #c9d1de;
}

.awsui-dark-mode span.cs-badge[data-badge-color='blue']:not(#\9) {
  --awsui-style-background-color: rgba(66, 180, 255, 0.14);
  --awsui-style-border-color: rgba(66, 180, 255, 0.34);
  --awsui-style-color: #74c7ff;
}

.awsui-dark-mode span.cs-badge[data-badge-color='green']:not(#\9) {
  --awsui-style-background-color: rgba(46, 204, 113, 0.14);
  --awsui-style-border-color: rgba(46, 204, 113, 0.34);
  --awsui-style-color: #6ee79f;
}

.awsui-dark-mode span.cs-badge[data-badge-color='red']:not(#\9) {
  --awsui-style-background-color: rgba(255, 92, 92, 0.15);
  --awsui-style-border-color: rgba(255, 92, 92, 0.36);
  --awsui-style-color: #ff8a8a;
}

.awsui-dark-mode span.cs-badge[data-badge-color='severity-critical']:not(#\9) {
  --awsui-style-background-color: rgba(248, 81, 73, 0.18);
  --awsui-style-border-color: rgba(248, 81, 73, 0.42);
  --awsui-style-color: #ff9492;
}

.awsui-dark-mode span.cs-badge[data-badge-color='severity-high']:not(#\9) {
  --awsui-style-background-color: rgba(249, 115, 22, 0.16);
  --awsui-style-border-color: rgba(249, 115, 22, 0.38);
  --awsui-style-color: #ffa366;
}

.awsui-dark-mode span.cs-badge[data-badge-color='severity-medium']:not(#\9) {
  --awsui-style-background-color: rgba(245, 158, 11, 0.15);
  --awsui-style-border-color: rgba(245, 158, 11, 0.36);
  --awsui-style-color: #fbbf49;
}

.awsui-dark-mode span.cs-badge[data-badge-color='severity-low']:not(#\9) {
  --awsui-style-background-color: rgba(234, 179, 8, 0.14);
  --awsui-style-border-color: rgba(234, 179, 8, 0.34);
  --awsui-style-color: #f5d35e;
}
</style>
