<script setup lang="ts">
/**
 * Vue port of Cloudscape AppLayout (visual-refresh-toolbar).
 *
 * Implements the official CSS-grid skeleton with built-in universal toolbar,
 * collapsible left navigation, notifications, right-hand drawers / tools panel,
 * resizable drawer slider, mobile responsive drawers, and backwards-compatible
 * DrawerHost support for page-level <CsDrawer mode="docked">.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, useSlots, watch, type Slots } from 'vue'
import Button from './Button.vue'
import ResizeSlider from './app-layout/ResizeSlider.vue'
import TriggerButton from './app-layout/TriggerButton.vue'
import {
  TOOLS_DRAWER_ID,
  type AppLayoutContentType,
  type AppLayoutDrawer,
  type AppLayoutDrawerChangeDetail,
  type AppLayoutDrawerResizeDetail,
  type AppLayoutLabels,
} from './app-layout/types'
import { CS } from './classes'
import { provideDrawerHost } from './drawer-host'
import { cx } from './utils'

defineOptions({ name: 'AppLayout' })

const MOBILE_MAX_WIDTH = 688
const DEFAULT_TOOLBAR_HEIGHT = 42
const DEFAULT_DRAWER_SIZE = 290
const CONTENT_HORIZONTAL_PADDING = 48

const props = withDefaults(
  defineProps<{
    navigationOpen?: boolean
    navigationWidth?: number
    navigationHide?: boolean
    navigationToggle?: 'panel' | 'external' | 'none'
    reserveNavigationToggleRow?: boolean
    headerHeight?: number
    footerHeight?: number
    hideToolbar?: boolean
    contentType?: AppLayoutContentType
    maxContentWidth?: number | 'full'
    minContentWidth?: number
    disableContentPaddings?: boolean
    stickyNotifications?: boolean
    drawers?: AppLayoutDrawer[]
    activeDrawerId?: string | null
    drawerSizes?: Record<string, number>
    minDrawerSize?: number
    maxDrawerSize?: number
    toolsOpen?: boolean
    toolsHide?: boolean
    toolsWidth?: number
    ariaLabels?: AppLayoutLabels
    navigationLabel?: string
    navigationCloseLabel?: string
    navigationToggleLabel?: string
    rightDrawerLabel?: string
  }>(),
  {
    navigationOpen: true,
    navigationWidth: 280,
    navigationHide: false,
    navigationToggle: 'panel',
    reserveNavigationToggleRow: false,
    headerHeight: 0,
    footerHeight: 0,
    hideToolbar: false,
    contentType: 'default',
    maxContentWidth: undefined,
    minContentWidth: 360,
    disableContentPaddings: false,
    stickyNotifications: false,
    drawers: undefined,
    activeDrawerId: undefined,
    drawerSizes: undefined,
    minDrawerSize: 290,
    maxDrawerSize: undefined,
    toolsOpen: undefined,
    toolsHide: false,
    toolsWidth: 290,
    ariaLabels: undefined,
    navigationLabel: '主导航',
    navigationCloseLabel: '收起导航',
    navigationToggleLabel: '打开导航',
    rightDrawerLabel: '右侧工具栏',
  }
)

const emit = defineEmits<{
  (e: 'update:navigationOpen', value: boolean): void
  (e: 'navigationChange', detail: { open: boolean }): void
  (e: 'update:activeDrawerId', value: string | null): void
  (e: 'drawerChange', detail: AppLayoutDrawerChangeDetail): void
  (e: 'drawerResize', detail: AppLayoutDrawerResizeDetail): void
  (e: 'update:toolsOpen', value: boolean): void
  (e: 'toolsChange', detail: { open: boolean }): void
}>()

const slots: Slots = useSlots()
const skeletonCss = CS['app-layout-toolbar/skeleton']
const toolbarCss = CS['app-layout-toolbar/toolbar']
const navCss = CS['app-layout-toolbar/navigation']
const drawerCss = CS['app-layout-toolbar/drawer']
const notifCss = CS['app-layout-toolbar/notifications']
const resizeCss = CS['app-layout/resize']

const drawerHost = provideDrawerHost()
const rootRef = ref<HTMLElement | null>(null)
const toolbarRef = ref<HTMLElement | null>(null)
const drawerHostRef = ref<HTMLElement | null>(null)
const isResizingDrawer = ref(false)
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1280)
const measuredToolbarHeight = ref(DEFAULT_TOOLBAR_HEIGHT)
const internalActiveDrawerId = ref<string | null>(
  props.activeDrawerId !== undefined ? props.activeDrawerId : props.toolsOpen ? TOOLS_DRAWER_ID : null
)
const internalDrawerSizes = reactive<Record<string, number>>({})

let toolbarObserver: ResizeObserver | null = null

const isMobile = computed(() => viewportWidth.value <= MOBILE_MAX_WIDTH)

const resolvedLabels = computed<Required<AppLayoutLabels>>(() => ({
  navigation: props.ariaLabels?.navigation ?? props.navigationLabel,
  navigationToggle: props.ariaLabels?.navigationToggle ?? props.navigationToggleLabel,
  navigationClose: props.ariaLabels?.navigationClose ?? props.navigationCloseLabel,
  tools: props.ariaLabels?.tools ?? '帮助与工具',
  toolsToggle: props.ariaLabels?.toolsToggle ?? '打开工具栏',
  toolsClose: props.ariaLabels?.toolsClose ?? '关闭工具栏',
  drawers: props.ariaLabels?.drawers ?? props.rightDrawerLabel,
  drawersOverflow: props.ariaLabels?.drawersOverflow ?? '更多工具栏',
  drawersOverflowWithBadge: props.ariaLabels?.drawersOverflowWithBadge ?? '更多工具栏（有新通知）',
}))

const hasNavigation = computed(() => !props.navigationHide && Boolean(slots.navigation))
const hasBreadcrumbs = computed(() => Boolean(slots.breadcrumbs))
const hasNotifications = computed(() => Boolean(slots.notifications))
const hasHeader = computed(() => Boolean(slots.header || slots['content-header']))
const hasToolsSlot = computed(() => Boolean(slots.tools))

const mergedDrawers = computed<AppLayoutDrawer[]>(() => {
  const list: AppLayoutDrawer[] = props.drawers ? [...props.drawers] : []
  if (hasToolsSlot.value && !props.toolsHide && !list.some((d) => d.id === TOOLS_DRAWER_ID)) {
    list.push({
      id: TOOLS_DRAWER_ID,
      resizable: false,
      defaultSize: props.toolsWidth,
      trigger: { iconName: 'status-info' },
      ariaLabels: {
        drawerName: resolvedLabels.value.tools,
        triggerButton: resolvedLabels.value.toolsToggle,
        closeButton: resolvedLabels.value.toolsClose,
      },
    })
  }
  return list
})

const triggerDrawers = computed(() => mergedDrawers.value.filter((d) => Boolean(d.trigger)))

const showToolbar = computed(
  () =>
    !props.hideToolbar &&
    (hasNavigation.value ||
      hasBreadcrumbs.value ||
      triggerDrawers.value.length > 0 ||
      Boolean(slots['toolbar-extra']))
)

const effectiveToolbarHeight = computed(() =>
  showToolbar.value ? measuredToolbarHeight.value || DEFAULT_TOOLBAR_HEIGHT : 0
)

const activeToolbarDrawerId = computed<string | null>(() => {
  const id = props.activeDrawerId !== undefined ? props.activeDrawerId : internalActiveDrawerId.value
  if (!id) return null
  return mergedDrawers.value.some((d) => d.id === id) ? id : null
})

const activeDrawer = computed<AppLayoutDrawer | undefined>(() =>
  activeToolbarDrawerId.value
    ? mergedDrawers.value.find((d) => d.id === activeToolbarDrawerId.value)
    : undefined
)

const isDockedActive = computed(() => Boolean(drawerHost.activeDrawerId.value))
const hasRightPanel = computed(() => Boolean(activeDrawer.value) || isDockedActive.value)

const mobilePanelDisabled = computed(
  () => isMobile.value && ((Boolean(props.navigationOpen) && hasNavigation.value) || hasRightPanel.value)
)

const drawerTopOffset = computed(() => {
  if (isMobile.value) {
    return props.headerHeight
  }
  return props.headerHeight + effectiveToolbarHeight.value
})

const drawerHeight = computed(
  () => `calc(100dvh - ${drawerTopOffset.value}px - ${props.footerHeight}px)`
)

const notificationsTopOffset = computed(() => props.headerHeight + effectiveToolbarHeight.value)

const resolvedMinDrawerSize = computed(() => {
  if (activeDrawer.value?.minSize !== undefined) return activeDrawer.value.minSize
  return isDockedActive.value ? 320 : props.minDrawerSize
})

const resolvedMaxDrawerSize = computed(() => {
  const activeNavW = props.navigationOpen && hasNavigation.value && !isMobile.value ? props.navigationWidth : 0
  const dynamicMax = Math.max(
    resolvedMinDrawerSize.value,
    viewportWidth.value - props.minContentWidth - CONTENT_HORIZONTAL_PADDING - activeNavW
  )
  const cap = activeDrawer.value?.maxSize ?? props.maxDrawerSize ?? dynamicMax
  return Math.max(resolvedMinDrawerSize.value, Math.min(dynamicMax, cap))
})

const effectiveRightPanelWidth = computed(() => {
  if (isDockedActive.value) {
    return drawerHost.activeDrawerWidth.value
  }
  if (!activeDrawer.value) {
    return props.toolsWidth
  }
  const id = activeDrawer.value.id
  const raw =
    props.drawerSizes?.[id] ??
    internalDrawerSizes[id] ??
    activeDrawer.value.defaultSize ??
    (id === TOOLS_DRAWER_ID ? props.toolsWidth : DEFAULT_DRAWER_SIZE)
  return Math.max(resolvedMinDrawerSize.value, Math.min(resolvedMaxDrawerSize.value, Math.round(raw)))
})

const canResizeActivePanel = computed(() => {
  if (isDockedActive.value) return true
  if (!activeDrawer.value) return false
  return activeDrawer.value.resizable ?? activeDrawer.value.id !== TOOLS_DRAWER_ID
})

const skeletonRootClasses = computed(() => {
  const hasExplicitMax = props.maxContentWidth !== undefined
  return cx(
    'awsui-context-app-layout-toolbar',
    skeletonCss.root,
    !hasExplicitMax && props.contentType === 'dashboard' && skeletonCss['has-adaptive-widths-dashboard'],
    !hasExplicitMax &&
      !['dashboard', 'cards', 'table'].includes(props.contentType) &&
      skeletonCss['has-adaptive-widths-default'],
    isResizingDrawer.value && 'cs-app-layout-resizing'
  )
})

const skeletonStyle = computed(() => {
  const isMaxFull = props.maxContentWidth === 'full'
  const explicitMax =
    isMaxFull
      ? '100%'
      : typeof props.maxContentWidth === 'number' && props.maxContentWidth > 0
        ? `${props.maxContentWidth}px`
        : undefined
  return {
    minBlockSize: `calc(100vh - ${props.headerHeight}px - ${props.footerHeight}px)`,
    '--awsui-header-height-ka4djm': `${props.headerHeight + effectiveToolbarHeight.value}px`,
    '--awsui-navigation-width-ka4djm': `${props.navigationWidth}px`,
    '--awsui-tools-width-ka4djm': `${effectiveRightPanelWidth.value}px`,
    ...(explicitMax ? { '--awsui-max-content-width-ka4djm': explicitMax } : {}),
  }
})

function setNavigationOpen(open: boolean) {
  if (open && isMobile.value && hasRightPanel.value) {
    closeActiveDrawer()
  }
  emit('update:navigationOpen', open)
  emit('navigationChange', { open })
}

function toggleNavigation() {
  setNavigationOpen(!props.navigationOpen)
}

function setActiveDrawer(nextId: string | null) {
  const prevId = activeToolbarDrawerId.value
  if (nextId !== null && drawerHost.activeDrawerId.value) {
    drawerHost.forceCloseActiveDrawer()
  }
  if (nextId !== null && isMobile.value && props.navigationOpen) {
    setNavigationOpen(false)
  }
  internalActiveDrawerId.value = nextId
  emit('update:activeDrawerId', nextId)
  emit('drawerChange', { activeDrawerId: nextId })

  if (nextId === TOOLS_DRAWER_ID || prevId === TOOLS_DRAWER_ID) {
    const toolsNowOpen = nextId === TOOLS_DRAWER_ID
    emit('update:toolsOpen', toolsNowOpen)
    emit('toolsChange', { open: toolsNowOpen })
  }
}

function toggleDrawer(id: string) {
  setActiveDrawer(activeToolbarDrawerId.value === id ? null : id)
}

function closeActiveDrawer() {
  if (isDockedActive.value) {
    drawerHost.forceCloseActiveDrawer()
    return
  }
  setActiveDrawer(null)
}

function handleRightResize(newWidth: number) {
  if (isDockedActive.value) {
    drawerHost.setDockedDrawerWidth(newWidth)
    return
  }
  const drawer = activeDrawer.value
  if (!drawer) return
  const clamped = Math.max(resolvedMinDrawerSize.value, Math.min(resolvedMaxDrawerSize.value, Math.round(newWidth)))
  internalDrawerSizes[drawer.id] = clamped
  emit('drawerResize', { id: drawer.id, size: clamped })
}

function resetRightSize() {
  if (isDockedActive.value) {
    drawerHost.resetDockedDrawerWidth()
    return
  }
  const drawer = activeDrawer.value
  if (!drawer) return
  const def = Math.max(
    resolvedMinDrawerSize.value,
    Math.min(resolvedMaxDrawerSize.value, drawer.defaultSize ?? DEFAULT_DRAWER_SIZE)
  )
  internalDrawerSizes[drawer.id] = def
  emit('drawerResize', { id: drawer.id, size: def })
}

function onNavigationClick(event: MouseEvent) {
  if (!isMobile.value) return
  const target = event.target as HTMLElement | null
  if (target?.closest('a[href]')) {
    setNavigationOpen(false)
  }
}

function syncBodyScrollLock() {
  if (typeof document === 'undefined') return
  const shouldLock = isMobile.value && ((props.navigationOpen && hasNavigation.value) || hasRightPanel.value)
  // 仅锁定 body 滚动，避免给 html 加 overflow: hidden 导致浏览器将 window.scrollY 重置回顶部
  document.body.classList.toggle(toolbarCss['block-body-scroll'], shouldLock)
}

function closeMobileOverlay() {
  if (!isMobile.value) return
  if (hasRightPanel.value) {
    closeActiveDrawer()
  } else if (props.navigationOpen && hasNavigation.value) {
    setNavigationOpen(false)
  }
}

function onWindowResize() {
  if (typeof window !== 'undefined') {
    viewportWidth.value = window.innerWidth
  }
  drawerHost.reclampDockedDrawerWidth()
}

function onWindowKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !isMobile.value) return
  if (hasRightPanel.value) {
    closeActiveDrawer()
  } else if (props.navigationOpen && hasNavigation.value) {
    setNavigationOpen(false)
  }
}

watch(
  () => drawerHost.activeDrawerId.value,
  (dockedId) => {
    if (dockedId && activeToolbarDrawerId.value) {
      setActiveDrawer(null)
    }
    syncBodyScrollLock()
  }
)

watch(
  () => props.toolsOpen,
  (open) => {
    if (open === undefined) return
    const currentIsTools = activeToolbarDrawerId.value === TOOLS_DRAWER_ID
    if (open && !currentIsTools) {
      if (drawerHost.activeDrawerId.value) {
        drawerHost.forceCloseActiveDrawer()
      }
      internalActiveDrawerId.value = TOOLS_DRAWER_ID
      emit('update:activeDrawerId', TOOLS_DRAWER_ID)
      emit('drawerChange', { activeDrawerId: TOOLS_DRAWER_ID })
    } else if (!open && currentIsTools) {
      internalActiveDrawerId.value = null
      emit('update:activeDrawerId', null)
      emit('drawerChange', { activeDrawerId: null })
    }
  }
)

watch(
  () => [isMobile.value, props.navigationOpen, hasNavigation.value, hasRightPanel.value],
  syncBodyScrollLock,
  { immediate: true }
)

onMounted(() => {
  drawerHost.setDrawerHost(drawerHostRef.value)
  if (typeof window !== 'undefined') {
    viewportWidth.value = window.innerWidth
    window.addEventListener('resize', onWindowResize)
    window.addEventListener('keydown', onWindowKeyDown)
  }
  if (toolbarRef.value && typeof ResizeObserver !== 'undefined') {
    toolbarObserver = new ResizeObserver((entries) => {
      const h = entries[0]?.borderBoxSize?.[0]?.blockSize ?? entries[0]?.contentRect.height
      if (typeof h === 'number' && h > 0) {
        measuredToolbarHeight.value = Math.round(h)
      }
    })
    toolbarObserver.observe(toolbarRef.value)
  }
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', onWindowResize)
    window.removeEventListener('keydown', onWindowKeyDown)
  }
  if (typeof document !== 'undefined') {
    document.body.classList.remove(toolbarCss['block-body-scroll'])
  }
  toolbarObserver?.disconnect()
  toolbarObserver = null
  drawerHost.setDrawerHost(null)
})
</script>

<template>
  <div ref="rootRef" :class="skeletonRootClasses" :style="skeletonStyle">
    <!-- Universal Toolbar (visual-refresh-toolbar) -->
    <section
      v-if="showToolbar"
      ref="toolbarRef"
      :class="cx(skeletonCss['toolbar-container'], toolbarCss['universal-toolbar'], 'cs-app-toolbar-slot')"
      :style="{ insetBlockStart: `${headerHeight}px` }"
    >
      <div
        :class="
          cx(
            toolbarCss['toolbar-container'],
            triggerDrawers.length === 0 && !slots['toolbar-extra'] && 'cs-toolbar-no-drawers'
          )
        "
      >
        <nav
          v-if="hasNavigation && navigationToggle !== 'none'"
          :class="toolbarCss['universal-toolbar-nav']"
          :aria-label="navigationOpen ? undefined : resolvedLabels.navigation"
        >
          <TriggerButton
            icon-name="menu"
            :aria-label="resolvedLabels.navigationToggle"
            :aria-expanded="navigationOpen"
            :selected="navigationOpen"
            :disabled="mobilePanelDisabled"
            test-id="awsui-app-layout-nav-toggle"
            @click="toggleNavigation"
          />
        </nav>

        <div v-if="hasBreadcrumbs" :class="toolbarCss['universal-toolbar-breadcrumbs']">
          <slot name="breadcrumbs" />
        </div>

        <div
          v-if="triggerDrawers.length > 0 || slots['toolbar-extra']"
          :class="toolbarCss['universal-toolbar-drawers']"
        >
          <slot name="toolbar-extra" />
          <aside
            v-if="triggerDrawers.length > 0"
            :class="
              isMobile
                ? toolbarCss['drawers-mobile-triggers-container']
                : toolbarCss['drawers-desktop-triggers-container']
            "
            :aria-label="resolvedLabels.drawers"
            role="region"
          >
            <div
              :class="toolbarCss['drawers-trigger-content']"
              :aria-label="resolvedLabels.drawers"
              role="toolbar"
              aria-orientation="horizontal"
            >
              <TriggerButton
                v-for="drawer in triggerDrawers"
                :key="drawer.id"
                :class="toolbarCss['drawers-trigger']"
                :icon-name="drawer.trigger?.iconName"
                :icon-svg="drawer.trigger?.iconSvg"
                :selected="activeToolbarDrawerId === drawer.id"
                :badge="drawer.badge"
                :aria-label="drawer.ariaLabels.triggerButton ?? drawer.ariaLabels.drawerName"
                :aria-expanded="activeToolbarDrawerId === drawer.id"
                :aria-controls="activeToolbarDrawerId === drawer.id ? drawer.id : undefined"
                :tooltip-text="drawer.ariaLabels.drawerName"
                :disabled="mobilePanelDisabled"
                :test-id="`awsui-app-layout-trigger-${drawer.id}`"
                @click="toggleDrawer(drawer.id)"
              />
            </div>
          </aside>
        </div>
      </div>
    </section>

    <!-- Left Navigation -->
    <div
      v-if="hasNavigation"
      :class="
        cx(
          skeletonCss.navigation,
          !navigationOpen && skeletonCss['panel-hidden'],
          !navigationOpen && 'cs-app-panel-hidden',
          hasRightPanel && skeletonCss['unfocusable-mobile'],
          resizeCss['with-motion-horizontal'],
          'cs-app-nav-wrapper'
        )
      "
    >
      <div
        :class="
          cx(
            navCss['navigation-container'],
            resizeCss['with-motion-horizontal'],
            navigationOpen && navCss['is-navigation-open'],
            'cs-app-nav-container'
          )
        "
        :style="{
          blockSize: drawerHeight,
          insetBlockStart: `${drawerTopOffset}px`,
        }"
      >
        <nav
          :class="cx(navCss.navigation, 'cs-app-nav')"
          :aria-label="resolvedLabels.navigation"
          :aria-hidden="!navigationOpen"
          @click="onNavigationClick"
        >
          <div v-if="navigationToggle !== 'none'" :class="cx(navCss['hide-navigation'], 'cs-nav-close')">
            <Button
              variant="icon"
              :icon-name="isMobile ? 'close' : 'angle-left'"
              :aria-label="resolvedLabels.navigationClose"
              @click="setNavigationOpen(false)"
            />
          </div>
          <div
            class="cs-nav-content"
            :style="{
              paddingBlockStart: reserveNavigationToggleRow && navigationToggle !== 'none' ? '44px' : '0px',
            }"
          >
            <slot name="navigation" />
          </div>
        </nav>
      </div>
    </div>

    <!-- Notifications -->
    <div v-if="hasNotifications" :class="skeletonCss['notifications-background']" />
    <div
      v-if="hasNotifications"
      :class="
        cx(
          skeletonCss['notifications-container'],
          stickyNotifications && notifCss['sticky-notifications'],
          stickyNotifications && notifCss['sticky-notifications-with-background'],
          hasNotifications && notifCss['has-notifications-content']
        )
      "
      :style="stickyNotifications ? { insetBlockStart: `${notificationsTopOffset}px` } : undefined"
    >
      <slot name="notifications" />
    </div>

    <!-- Main Content Landmark -->
    <main :class="skeletonCss['main-landmark']">
      <div :class="cx(skeletonCss.main, disableContentPaddings && skeletonCss['main-disable-paddings'])">
        <div v-if="hasHeader" :class="skeletonCss['content-header']">
          <slot name="header" />
          <slot name="content-header" />
        </div>
        <div :class="cx(skeletonCss.content, 'cs-app-main-content')">
          <slot />
        </div>
      </div>
    </main>

    <!-- Right-hand Drawers / Tools + Legacy DrawerHost -->
    <div
      :class="
        cx(
          skeletonCss.tools,
          !hasRightPanel && skeletonCss['panel-hidden'],
          !hasRightPanel && 'cs-app-panel-hidden',
          resizeCss['with-motion-horizontal'],
          navigationOpen && !hasRightPanel && skeletonCss['unfocusable-mobile'],
          hasRightPanel && skeletonCss['tools-open'],
          'cs-app-right-wrapper'
        )
      "
    >
      <aside
        :id="activeDrawer?.id"
        :aria-hidden="!hasRightPanel"
        :aria-label="activeDrawer?.ariaLabels.drawerName || resolvedLabels.drawers"
        :class="
          cx(
            drawerCss.drawer,
            drawerCss['last-opened'],
            !isResizingDrawer && resizeCss['with-motion-horizontal'],
            !hasRightPanel && drawerCss['drawer-hidden'],
            'cs-app-right-drawer'
          )
        "
        :style="{
          blockSize: drawerHeight,
          insetBlockStart: `${drawerTopOffset}px`,
          '--awsui-drawer-size-ka4djm': `${effectiveRightPanelWidth}px`,
        }"
        :data-testid="activeDrawer ? `awsui-app-layout-drawer-${activeDrawer.id}` : undefined"
      >
        <div v-if="!isMobile && canResizeActivePanel" :class="drawerCss['drawer-slider']">
          <ResizeSlider
            :current-width="effectiveRightPanelWidth"
            :min-width="resolvedMinDrawerSize"
            :max-width="resolvedMaxDrawerSize"
            :aria-label="activeDrawer?.ariaLabels.resizeHandle"
            :tooltip-text="activeDrawer?.ariaLabels.resizeHandleTooltipText"
            @resize="handleRightResize"
            @reset="resetRightSize"
            @resizing-change="isResizingDrawer = $event"
          />
        </div>

        <div
          :class="
            cx(
              drawerCss['drawer-content-container'],
              resizeCss['with-motion-horizontal'],
              isDockedActive && 'cs-drawer-docked-active'
            )
          "
        >
          <div v-if="activeDrawer && !isDockedActive" :class="drawerCss['drawer-close-button']">
            <Button
              variant="icon"
              :icon-name="isMobile ? 'close' : 'angle-right'"
              :aria-label="activeDrawer.ariaLabels.closeButton || resolvedLabels.toolsClose"
              :data-testid="`awsui-app-layout-drawer-close-${activeDrawer.id}`"
              @click="closeActiveDrawer"
            />
          </div>

          <!-- Preserved #tools slot content -->
          <div
            v-if="hasToolsSlot && !toolsHide"
            :class="
              cx(
                drawerCss['drawer-content'],
                (isDockedActive || activeDrawer?.id !== TOOLS_DRAWER_ID) && drawerCss['drawer-content-hidden']
              )
            "
            :style="{ blockSize: drawerHeight }"
          >
            <slot name="tools" />
          </div>

          <!-- Declarative drawer body (#drawer-<id> or fallback #drawer) -->
          <div
            v-if="activeDrawer && activeDrawer.id !== TOOLS_DRAWER_ID && !isDockedActive"
            :key="activeDrawer.id"
            :class="drawerCss['drawer-content']"
            :style="{ blockSize: drawerHeight }"
          >
            <slot :name="`drawer-${activeDrawer.id}`" :drawer="activeDrawer">
              <slot name="drawer" :drawer="activeDrawer" />
            </slot>
          </div>

          <!-- Always-mounted host element for backwards-compatible <CsDrawer mode="docked"> -->
          <div
            v-show="isDockedActive"
            ref="drawerHostRef"
            class="cs-app-docked-drawer-host"
          />
        </div>
      </aside>
    </div>

    <!-- Mobile drawer backdrop: dims uncovered main area and closes drawer on tap -->
    <div
      v-if="mobilePanelDisabled"
      class="cs-app-mobile-backdrop"
      :style="{ insetBlockStart: `${drawerTopOffset}px` }"
      aria-hidden="true"
      @click="closeMobileOverlay"
    />
  </div>
</template>

<style scoped>
.cs-nav-close {
  z-index: 2;
}

.cs-toolbar-no-drawers {
  grid-template-columns: min-content min-content minmax(0, 1fr) !important;
}

/* 与 CsTopNavigation 的 border-block-end 贴合时，vendor 在深色模式下额外绘制的
   toolbar-container 顶边会叠成 2px 双线（缩放下夹出暗缝）；亮色模式本来无此顶边，
   这里统一移除以保持亮暗对称（vendor 规则带 :not(#\9) ID 权重，需用 !important）。 */
