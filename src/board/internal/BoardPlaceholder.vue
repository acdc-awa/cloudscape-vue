<script setup lang="ts">
import { computed, ref } from 'vue'
import { cx } from '../../utils'
import { CSB } from '../board-classes'
import { useDroppable, type DropTargetContext } from '../dnd-controller/controller'
import type { BoardItemDefinitionBase, GridContext } from '../interfaces'
import { getDefaultColumnSpan, getDefaultRowSpan } from '../utils/layout'

defineOptions({ name: 'BoardPlaceholder' })

export type PlaceholderState = 'default' | 'active' | 'hover'

const props = defineProps<{
  id: string
  state: PlaceholderState
  gridContext: GridContext
  columns: number
}>()

const elRef = ref<HTMLElement | null>(null)

const dropTargetContext: DropTargetContext = {
  scale: (item: BoardItemDefinitionBase<unknown>, size?: { width: number; height: number }) => {
    const width = size?.width ?? getDefaultColumnSpan(item, props.columns)
    const height = size?.height ?? getDefaultRowSpan(item)
    return {
      width: props.gridContext.getWidth(width),
      height: props.gridContext.getHeight(height),
    }
  },
}

useDroppable({
  getItemId: () => props.id,
  context: dropTargetContext,
  elementRef: elRef,
})

const placeholderClasses = computed(() =>
  cx(
    CSB.board.placeholder,
    props.state === 'active' && CSB.board['placeholder--active'],
    props.state === 'hover' && CSB.board['placeholder--hover']
  )
)
</script>

<template>
  <div
    ref="elRef"
    :class="placeholderClasses"
    :data-board-placeholder-id="id"
    :data-placeholder-state="state"
    aria-hidden="true"
  />
</template>
