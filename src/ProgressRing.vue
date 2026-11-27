<script setup lang="ts">
import { computed } from 'vue'

export type ProgressRingStatus = 'normal' | 'success' | 'warning' | 'error'

const props = withDefaults(
  defineProps<{
    /** 百分比数值（0-100）；为 null / undefined 时仅显示底轨。 */
    value?: number | null
    /** 圆环外径（px），默认 18。 */
    size?: number
    /** 描边宽度（基于 20x20 viewBox），默认 2.5。 */
    strokeWidth?: number
    /** 语义状态色，会被显式 color 覆盖。 */
    status?: ProgressRingStatus
    /** 自定义进度条颜色，覆盖 status 默认色。 */
    color?: string
    /** 自定义底轨颜色。 */
    trackColor?: string
    ariaLabel?: string
  }>(),
  {
    value: null,
    size: 18,
    strokeWidth: 2.5,
    status: 'normal',
    color: undefined,
    trackColor: undefined,
    ariaLabel: undefined,
  }
)

const radius = computed(() => Math.max(1, 10 - props.strokeWidth))
const circumference = computed(() => 2 * Math.PI * radius.value)

const clampedValue = computed(() => {
  if (props.value === null || props.value === undefined || !Number.isFinite(props.value)) {
    return 0
  }
  return Math.max(0, Math.min(100, props.value))
})

const hasFill = computed(
  () => props.value !== null && props.value !== undefined && Number.isFinite(props.value) && clampedValue.value > 0
)

const dashOffset = computed(() => circumference.value * (1 - clampedValue.value / 100))

const fillStyle = computed(() => (props.color ? { stroke: props.color } : undefined))
const trackStyle = computed(() => (props.trackColor ? { stroke: props.trackColor } : undefined))
</script>

<template>
  <svg
    :class="['cs-progress-ring', `cs-progress-ring--${status}`]"
    :width="size"
    :height="size"
    viewBox="0 0 20 20"
    :role="ariaLabel ? 'progressbar' : undefined"
    :aria-label="ariaLabel || undefined"
    :aria-valuenow="ariaLabel ? Math.round(clampedValue) : undefined"
    :aria-valuemin="ariaLabel ? 0 : undefined"
    :aria-valuemax="ariaLabel ? 100 : undefined"
    :aria-hidden="ariaLabel ? undefined : 'true'"
  >
    <circle
      class="cs-progress-ring-track"
      cx="10"
      cy="10"
      :r="radius"
      :stroke-width="strokeWidth"
      :style="trackStyle"
    />
    <circle
      v-if="hasFill"
      class="cs-progress-ring-fill"
      cx="10"
      cy="10"
      :r="radius"
      :stroke-width="strokeWidth"
      transform="rotate(-90 10 10)"
      :stroke-dasharray="circumference"
      :stroke-dashoffset="dashOffset"
      :style="fillStyle"
    />
  </svg>
</template>

<style scoped>
.cs-progress-ring {
  flex: none;
  display: inline-block;
  vertical-align: middle;
}

.cs-progress-ring-track {
  fill: none;
  stroke: var(--color-border-divider-default-diwd4w, #e9ebed);
}

.cs-progress-ring-fill {
  fill: none;
  stroke: var(--color-text-link-default-qabnuk, #006ce0);
  stroke-linecap: round;
  transition: stroke-dashoffset 0.2s ease;
}

.cs-progress-ring--success .cs-progress-ring-fill {
  stroke: var(--color-text-status-success-7a7s91, #037f0c);
}

.cs-progress-ring--warning .cs-progress-ring-fill {
  stroke: var(--color-text-status-warning-fabq6h, #8d6605);
}

.cs-progress-ring--error .cs-progress-ring-fill {
  stroke: var(--color-text-status-error-7a526x, #d91515);
}
</style>
