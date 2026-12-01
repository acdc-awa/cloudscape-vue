<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'
import Spinner from './Spinner.vue'
import Tooltip from './Tooltip.vue'
import { cx } from './utils'

defineOptions({ name: 'ButtonGroup' })

export interface ButtonGroupIconButton {
  type: 'icon-button'
  id: string
  text: string
  iconName: string
  disabled?: boolean
  loading?: boolean
}

export interface ButtonGroupIconToggleButton {
  type: 'icon-toggle-button'
  id: string
  text: string
  iconName: string
  pressedIconName?: string
  pressed: boolean
  disabled?: boolean
}

export interface ButtonGroupCustomItem {
  type: 'custom'
  id: string
  text?: string
}

export type ButtonGroupLeafItem =
  | ButtonGroupIconButton
  | ButtonGroupIconToggleButton
  | ButtonGroupCustomItem

export interface ButtonGroupGroup {
  type: 'group'
  text: string
  items: ButtonGroupLeafItem[]
}

export type ButtonGroupItem = ButtonGroupLeafItem | ButtonGroupGroup

export interface ButtonGroupItemClickDetail {
  id: string
  pressed?: boolean
}

const BG_CSS = {
  root: 'awsui_root_vdkpj_96pnq_9',
  itemWrapper: 'awsui_item-wrapper_vdkpj_96pnq_45',
  group: 'awsui_group_vdkpj_96pnq_49',
  divider: 'awsui_divider_vdkpj_96pnq_53',
} as const

const props = withDefaults(
  defineProps<{
    variant?: 'icon'
    items: ButtonGroupItem[]
    ariaLabel?: string
    tooltipPosition?: 'top' | 'bottom' | 'left' | 'right'
  }>(),
  {
    variant: 'icon',
    ariaLabel: undefined,
    tooltipPosition: 'bottom',
  }
)

const emit = defineEmits<{
  (e: 'itemClick', detail: ButtonGroupItemClickDetail, event: MouseEvent): void
}>()

// 过滤掉空分组，避免渲染孤立分隔线
const visibleEntries = computed(() =>
  props.items.filter((entry) => entry.type !== 'group' || entry.items.length > 0)
)

/** 仅在「存在 group 边界」时于相邻项之间插入分隔线（官方 ButtonGroup 语义）。 */
function shouldRenderDividerBefore(index: number): boolean {
  if (index <= 0) return false
  const prev = visibleEntries.value[index - 1]
  const curr = visibleEntries.value[index]
  return prev.type === 'group' || curr.type === 'group'
}

function handleLeafClick(item: ButtonGroupIconButton | ButtonGroupIconToggleButton, event: MouseEvent) {
  if (item.disabled || (item.type === 'icon-button' && item.loading)) return
  if (item.type === 'icon-toggle-button') {
    emit('itemClick', { id: item.id, pressed: !item.pressed }, event)
    return
  }
  emit('itemClick', { id: item.id }, event)
}
</script>

<template>
  <div
    role="toolbar"
    :aria-label="ariaLabel"
    :class="cx(BG_CSS.root, 'cs-button-group', `cs-button-group-${variant}`)"
  >
    <template v-for="(entry, index) in visibleEntries" :key="entry.type === 'group' ? `group-${index}-${entry.text}` : entry.id">
      <div
        v-if="shouldRenderDividerBefore(index)"
        :class="cx(BG_CSS.divider, 'cs-button-group-divider')"
        aria-hidden="true"
      />

      <div
        v-if="entry.type === 'group'"
        role="group"
        :aria-label="entry.text"
        :class="BG_CSS.group"
      >
        <div
          v-for="leaf in entry.items"
          :key="leaf.id"
          :class="cx(BG_CSS.itemWrapper, 'cs-button-group-item')"
        >
          <slot v-if="leaf.type === 'custom'" :name="`item-${leaf.id}`" :item="leaf" />
          <Tooltip
            v-else
            :content="leaf.text"
            :position="tooltipPosition"
            :disabled="leaf.disabled"
          >
            <button
              type="button"
              class="cs-button-group-btn"
              :class="{
                'is-pressed': leaf.type === 'icon-toggle-button' && leaf.pressed,
                'is-disabled': leaf.disabled,
              }"
              :disabled="leaf.disabled || (leaf.type === 'icon-button' && leaf.loading)"
              :aria-label="leaf.text"
              :aria-pressed="leaf.type === 'icon-toggle-button' ? leaf.pressed : undefined"
              @click="handleLeafClick(leaf, $event)"
            >
              <Spinner v-if="leaf.type === 'icon-button' && leaf.loading" size="normal" />
              <Icon
                v-else
                :name="leaf.type === 'icon-toggle-button' && leaf.pressed && leaf.pressedIconName ? leaf.pressedIconName : leaf.iconName"
                size="normal"
              />
            </button>
          </Tooltip>
        </div>
      </div>

      <div v-else :class="cx(BG_CSS.itemWrapper, 'cs-button-group-item')">
        <slot v-if="entry.type === 'custom'" :name="`item-${entry.id}`" :item="entry" />
        <Tooltip
          v-else
          :content="entry.text"
          :position="tooltipPosition"
          :disabled="entry.disabled"
        >
          <button
            type="button"
            class="cs-button-group-btn"
            :class="{
              'is-pressed': entry.type === 'icon-toggle-button' && entry.pressed,
              'is-disabled': entry.disabled,
            }"
            :disabled="entry.disabled || (entry.type === 'icon-button' && entry.loading)"
            :aria-label="entry.text"
            :aria-pressed="entry.type === 'icon-toggle-button' ? entry.pressed : undefined"
            @click="handleLeafClick(entry, $event)"
          >
            <Spinner v-if="entry.type === 'icon-button' && entry.loading" size="normal" />
            <Icon
              v-else
              :name="entry.type === 'icon-toggle-button' && entry.pressed && entry.pressedIconName ? entry.pressedIconName : entry.iconName"
              size="normal"
            />
          </button>
        </Tooltip>
      </div>
    </template>
  </div>
</template>

<style scoped>
.cs-button-group {
  align-items: center !important;
  flex-wrap: nowrap !important;
  gap: 4px !important;
}

.cs-button-group-item {
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  line-height: 0;
}

.cs-button-group-item > :deep(*) {
  display: inline-flex;
  align-items: center;
}

.cs-button-group-divider {
  flex: none;
  align-self: stretch;
  margin-inline: 6px;
  margin-block: 6px;
}

.cs-button-group-btn {
  position: relative;
  inline-size: 32px;
  block-size: 32px;
  padding: 0;
  border: 0;
  border-radius: var(--border-radius-input-k1q34z, 8px);
  background: transparent;
  color: var(--color-text-interactive-default-pauydh, #424650);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  appearance: none;
  line-height: 0;
  transition: background 0.15s ease, color 0.15s ease;
}

.cs-button-group-btn:hover:not(.is-disabled) {
  background: var(--color-background-dropdown-item-hover-pvfsrg, #f0f1f4);
  color: var(--color-text-interactive-hover-zj1911, #0f141a);
}

.cs-button-group-btn.is-pressed:not(.is-disabled) {
  background: var(--color-background-item-selected-dotkup, #f0fbff);
  color: var(--color-text-link-default-qabnuk, #006ce0);
}

.cs-button-group-btn:focus-visible {
  outline: 2px solid var(--color-border-item-focused-sewkzn, #006ce0);
  outline-offset: 2px;
}

.cs-button-group-btn.is-disabled {
  color: var(--color-text-interactive-disabled-tuxgxq, #8c8c94);
  cursor: not-allowed;
}
</style>
