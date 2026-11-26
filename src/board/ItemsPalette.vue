<script setup lang="ts" generic="D = Record<string, unknown>">
import { computed, ref } from 'vue'
import ColumnLayout from '../ColumnLayout'
import { CSB } from './board-classes'
import { useDragSubscription, type DropTargetContext } from './dnd-controller/controller'
import BoardItemContainer from './internal/BoardItemContainer.vue'
import type { ItemsPaletteI18nStrings, ItemsPaletteItem } from './interfaces'
import { DEFAULT_ITEMS_PALETTE_I18N_STRINGS } from './utils/announcements'
import { getIsRtl } from './utils/coordinates'

defineOptions({ name: 'ItemsPalette' })

const props = withDefaults(
  defineProps<{
    items: readonly ItemsPaletteItem<D>[]
    columns?: 1 | 2 | 3 | 4
    i18nStrings?: Partial<ItemsPaletteI18nStrings<D>>
  }>(),
  {
    columns: 1,
    i18nStrings: undefined,
  }
)

const paletteRef = ref<HTMLElement | null>(null)
const dropStateId = ref<string | null>(null)
const announcement = ref('')

const isRtl = () => getIsRtl(paletteRef.value)
const mergedI18n = computed<ItemsPaletteI18nStrings<D>>(() => ({
  ...(DEFAULT_ITEMS_PALETTE_I18N_STRINGS as ItemsPaletteI18nStrings<D>),
  ...props.i18nStrings,
}))

useDragSubscription('start', ({ draggableItem: { id } }) => {
  dropStateId.value = id
  announcement.value = props.items.some((it) => it.id === id) ? mergedI18n.value.liveAnnouncementDndStarted : ''
})

useDragSubscription('update', ({ draggableItem: { id } }) => {
  dropStateId.value = id
})

useDragSubscription('submit', () => {
  if (dropStateId.value && props.items.some((it) => it.id === dropStateId.value)) {
    announcement.value = mergedI18n.value.liveAnnouncementDndDiscarded
  }
  dropStateId.value = null
})

useDragSubscription('discard', () => {
  if (dropStateId.value && props.items.some((it) => it.id === dropStateId.value)) {
    announcement.value = mergedI18n.value.liveAnnouncementDndDiscarded
  }
  dropStateId.value = null
})

useDragSubscription('acquire', ({ draggableItem }) => {
  if (props.items.some((it) => it.id === draggableItem.id)) {
    dropStateId.value = null
  }
})

function getItemSize(item: ItemsPaletteItem<D>, dropContext: null | DropTargetContext) {
  if (!dropContext) {
    return {
      width: 280,
      minWidth: 160,
      maxWidth: 600,
      height: 180,
      minHeight: 120,
      maxHeight: 600,
    }
  }
  const { width, height } = dropContext.scale(item)
  return {
    width,
    minWidth: width,
    maxWidth: width,
    height,
    minHeight: height,
    maxHeight: height,
  }
}
</script>

<template>
  <div ref="paletteRef" :class="CSB['items-palette'].root">
    <ColumnLayout :columns="columns">
      <BoardItemContainer
        v-for="item in items"
        :key="item.id"
        :item="item"
        :placed="false"
        :acquired="false"
        :in-transition="false"
        :get-item-size="(ctx) => getItemSize(item, ctx)"
        :is-rtl="isRtl"
      >
        <template #default="{ hasDropTarget }">
          <slot name="item" :item="item" :show-preview="hasDropTarget" />
        </template>
      </BoardItemContainer>
    </ColumnLayout>

    <div :class="CSB['internal/screenreader-only'].root" role="region" aria-live="polite">
      {{ announcement }}
    </div>
  </div>
</template>
