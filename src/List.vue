<script setup lang="ts">
import { computed } from 'vue'
import Spinner from './Spinner.vue'
import type { RowDensity } from './list-density'
import { cx } from './utils'

const props = withDefaults(
  defineProps<{
    items: any[]
    trackBy?: string | ((item: any, index: number) => string | number)
    /** 行高与纵向留白密度：compact (40px) / default (48px) / comfortable (64px) */
    rowDensity?: RowDensity
    stripedRows?: boolean
    loading?: boolean
    loadingText?: string
    emptyText?: string
    ariaLabel?: string
    rowClass?: (item: any, index: number) => string | Record<string, boolean> | undefined
  }>(),
  {
    trackBy: undefined,
    rowDensity: 'default',
    stripedRows: false,
    loading: false,
    loadingText: '正在加载...',
    emptyText: '暂无数据',
    ariaLabel: undefined,
    rowClass: undefined,
  }
)

const rootClasses = computed(() =>
  cx('cs-list', `cs-density-${props.rowDensity}`, props.stripedRows && 'is-striped')
)

function itemKey(item: any, index: number): string | number {
  if (typeof props.trackBy === 'function') return props.trackBy(item, index)
  if (typeof props.trackBy === 'string') return item?.[props.trackBy] ?? index
  return index
}
</script>

<template>
  <div :class="rootClasses">
    <ul v-if="items.length" class="cs-list-items" role="list" :aria-label="ariaLabel">
      <li
        v-for="(item, index) in items"
        :key="itemKey(item, index)"
        :class="['cs-list-item', props.rowClass?.(item, index)]"
      >
        <slot name="item" :item="item" :row="item" :index="index" />
      </li>
    </ul>
    <div v-else class="cs-list-state">
      <template v-if="loading">
        <Spinner size="normal" />
        <span>{{ loadingText }}</span>
      </template>
      <slot v-else name="empty">{{ emptyText }}</slot>
    </div>
  </div>
</template>
