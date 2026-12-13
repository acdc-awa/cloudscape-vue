<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  CsAlert,
  CsAppLayout,
  CsBadge,
  CsBox,
  CsBreadcrumbGroup,
  CsButton,
  CsButtonDropdown,
  CsColumnLayout,
  CsContainer,
  CsDrawer,
  CsHeader,
  CsKeyValuePairs,
  CsMessageBoxHost,
  CsSideNavigation,
  CsSpaceBetween,
  CsStatusIndicator,
  CsTable,
  CsToastHost,
  CsTopNavigation,
  toast,
  type AppLayoutDrawer,
  type SideNavigationItem,
  type TableColumn,
  type TopNavigationUtility,
} from '@acdc-awa/cloudscape-vue'
import {
  CsBoard,
  CsBoardItem,
  CsItemsPalette,
  type BoardItemDefinition,
  type BoardItemsChangeDetail,
  type ItemsPaletteItem,
} from '@acdc-awa/cloudscape-vue/board'
import { CsBarChart, CsLineChart } from '@acdc-awa/cloudscape-vue/chart'
import ComponentsKitchenSink from './components/ComponentsKitchenSink.vue'
import {
  ALL_WIDGET_CATALOG,
  INITIAL_BOARD_ITEMS,
  INITIAL_NOTIFICATIONS,
  NODE_INSTANCES,
  REGIONAL_BAR_SERIES,
  TRAFFIC_LINE_SERIES,
  type DashboardWidgetData,
} from './data/demoData'

type DemoPage = 'board' | 'components'

const activePage = ref<DemoPage>('board')
const darkMode = ref(false)
const compactMode = ref(false)
const navigationOpen = ref(true)
const activeDrawerId = ref<string | null>(null)
const toolsOpen = ref(false)
const legacyDrawerOpen = ref(false)
const introNoticeVisible = ref(true)

const cloneInitialItems = () => INITIAL_BOARD_ITEMS.map((item) => ({ ...item, columnOffset: item.columnOffset ? { ...item.columnOffset } : undefined }))
const boardItems = ref<BoardItemDefinition<DashboardWidgetData>[]>(cloneInitialItems())
const notifications = ref(INITIAL_NOTIFICATIONS.map((item) => ({ ...item })))

const unreadCount = computed(() => notifications.value.filter((n) => n.unread).length)

const availablePaletteItems = computed<ItemsPaletteItem<DashboardWidgetData>[]>(() => {
  const placedIds = new Set(boardItems.value.map((item) => item.id))
  return ALL_WIDGET_CATALOG.filter((item) => !placedIds.has(item.id))
})

const drawers = computed<AppLayoutDrawer[]>(() => [
  {
    id: 'add-widget',
    trigger: { iconName: 'add-plus' },
    resizable: true,
    defaultSize: 340,
    badge: availablePaletteItems.value.length > 0,
    ariaLabels: {
      drawerName: '组件调色板',
      triggerButton: '打开组件调色板',
      closeButton: '关闭组件调色板',
      resizeHandle: '调整调色板宽度',
    },
  },
  {
    id: 'notifications',
    trigger: { iconName: 'notification' },
    resizable: true,
    defaultSize: 340,
    badge: unreadCount.value > 0,
    ariaLabels: {
      drawerName: '系统通知中心',
      triggerButton: '打开系统通知中心',
      closeButton: '关闭系统通知中心',
      resizeHandle: '调整通知抽屉宽度',
    },
  },
])

function toggleDarkMode() {
  darkMode.value = !darkMode.value
  document.body.classList.toggle('awsui-dark-mode', darkMode.value)
}

function toggleCompactMode() {
  compactMode.value = !compactMode.value
  document.body.classList.toggle('awsui-compact-mode', compactMode.value)
}

onBeforeUnmount(() => {
  document.body.classList.remove('awsui-dark-mode', 'awsui-compact-mode')
})

