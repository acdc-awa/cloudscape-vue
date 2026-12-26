<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from '../Icon.vue'
import Tooltip from '../Tooltip.vue'
import { CS } from '../classes'
import { cx } from '../utils'

defineOptions({ name: 'AppToolbarTriggerButton' })

const props = withDefaults(
  defineProps<{
    ariaLabel?: string
    ariaExpanded?: boolean
    ariaControls?: string
    iconName?: string
    iconSvg?: string
    selected?: boolean
    badge?: boolean
    disabled?: boolean
    tooltipText?: string
    hasTooltip?: boolean
    variant?: 'default' | 'custom'
    testId?: string
  }>(),
  {
    ariaLabel: undefined,
    ariaExpanded: undefined,
    ariaControls: undefined,
    iconName: undefined,
    iconSvg: undefined,
    selected: false,
    badge: false,
    disabled: false,
    tooltipText: undefined,
    hasTooltip: true,
    variant: 'default',
    testId: undefined,
  }
)

const emit = defineEmits<{
  (e: 'click', event: MouseEvent): void
}>()

const btnRef = ref<HTMLButtonElement | null>(null)
const triggerCss = CS['app-layout-toolbar/trigger-button']

const resolvedTooltip = computed(() => props.tooltipText || props.ariaLabel || '')
const tooltipDisabled = computed(() => !(props.hasTooltip && resolvedTooltip.value && !props.disabled))

const buttonClasses = computed(() =>
  cx(
    triggerCss.trigger,
    props.variant === 'custom' ? triggerCss.custom : triggerCss.default,
    props.variant !== 'custom' && 'cs-toolbar-trigger--default',
    props.selected && triggerCss.selected
  )
)

function onClick(event: MouseEvent) {
  event.stopPropagation()
  if (props.disabled) return
  emit('click', event)
}

function focus(options?: FocusOptions) {
  btnRef.value?.focus(options)
}

defineExpose({ focus })
</script>

<template>
  <span :class="triggerCss['trigger-wrapper']">
    <Tooltip
      :content="resolvedTooltip"
      position="bottom"
      :show-delay="250"
      :disabled="tooltipDisabled"
    >
      <button
        ref="btnRef"
        type="button"
        :class="buttonClasses"
        :aria-label="ariaLabel"
        :aria-expanded="ariaExpanded"
        :aria-controls="ariaControls"
        :disabled="disabled"
        :data-testid="testId"
        @click="onClick"
      >
        <span v-if="iconSvg" class="cs-toolbar-trigger-svg" aria-hidden="true" v-html="iconSvg" />
        <Icon v-else-if="iconName" :name="iconName" />
        <slot v-else />
      </button>
    </Tooltip>
    <span v-if="badge" :class="triggerCss.dot" aria-hidden="true" />
  </span>
</template>

<style scoped>
/* vendor 的 .trigger 带 all: initial，且 .default 未设 flex 居中，导致图标按基线偏移 */
button.cs-toolbar-trigger--default:not(#\9) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  line-height: 0;
}

.cs-toolbar-trigger-svg {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 16px;
  block-size: 16px;
}

.cs-toolbar-trigger-svg :deep(svg) {
  inline-size: 16px;
  block-size: 16px;
  display: block;
}
</style>
