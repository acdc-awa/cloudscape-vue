import type { ChartSeries } from '@acdc-awa/cloudscape-vue/chart'
import type { BoardItemDefinition, ItemsPaletteItem } from '@acdc-awa/cloudscape-vue/board'

export type WidgetKind = 'kpi' | 'traffic-line' | 'nodes-bar' | 'instances-table' | 'cluster-meta' | 'sla-gauge' | 'alerts-feed'

export interface DashboardWidgetData {
  kind: WidgetKind
  title: string
  description: string
}

export interface NodeInstanceRow {
  id: string
  name: string
  region: string
  status: 'online' | 'degraded' | 'offline'
  cpu: string
  connections: number
}

export interface NotificationFeedItem {
  id: string
  title: string
  detail: string
  time: string
  severity: 'blue' | 'green' | 'red'
  unread: boolean
}

export const INITIAL_BOARD_ITEMS: BoardItemDefinition<DashboardWidgetData>[] = [
  {
    id: 'kpi',
    columnSpan: 4,
    rowSpan: 2,
    definition: { minColumnSpan: 2, minRowSpan: 2, defaultColumnSpan: 4, defaultRowSpan: 2 },
    data: {
      kind: 'kpi',
      title: '集群实时概览',
      description: '显示核心吞吐、活跃会话、在线节点及 99.98% SLA 状态指标。',
    },
  },
  {
    id: 'traffic-line',
    columnSpan: 2,
    rowSpan: 3,
    definition: { minColumnSpan: 1, minRowSpan: 2, defaultColumnSpan: 2, defaultRowSpan: 3 },
    data: {
      kind: 'traffic-line',
      title: '入站/出站吞吐趋势 (Mbps)',
      description: '最近 7 个采样窗口的双向流量曲线与预警阈值。',
    },
  },
  {
    id: 'nodes-bar',
    columnSpan: 2,
    rowSpan: 3,
    definition: { minColumnSpan: 1, minRowSpan: 2, defaultColumnSpan: 2, defaultRowSpan: 3 },
    data: {
      kind: 'nodes-bar',
      title: '区域负载堆叠分布',
      description: '按地域统计已分配算力与峰值负载堆叠对比。',
    },
  },
  {
    id: 'instances-table',
    columnSpan: 2,
    rowSpan: 3,
    definition: { minColumnSpan: 2, minRowSpan: 2, defaultColumnSpan: 2, defaultRowSpan: 3 },
    data: {
      kind: 'instances-table',
      title: '核心节点状态清单',
      description: '各边缘节点健康度、CPU 占用与实时并发连接数。',
    },
  },
  {
    id: 'cluster-meta',
    columnSpan: 2,
    rowSpan: 3,
    definition: { minColumnSpan: 1, minRowSpan: 2, defaultColumnSpan: 2, defaultRowSpan: 3 },
    data: {
      kind: 'cluster-meta',
      title: '控制面元信息',
      description: '当前集群协议版本、配置快照摘要与健康检查摘要。',
    },
  },
]

export const ALL_WIDGET_CATALOG: ItemsPaletteItem<DashboardWidgetData>[] = [
  ...INITIAL_BOARD_ITEMS.map((item) => ({
    id: item.id,
    definition: item.definition ?? { defaultColumnSpan: 2, defaultRowSpan: 2, minColumnSpan: 1, minRowSpan: 2 },
    data: item.data,
  })),
  {
    id: 'sla-gauge',
    definition: { defaultColumnSpan: 2, defaultRowSpan: 2, minColumnSpan: 1, minRowSpan: 2 },
    data: {
      kind: 'sla-gauge',
      title: 'SLA 可用性与延迟分布',
      description: '展示 P50 / P95 / P99 响应时延与服务等级达成情况。',
    },
  },
  {
    id: 'alerts-feed',
    definition: { defaultColumnSpan: 2, defaultRowSpan: 2, minColumnSpan: 1, minRowSpan: 2 },
    data: {
      kind: 'alerts-feed',
      title: '近期自动化变更记录',
      description: '最新证书轮换、配置热下发与限流触发审计事件。',
    },
  },
]

export const TRAFFIC_LINE_SERIES: Extract<ChartSeries, { type: 'line' | 'threshold' }>[] = [
  {
    type: 'line',
    title: '入站流量',
    data: [
      { x: '10:00', y: 420 },
      { x: '10:15', y: 510 },
      { x: '10:30', y: 485 },
      { x: '10:45', y: 630 },
      { x: '11:00', y: 590 },
      { x: '11:15', y: 740 },
      { x: '11:30', y: 710 },
    ],
  },
  {
    type: 'line',
    title: '出站流量',
    data: [
      { x: '10:00', y: 310 },
      { x: '10:15', y: 390 },
      { x: '10:30', y: 365 },
      { x: '10:45', y: 495 },
      { x: '11:00', y: 470 },
      { x: '11:15', y: 580 },
      { x: '11:30', y: 550 },
    ],
  },
  {
    type: 'threshold',
    title: 'SLA 基线阈值',
    y: 650,
  },
]

export const REGIONAL_BAR_SERIES: Extract<ChartSeries, { type: 'bar' | 'threshold' }>[] = [
  {
    type: 'bar',
    title: '日常负载',
    data: [
      { x: '东京', y: 48 },
      { x: '新加坡', y: 62 },
      { x: '法兰克福', y: 41 },
      { x: '圣何塞', y: 55 },
    ],
  },
  {
    type: 'bar',
    title: '突发缓冲',
    data: [
      { x: '东京', y: 18 },
      { x: '新加坡', y: 24 },
      { x: '法兰克福', y: 15 },
      { x: '圣何塞', y: 19 },
    ],
  },
  {
    type: 'threshold',
    title: '扩容水位线',
    y: 80,
  },
]

export const NODE_INSTANCES: NodeInstanceRow[] = [
  { id: 'edge-tyo-01', name: 'tyo-edge-01', region: 'ap-northeast-1', status: 'online', cpu: '34%', connections: 1284 },
  { id: 'edge-sin-02', name: 'sin-edge-02', region: 'ap-southeast-1', status: 'degraded', cpu: '81%', connections: 2410 },
  { id: 'edge-fra-01', name: 'fra-edge-01', region: 'eu-central-1', status: 'online', cpu: '27%', connections: 865 },
  { id: 'edge-sjc-03', name: 'sjc-edge-03', region: 'us-west-1', status: 'offline', cpu: '0%', connections: 0 },
]

export const INITIAL_NOTIFICATIONS: NotificationFeedItem[] = [
  {
    id: 'n-1',
    title: '配置快照已同步',
    detail: 'v26.11.9 模板配置已完成 4/4 在线节点双哈希校对。',
    time: '2 分钟前',
    severity: 'green',
    unread: true,
  },
  {
    id: 'n-2',
    title: 'sin-edge-02 CPU 超过 80%',
    detail: '建议将该区域负载均衡权重从 100 临时下调至 75。',
    time: '9 分钟前',
    severity: 'red',
    unread: true,
  },
  {
    id: 'n-3',
    title: 'Board 引擎迁移就绪',
    detail: '当前面板已启用官方四态路径缓存布局求解器与 3 态占位格。',
    time: '1 小时前',
    severity: 'blue',
    unread: false,
  },
]