const topUtilities = computed<TopNavigationUtility[]>(() => [
  {
    type: 'button',
    text: darkMode.value ? '浅色主题' : '深色主题',
    iconName: 'light-dark',
    onClick: toggleDarkMode,
  },
  {
    type: 'button',
    text: compactMode.value ? '标准密度' : '紧凑密度',
    iconName: 'view-full',
    onClick: toggleCompactMode,
  },
  {
    type: 'button',
    text: 'Legacy Docked Drawer',
    iconName: 'side-bar',
    onClick: () => {
      legacyDrawerOpen.value = !legacyDrawerOpen.value
    },
  },
])

const sideNavItems = computed<SideNavigationItem[]>(() => [
  {
    type: 'section',
    text: '核心能力验证',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'Dashboard Board 看板', href: '#board', icon: 'grid-view' },
      { type: 'link', text: '基础组件 & 图表', href: '#components', icon: 'list-view' },
    ],
  },
  { type: 'divider' },
  {
    type: 'section',
    text: '快捷抽屉',
    defaultExpanded: true,
    items: [
      {
        type: 'link',
        text: `组件调色板 (${availablePaletteItems.value.length})`,
        href: '#open-palette',
        icon: 'add-plus',
      },
      {
        type: 'link',
        text: unreadCount.value > 0 ? `系统通知 (${unreadCount.value})` : '系统通知',
        href: '#open-notifications',
        icon: 'notification',
      },
      {
        type: 'link',
        text: '帮助与快捷键',
        href: '#open-tools',
        icon: 'status-info',
      },
      {
        type: 'link',
        text: 'Legacy Docked Drawer',
        href: '#open-legacy-drawer',
        icon: 'side-bar',
      },
    ],
  },
])

const breadcrumbs = computed(() => [
  { text: 'Cloudscape Vue', href: '#board' },
  { text: activePage.value === 'board' ? 'Dashboard Board' : '基础组件总览' },
])

const instanceColumns: TableColumn[] = [
  { id: 'name', header: '节点', key: 'name' },
  { id: 'status', header: '状态' },
  { id: 'cpu', header: 'CPU', key: 'cpu', align: 'end' },
  { id: 'connections', header: '连接', key: 'connections', align: 'end' },
]

function onNavFollow(detail: { href: string }, event: MouseEvent) {
  event.preventDefault()
  if (detail.href === '#board') activePage.value = 'board'
  else if (detail.href === '#components') activePage.value = 'components'
  else if (detail.href === '#open-palette') {
    activePage.value = 'board'
    activeDrawerId.value = 'add-widget'
  } else if (detail.href === '#open-notifications') {
    activeDrawerId.value = 'notifications'
  } else if (detail.href === '#open-tools') {
    toolsOpen.value = true
  } else if (detail.href === '#open-legacy-drawer') {
    legacyDrawerOpen.value = !legacyDrawerOpen.value
  }
}

function onBoardItemsChange(detail: BoardItemsChangeDetail<DashboardWidgetData>) {
  boardItems.value = [...detail.items]
  if (detail.addedItem) {
    toast.success(`已添加「${detail.addedItem.data.title}」到看板`)
  } else if (detail.removedItem) {
    toast.info(`已移除「${detail.removedItem.data.title}」，可从右侧调色板重新拖回`)
  }
}

function resetBoardLayout() {
  boardItems.value = cloneInitialItems()
  toast.success('已恢复默认 4 列看板布局')
}

function markAllNotificationsRead() {
  notifications.value = notifications.value.map((n) => ({ ...n, unread: false }))
}
</script>

