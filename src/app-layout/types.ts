export const TOOLS_DRAWER_ID = 'awsui-internal-tools'

export type AppLayoutContentType = 'default' | 'dashboard' | 'table' | 'cards' | 'form' | 'wizard'

export interface AppLayoutDrawerAriaLabels {
  drawerName: string
  closeButton?: string
  triggerButton?: string
  resizeHandle?: string
  resizeHandleTooltipText?: string
}

export interface AppLayoutDrawerTrigger {
  iconName?: string
  iconSvg?: string
}

export interface AppLayoutDrawer {
  id: string
  ariaLabels: AppLayoutDrawerAriaLabels
  trigger?: AppLayoutDrawerTrigger
  badge?: boolean
  resizable?: boolean
  defaultSize?: number
  minSize?: number
  maxSize?: number
  orderPriority?: number
}

export interface AppLayoutLabels {
  navigation?: string
  navigationToggle?: string
  navigationClose?: string
  tools?: string
  toolsToggle?: string
  toolsClose?: string
  drawers?: string
  drawersOverflow?: string
  drawersOverflowWithBadge?: string
}

export interface AppLayoutDrawerChangeDetail {
  activeDrawerId: string | null
}

export interface AppLayoutDrawerResizeDetail {
  id: string
  size: number
}
