<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'
import Button from './Button.vue'
import { CS } from './classes'
import { cx } from './utils'

const props = withDefaults(
  defineProps<{
    type?: 'error' | 'warning' | 'success' | 'info'
    header?: string
    iconSize?: 'normal' | 'medium' | 'big'
    dismissible?: boolean
    visible?: boolean
    dismissAriaLabel?: string
    action?: boolean
    actionText?: string
  }>(),
  {
    type: 'info',
    header: undefined,
    iconSize: undefined,
    dismissible: false,
    visible: true,
    dismissAriaLabel: 'Dismiss',
    action: false,
    actionText: undefined,
  }
)

const emit = defineEmits<{
  (e: 'dismiss'): void
  (e: 'action'): void
}>()

const iconName = computed(() => {
  switch (props.type) {
    case 'error':
      return 'status-negative'
    case 'warning':
      return 'status-warning'
    case 'success':
      return 'status-positive'
    default:
      return 'status-info'
  }
})

// 带标题的 Alert 提升到 medium 图标（20px）+ 16px/24px 标题，与行高对齐且层次更清晰；
// 无标题的单行提示仍保持 normal 图标（16px）与 14px/20px 正文对齐。
const effectiveIconSize = computed(() => props.iconSize ?? (props.header ? 'medium' : 'normal'))

const alertClasses = computed(() =>
  cx(
    CS.alert.alert,
    CS.alert[`type-${props.type}`],
    CS.alert[`icon-size-${effectiveIconSize.value}`],
    props.header && 'cs-alert--has-header'
  )
)
</script>

<template>
  <div v-if="visible" :class="CS.alert.root" role="alert">
    <div :class="alertClasses">
      <div :class="CS.alert['alert-wrapper']">
        <div :class="CS.alert['alert-focus-wrapper']" role="group">
          <div :class="cx(CS.alert.icon, CS.alert.text)">
            <Icon :name="iconName" :size="effectiveIconSize" />
          </div>
          <div :class="cx(CS.alert.message, CS.alert.text)">
            <div v-if="header" :class="CS.alert.header">{{ header }}</div>
            <div :class="CS.alert.content"><slot /></div>
          </div>
        </div>
      </div>
      <div v-if="$slots.action || action" :class="CS.alert.action">
        <slot name="action">
          <Button variant="link" @click="emit('action')">{{ actionText }}</Button>
        </slot>
      </div>
      <div v-if="dismissible" :class="CS.alert.dismiss">
        <Button
          variant="icon"
          icon-name="close"
          :aria-label="dismissAriaLabel"
          :class="CS.alert['dismiss-button']"
          @click="emit('dismiss')"
        />
      </div>
    </div>
  </div>
</template>

<style>
.cs-alert--has-header .awsui_header_mx3cw_13ufl_199:not(#\9) {
  font-size: var(--font-size-heading-s-hm1hv8, 16px);
  line-height: var(--line-height-heading-l-zmt48b, 24px);
}

.cs-alert--has-header .awsui_content_mx3cw_13ufl_279:not(:empty):not(#\9) {
  margin-block-start: 2px;
}
</style>