<template>
  <div class="playground-shell">
    <CsTopNavigation
      sticky
      :identity="{ title: '@acdc-awa/cloudscape-vue Playground', href: '#board', mark: 'C' }"
      :utilities="topUtilities"
      @identity-follow="activePage = 'board'"
    />

    <CsAppLayout
      :header-height="57"
      v-model:navigation-open="navigationOpen"
      v-model:active-drawer-id="activeDrawerId"
      v-model:tools-open="toolsOpen"
      :drawers="drawers"
      :content-type="activePage === 'board' ? 'dashboard' : 'default'"
    >
      <template #navigation>
        <CsSideNavigation
          :header="{ text: 'Playground', href: '#board' }"
          :items="sideNavItems"
          :active-href="activePage === 'board' ? '#board' : '#components'"
          @follow="onNavFollow"
        />
      </template>

      <template #breadcrumbs>
        <CsBreadcrumbGroup
          :items="breadcrumbs"
          @follow="() => { activePage = 'board' }"
        />
      </template>

      <template #notifications>
        <CsAlert
          v-if="introNoticeVisible"
          type="info"
          header="Visual Refresh Toolbar + 官方 Board 1:1 移植验证台"
          dismissible
          @dismiss="introNoticeVisible = false"
        >
          拖动卡片左上角手柄可重排并观察三态蓝框占位格；拖动右下角调整大小；打开右侧「+」抽屉可直接把卡片拖入看板，或用 Space / 方向键完成无障碍键盘拖拽。
        </CsAlert>
      </template>

      <template #content-header>
        <CsHeader
          variant="h1"
          :description="
            activePage === 'board'
              ? '由 LayoutEngine + DragAndDropController + BoardPlaceholder 驱动，支持 4/2/1 列响应式重构。'
              : '验证主题 Tokens、表单校验、弹窗滚动锁栈、表格及 SVG 图表子包。'
          "
        >
          {{ activePage === 'board' ? '多维运维监控看板' : '核心组件与图表总览' }}
          <template #actions>
            <CsSpaceBetween direction="horizontal" size="xs">
              <CsButton
                v-if="activePage === 'board'"
                icon-name="add-plus"
                @click="activeDrawerId = activeDrawerId === 'add-widget' ? null : 'add-widget'"
              >
                添加组件 ({{ availablePaletteItems.length }})
              </CsButton>
              <CsButton
                v-if="activePage === 'board'"
                icon-name="refresh"
                @click="resetBoardLayout"
              >
                重置布局
              </CsButton>
              <CsButton
                variant="primary"
                @click="activePage = activePage === 'board' ? 'components' : 'board'"
              >
                {{ activePage === 'board' ? '查看组件库 Kitchen Sink' : '返回看板示例' }}
              </CsButton>
            </CsSpaceBetween>
          </template>
        </CsHeader>
      </template>

      <template #default>
        <CsBoard
          v-if="activePage === 'board'"
          :items="boardItems"
          :density="compactMode ? 'compact' : 'comfortable'"
          @items-change="onBoardItemsChange"
        >
          <template #item="{ item, actions }">
            <CsBoardItem
              :item-id="item.id"
              :disable-content-paddings="item.data.kind === 'instances-table'"
            >
              <template #header>
                <CsHeader variant="h2" :description="item.data.description">
                  {{ item.data.title }}
                </CsHeader>
              </template>

              <template #settings>
                <CsButtonDropdown
                  variant="icon"
                  icon-name="ellipsis"
                  aria-label="组件操作"
                  :items="[{ id: 'remove', text: '从看板移除', danger: true }]"
                  @item-click="actions.removeItem()"
                />
              </template>

              <template v-if="item.data.kind === 'kpi'">
                <CsColumnLayout :columns="4" variant="text-grid">
                  <div>
                    <CsBox variant="awsui-key-label">实时总吞吐</CsBox>
                    <CsBox variant="awsui-value-large">1.26 Gbps</CsBox>
                  </div>
                  <div>
                    <CsBox variant="awsui-key-label">活跃会话</CsBox>
                    <CsBox variant="awsui-value-large">4,559</CsBox>
                  </div>
                  <div>
                    <CsBox variant="awsui-key-label">在线节点</CsBox>
                    <CsBox variant="awsui-value-large">3 / 4</CsBox>
                  </div>
                  <div>
                    <CsBox variant="awsui-key-label">系统健康态</CsBox>
                    <CsStatusIndicator type="success" text="99.98% SLA" />
                  </div>
                </CsColumnLayout>
              </template>

              <template v-else-if="item.data.kind === 'traffic-line'">
                <CsLineChart
                  :series="TRAFFIC_LINE_SERIES"
                  fit-height
                  x-title="采样窗口"
                  y-title="Mbps"
                />
              </template>

              <template v-else-if="item.data.kind === 'nodes-bar'">
                <CsBarChart
                  :series="REGIONAL_BAR_SERIES"
                  fit-height
                  stacked-bars
                  x-title="部署地域"
                  y-title="负载 (%)"
                />
              </template>

              <template v-else-if="item.data.kind === 'instances-table'">
                <CsTable
                  :items="NODE_INSTANCES"
                  :columns="instanceColumns"
                  track-by="id"
                  row-density="compact"
                  variant="embedded"
                  striped-rows
                >
                  <template #cell-status="{ item: row }">
                    <CsStatusIndicator
                      :type="row.status"
                      :text="row.status === 'online' ? '在线' : row.status === 'degraded' ? '高负载' : '离线'"
                    />
                  </template>
                </CsTable>
              </template>

              <template v-else-if="item.data.kind === 'cluster-meta'">
                <CsKeyValuePairs
                  :columns="2"
                  :items="[
                    { label: '协议栈', value: 'VLESS + Hysteria2' },
                    { label: '核心版本', value: 'v26.11.9' },
                    { label: '配置摘要', value: 'sha256:94e1…a71c' },
                    { label: '节点通道', value: 'WSS Dual-Hash' },
                  ]"
                />
              </template>

              <template v-else-if="item.data.kind === 'sla-gauge'">
                <CsKeyValuePairs
                  :columns="2"
                  :items="[
                    { label: 'P50 建连耗时', value: '14 ms' },
                    { label: 'P95 建连耗时', value: '38 ms' },
                    { label: 'P99 建连耗时', value: '62 ms' },
                    { label: '丢包率', value: '0.02%' },
                  ]"
                />
              </template>

              <template v-else>
                <CsSpaceBetween size="xs">
                  <CsStatusIndicator type="success" text="ACME 通配符证书已自动续期" />
                  <CsStatusIndicator type="info" text="ap-southeast-1 权重调优完成" />
                  <CsStatusIndicator type="warning" text="sin-edge-02 触发 80% CPU 预警" />
                </CsSpaceBetween>
              </template>
            </CsBoardItem>
          </template>

          <template #empty>
            <CsSpaceBetween size="m" align-items="center">
              <CsBox text-align="center" color="text-body-secondary">
                当前看板没有任何组件，请从右侧「组件调色板」拖入，或点击恢复默认布局。
              </CsBox>
              <CsButton variant="primary" @click="resetBoardLayout">恢复默认看板</CsButton>
            </CsSpaceBetween>
          </template>
        </CsBoard>

        <ComponentsKitchenSink v-else />

        <!-- 验证页内 <CsDrawer mode="docked"> 与右侧 :drawers 的互斥接管 -->
        <CsDrawer
          v-model:visible="legacyDrawerOpen"
          mode="docked"
          header="Legacy Docked Drawer"
          :size="360"
          @close="legacyDrawerOpen = false"
        >
          <CsSpaceBetween size="m">
            <CsAlert type="success" header="DrawerHost 互斥机制生效中">
              打开页面级 <code>&lt;CsDrawer mode="docked"&gt;</code> 时，AppLayout 会自动收起当前激活的右侧
              <code>:drawers</code>；反之打开右侧 <code>:drawers</code> 或 <code>#tools</code> 时，也会自动关闭本抽屉。
            </CsAlert>
            <CsButton @click="activeDrawerId = 'add-widget'">
              切换到右侧组件调色板 (观察互斥)
            </CsButton>
          </CsSpaceBetween>
        </CsDrawer>
      </template>

      <template #drawer-add-widget>
        <div class="playground-drawer-body">
          <CsSpaceBetween size="m">
            <CsHeader variant="h2" :description="`可拖入或用空格+方向键插入（剩余 ${availablePaletteItems.length} 项）`">
              组件调色板
            </CsHeader>

            <CsBox v-if="availablePaletteItems.length === 0" color="text-body-secondary">
              全部预设组件均已在看板中。你可以通过看板卡片右上角菜单移除任意组件后再重新拖入。
            </CsBox>

            <CsItemsPalette v-else :items="availablePaletteItems" :columns="1">
              <template #item="{ item, showPreview }">
                <CsBoardItem :item-id="item.id">
                  <template #header>
                    <CsHeader variant="h3">{{ item.data.title }}</CsHeader>
                  </template>
                  <CsSpaceBetween size="xs">
                    <CsBox color="text-body-secondary" font-size="body-s">
                      {{ item.data.description }}
                    </CsBox>
                    <CsBadge :color="showPreview ? 'blue' : 'grey'">
                      {{
                        showPreview
                          ? '释放即可插入看板'
                          : `默认 ${item.definition?.defaultColumnSpan ?? 2}×${item.definition?.defaultRowSpan ?? 2}`
                      }}
                    </CsBadge>
                  </CsSpaceBetween>
                </CsBoardItem>
              </template>
            </CsItemsPalette>
          </CsSpaceBetween>
        </div>
      </template>

      <template #drawer-notifications>
        <div class="playground-drawer-body">
          <CsSpaceBetween size="m">
            <CsHeader variant="h2">
              系统通知
              <template #actions>
                <CsButton v-if="unreadCount > 0" variant="link" @click="markAllNotificationsRead">
                  全部标为已读
                </CsButton>
              </template>
            </CsHeader>

            <CsContainer v-for="notice in notifications" :key="notice.id">
              <CsSpaceBetween size="xs">
                <CsSpaceBetween direction="horizontal" size="xs" align-items="center">
                  <CsBadge :color="notice.severity">{{ notice.unread ? '未读' : '已读' }}</CsBadge>
                  <CsBox font-weight="bold">{{ notice.title }}</CsBox>
                </CsSpaceBetween>
                <CsBox color="text-body-secondary" font-size="body-s">{{ notice.detail }}</CsBox>
                <CsBox color="text-status-inactive" font-size="body-s">{{ notice.time }}</CsBox>
              </CsSpaceBetween>
            </CsContainer>
          </CsSpaceBetween>
        </div>
      </template>

      <template #tools>
        <div class="playground-drawer-body">
          <CsSpaceBetween size="m">
            <CsHeader variant="h2" description="向后兼容 #tools 插槽自动并入工具栏">
              帮助与快捷键说明
            </CsHeader>
            <CsKeyValuePairs
              :columns="1"
              :items="[
                { label: '拿起 / 放下组件', value: '聚焦左上角手柄后按 Space 或 Enter' },
                { label: '移动 / 调整大小', value: '使用方向键 ← ↑ ↓ → 逐格推进' },
                { label: '取消当前拖拽', value: '按 Escape 键恢复原布局' },
                { label: '调整右侧抽屉宽度', value: '拖动抽屉左边缘手柄或用 ←/→ 键微调' },
              ]"
            />
          </CsSpaceBetween>
        </div>
      </template>
    </CsAppLayout>

    <CsToastHost />
    <CsMessageBoxHost />
  </div>
</template>

<style scoped>
.playground-shell {
  min-height: 100vh;
}

.playground-drawer-body {
  padding: 20px;
}
</style>
