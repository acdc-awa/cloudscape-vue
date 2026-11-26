<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, useId, watch } from 'vue'
import Container from '../Container.vue'
import { cx } from '../utils'
import { CSB } from './board-classes'
import BoardDragHandle from './internal/BoardDragHandle.vue'
import BoardResizeHandle from './internal/BoardResizeHandle.vue'
import { BOARD_ITEM_CONTEXT_KEY, type BoardItemI18nStrings } from './interfaces'
import { DEFAULT_BOARD_ITEM_I18N_STRINGS } from './utils/announcements'

defineOptions({ name: 'BoardItem' })

const props = withDefaults(
  defineProps<{
    itemId?: string
    disableContentPaddings?: boolean
    i18nStrings?: Partial<BoardItemI18nStrings>
  }>(),
  {
    itemId: undefined,
    disableContentPaddings: false,
    i18nStrings: undefined,
  }
)

const ctx = inject(BOARD_ITEM_CONTEXT_KEY, null)
if (!ctx) {
  throw new Error('CsBoardItem must be rendered inside CsBoard or CsItemsPalette.')
}

const dragHandleRef = ref<InstanceType<typeof BoardDragHandle> | null>(null)
const dragHandleLabelId = useId()
const dragHandleDescId = useId()
const resizeHandleLabelId = useId()
const resizeHandleDescId = useId()

const styles = CSB['board-item']
const srOnlyClass = CSB['internal/screenreader-only'].root

const mergedI18n = computed<Required<BoardItemI18nStrings>>(() => ({
  ...DEFAULT_BOARD_ITEM_I18N_STRINGS,
  ...props.i18nStrings,
}))

const isHidden = computed(() => ctx.isHidden.value)
const isActive = computed(() => ctx.isActive.value)
const isDragActive = computed(() => ctx.isDragActive.value)
const resizeHandle = computed(() => ctx.resizeHandle.value)

watch(
  () => dragHandleRef.value?.getElement() ?? null,
  (el) => {
    ctx.dragHandle.registerElement(el)
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  ctx.dragHandle.registerElement(null)
})
</script>

<template>
  <div v-if="!isHidden" :class="styles.root" :data-board-item-id="itemId">
    <Container
      fit-height
      disable-header-paddings
      :disable-content-paddings="disableContentPaddings"
      :class="cx(styles['container-override'], isActive && styles.active, resizeHandle && 'cs-board-item-resizable')"
    >
      <template #header>
        <div :class="cx(styles.header, styles.refresh)">
          <div :class="cx(styles.fixed, styles.handle)">
            <BoardDragHandle
              ref="dragHandleRef"
              :aria-labelled-by="dragHandleLabelId"
              :aria-described-by="dragHandleDescId"
              :active-state="ctx.dragHandle.activeState.value"
              :tooltip-text="mergedI18n.dragHandleTooltipText"
              :disabled-tooltip="isDragActive"
              @pointerdown="ctx.dragHandle.onPointerDown"
              @keydown="ctx.dragHandle.onKeyDown"
            />
          </div>
          <div :class="cx(styles.flexible, styles['header-content'])">
            <slot name="header" />
          </div>
          <div v-if="$slots.settings" :class="cx(styles.fixed, styles.settings)">
            <slot name="settings" />
          </div>
        </div>
      </template>

      <slot />

      <template v-if="$slots.footer" #footer>
        <slot name="footer" />
      </template>
    </Container>

    <div v-if="resizeHandle" :class="styles.resizer">
      <BoardResizeHandle
        :aria-labelled-by="resizeHandleLabelId"
        :aria-described-by="resizeHandleDescId"
        :active-state="resizeHandle.activeState"
        :tooltip-text="mergedI18n.resizeHandleTooltipText"
        :disabled-tooltip="isDragActive"
        @pointerdown="resizeHandle.onPointerDown"
        @keydown="resizeHandle.onKeyDown"
      />
    </div>

    <span :id="dragHandleLabelId" :class="srOnlyClass">{{ mergedI18n.dragHandleAriaLabel }}</span>
    <span :id="dragHandleDescId" :class="srOnlyClass">{{ mergedI18n.dragHandleAriaDescription }}</span>
    <span v-if="resizeHandle" :id="resizeHandleLabelId" :class="srOnlyClass">{{ mergedI18n.resizeHandleAriaLabel }}</span>
    <span v-if="resizeHandle" :id="resizeHandleDescId" :class="srOnlyClass">
      {{ mergedI18n.resizeHandleAriaDescription }}
    </span>
  </div>
</template>

<style scoped>
.cs-board-item-resizable :deep([class*='content-fit-height'])::-webkit-scrollbar-track {
  margin-block: 4px 22px;
}
</style>
