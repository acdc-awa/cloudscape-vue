// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import type {
  BoardI18nStrings,
  BoardItemDefinition,
  BoardItemI18nStrings,
  BoardTransition,
  Direction,
  DndOperationType,
  ItemId,
  ItemsPaletteI18nStrings,
  TransitionAnnouncement,
} from '../interfaces'
import { getMinColumnSpan, getMinRowSpan } from './layout'

export const DEFAULT_BOARD_I18N_STRINGS: BoardI18nStrings<any> = {
  liveAnnouncementDndStarted: (op) =>
    op === 'reorder' ? '开始拖拽排序' : op === 'resize' ? '开始调整大小' : '开始插入组件',
  liveAnnouncementDndItemReordered: ({ placement }) => `已移动到第 ${placement.x + 1} 列，第 ${placement.y + 1} 行`,
  liveAnnouncementDndItemResized: ({ placement }) => `已调整为 ${placement.width} 列 × ${placement.height} 行`,
  liveAnnouncementDndItemInserted: ({ placement }) => `已插入到第 ${placement.x + 1} 列，第 ${placement.y + 1} 行`,
  liveAnnouncementDndCommitted: () => '布局已保存',
  liveAnnouncementDndDiscarded: () => '操作已取消',
  liveAnnouncementItemRemoved: () => '已移除组件',
  navigationAriaLabel: '看板导航',
  navigationItemAriaLabel: (item) => (item ? `组件 ${item.id}` : ''),
}

export const DEFAULT_BOARD_ITEM_I18N_STRINGS: Required<BoardItemI18nStrings> = {
  dragHandleAriaLabel: '拖拽手柄',
  dragHandleAriaDescription: '按空格键或回车键激活键盘拖拽，按方向键移动，再次按空格键确认或按 Esc 取消',
  dragHandleTooltipText: '拖拽或按方向键移动',
  resizeHandleAriaLabel: '调整大小手柄',
  resizeHandleAriaDescription: '按空格键或回车键激活键盘缩放，按方向键调整大小，再次按空格键确认或按 Esc 取消',
  resizeHandleTooltipText: '拖拽调整大小',
}

export const DEFAULT_ITEMS_PALETTE_I18N_STRINGS: ItemsPaletteI18nStrings<any> = {
  liveAnnouncementDndStarted: '开始从组件库拖入',
  liveAnnouncementDndDiscarded: '已取消拖入组件',
  navigationAriaLabel: '组件库导航',
  navigationItemAriaLabel: (item) => `可添加组件 ${item.id}`,
}

export function createOperationAnnouncement<D>(
  transition: BoardTransition<D>,
  direction: null | Direction
) {
  const { operation, layoutShift, itemsLayout } = transition
  const targetItem = itemsLayout.items.find((it) => it.id === transition.draggableItem.id) ?? null

  if (!layoutShift) {
    return null
  }

  const firstMove = layoutShift.moves[0]
  const targetId = firstMove?.itemId ?? targetItem?.id
  if (!targetId) {
    return null
  }

  const itemMoves = layoutShift.moves.filter((m) => m.itemId === targetId)
  const lastItemMove = itemMoves[itemMoves.length - 1]
  const placement = lastItemMove ?? targetItem
  if (!placement) {
    return null
  }

  const conflicts = new Set(layoutShift.conflicts)
  const disturbed = new Set(layoutShift.moves.map((move) => move.itemId))
  disturbed.delete(targetId)

  return {
    type: 'dnd-action' as const,
    item: transition.draggableItem,
    operation,
    placement: {
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
    },
    direction,
    conflicts,
    disturbed,
  }
}

export function announcementToString<D>(
  announcement: TransitionAnnouncement | null,
  items: readonly BoardItemDefinition<D>[],
  i18nStrings: BoardI18nStrings<D>,
  columns: number
): string {
  if (!announcement) {
    return ''
  }
  const item = announcement.item as BoardItemDefinition<D>
  const toItem = (id: ItemId) => items.find((it) => it?.id === id)!
  const formatDirection = (dir: null | Direction): 'horizontal' | 'vertical' =>
    dir === 'left' || dir === 'right' ? 'horizontal' : 'vertical'

  switch (announcement.type) {
    case 'dnd-started':
      return i18nStrings.liveAnnouncementDndStarted(announcement.operation as DndOperationType)
    case 'dnd-action': {
      const placement = announcement.placement
      const direction = formatDirection(announcement.direction)
      const conflicts = [...announcement.conflicts].map(toItem).filter(Boolean)
      const disturbed = [...announcement.disturbed].map(toItem).filter(Boolean)

      switch (announcement.operation) {
        case 'reorder':
          return i18nStrings.liveAnnouncementDndItemReordered({
            item,
            placement,
            direction,
            conflicts,
            disturbed,
          })
        case 'resize':
          return i18nStrings.liveAnnouncementDndItemResized({
            item,
            placement,
            direction,
            isMinimalColumnsReached: placement.width === getMinColumnSpan(item, columns),
            isMinimalRowsReached: placement.height === getMinRowSpan(item),
            conflicts,
            disturbed,
          })
        case 'insert':
          return i18nStrings.liveAnnouncementDndItemInserted({
            item,
            placement,
            conflicts,
            disturbed,
          })
      }
      return ''
    }
    case 'dnd-committed':
      return i18nStrings.liveAnnouncementDndCommitted(announcement.operation as DndOperationType)
    case 'dnd-discarded':
      return i18nStrings.liveAnnouncementDndDiscarded(announcement.operation as DndOperationType)
    case 'item-removed':
      return i18nStrings.liveAnnouncementItemRemoved({
        item,
        disturbed: [...announcement.disturbed].map(toItem).filter(Boolean),
      })
  }
}
