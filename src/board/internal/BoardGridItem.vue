<script setup lang="ts">
import { computed } from 'vue'
import { CSB } from '../board-classes'
import type { GridLayoutItem } from '../interfaces'

defineOptions({ name: 'BoardGridItem' })

const props = withDefaults(
  defineProps<{
    item: GridLayoutItem
    autoHeight?: boolean
  }>(),
  { autoHeight: false }
)

const itemStyle = computed(() =>
  props.autoHeight
    ? undefined
    : {
        gridRowStart: props.item.y + 1,
        gridRowEnd: `span ${props.item.height}`,
        gridColumnStart: props.item.x + 1,
        gridColumnEnd: `span ${props.item.width}`,
      }
)
</script>

<template>
  <div :class="CSB['internal/grid'].grid__item" :style="itemStyle">
    <slot />
  </div>
</template>