.cs-app-toolbar-slot > div {
  border-block-start: 0 !important;
}

.cs-app-layout-resizing {
  user-select: none;
}

.cs-app-docked-drawer-host {
  grid-column: 1 / -1;
  grid-row: 1 / -1;
  display: flex;
  flex-direction: column;
  min-block-size: 0;
  block-size: 100%;
  overflow: hidden;
}

.cs-drawer-docked-active {
  overflow: hidden !important;
}

/* 移动端（<=688px）：抽屉改用 position: fixed 锚定到可见视口（紧贴 Topbar 下沿），
   并保留与主页面的可视空隙 + 半透明遮罩，避免用户误以为跳到了独立页面。 */
.cs-app-mobile-backdrop {
  position: fixed;
  inset-inline: 0;
  inset-block-end: 0;
  z-index: 1000;
  background: rgba(0, 7, 22, 0.45);
  touch-action: none;
}

@media (max-width: 688px) {
  .cs-app-nav-wrapper,
  .cs-app-right-wrapper {
    background: transparent !important;
    pointer-events: none;
  }

  .cs-app-nav-container {
    position: fixed !important;
    inset-inline-start: 0 !important;
    inset-inline-end: auto !important;
    inline-size: min(84vw, 320px) !important;
    max-inline-size: calc(100vw - 44px) !important;
    --awsui-navigation-width-ka4djm: 100% !important;
    z-index: 1001 !important;
    pointer-events: auto;
    border-inline-end: 1px solid var(--color-border-layout-h5yp20, #c6c6cd);
    box-shadow: var(--shadow-panel-toggle-44026b, 4px 0 24px rgba(0, 7, 22, 0.25));
  }

  .cs-app-nav {
    inline-size: 100% !important;
    max-inline-size: 100% !important;
  }

  .cs-app-right-drawer {
    position: fixed !important;
    inset-inline-end: 0 !important;
    inset-inline-start: auto !important;
    inline-size: min(88vw, 400px) !important;
    max-inline-size: calc(100vw - 44px) !important;
    --awsui-drawer-size-ka4djm: 100% !important;
    z-index: 1001 !important;
    pointer-events: auto;
    border-inline-start: 1px solid var(--color-border-layout-h5yp20, #c6c6cd);
    box-shadow: var(--shadow-panel-toggle-44026b, -4px 0 24px rgba(0, 7, 22, 0.25));
  }

  .cs-app-panel-hidden .cs-app-nav-container,
  .cs-app-panel-hidden .cs-app-right-drawer {
    pointer-events: none !important;
    box-shadow: none !important;
    border-inline: none !important;
  }
}
</style>
