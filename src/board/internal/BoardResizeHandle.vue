<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from '../../Icon.vue'
import Tooltip from '../../Tooltip.vue'
import { CS } from '../../classes'
import { cx } from '../../utils'
import { CSB } from '../board-classes'
import type { HandleActiveState } from '../interfaces'

defineOptions({ name: 'BoardResizeHandle' })

const props = defineProps<{
  ariaLabelledBy?: string
  ariaDescribedBy?: string
  activeState: HandleActiveState
  tooltipText?: string
  disabledTooltip?: boolean
}>()

const emit = defineEmits<{
  (e: 'pointerdown', event: PointerEvent): void
  (e: 'keydown', event: KeyboardEvent): void
}>()

const btnRef = ref<HTMLDivElement | null>(null)
const dragHandleCss = CS['drag-handle']
const boardResizeCss = CSB['internal/resize-handle']
const boardResizeTestCss = CSB['internal/resize-handle/test-classes']

const handleClasses = computed(() =>
  cx(
    boardResizeCss.handle,
    dragHandleCss.handle,
    dragHandleCss['handle-resize-area'],
    dragHandleCss['handle-size-normal'],
    props.activeState === 'pointer' && cx(boardResizeCss.active, dragHandleCss.active),
    props.activeState === 'uap' && boardResizeTestCss?.['active-uap']
  )
)

defineExpose({ getElement: () => btnRef.value })
</script>

<template>
  <Tooltip
    :content="tooltipText || ''"
    position="top"
    :show-delay="250"
    :disabled="disabledTooltip || !tooltipText"
  >
    <div
      ref="btnRef"
      role="button"
      tabindex="0"
      data-board-resize-handle
      :class="handleClasses"
      :aria-labelledby="ariaLabelledBy"
      :aria-describedby="ariaDescribedBy"
      :aria-pressed="activeState !== null"
      @pointerdown="emit('pointerdown', $event)"
      @keydown="emit('keydown', $event)"
    >
      <div :class="dragHandleCss['prevent-pointer']">
        <Icon name="resize-area" size="normal" />
      </div>
    </div>
  </Tooltip>
</template>
