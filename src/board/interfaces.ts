// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import type { ComputedRef, InjectionKey, Ref } from 'vue'
import type { LayoutEngine } from './layout-engine/engine'
import type { LayoutShift } from './layout-engine/interfaces'
import type { Position } from './utils/position'

export type ItemId = string
export type DataFallbackType = Record<string, unknown>
export type BoardColumns = 1 | 2 | 4 | 6
export type BoardDensity = 'comfortable' | 'compact'
export type Direction = 'up' | 'right' | 'down' | 'left'
export type DndOperationType = 'reorder' | 'resize' | 'insert'
export type Operation = 'reorder' | 'resize' | 'insert'
export type InteractionType = 'pointer' | 'keyboard'
export type HandleOperation = 'drag' | 'resize'
export type HandleActiveState = null | 'pointer' | 'uap'

export type UapDirection = 'inline-start' | 'inline-end' | 'block-start' | 'block-end'

export interface BoardItemColumnSpan {
  [columns: number]: number
}

export interface BoardItemSizeDefinition {
  minRowSpan?: number
  minColumnSpan?: number
  defaultRowSpan?: number
  defaultColumnSpan?: number
  defaultColumnSpanByColumns?: BoardItemColumnSpan
}

export interface BoardItemColumnOffset {
  [columns: number]: number
}

export interface BoardItemDefinitionBase<D = DataFallbackType> {
  id: ItemId
  data: D
  definition?: BoardItemSizeDefinition
}

export interface BoardItemDefinition<D = DataFallbackType> extends BoardItemDefinitionBase<D> {
  columnOffset?: BoardItemColumnOffset
  columnSpanByColumns?: BoardItemColumnSpan
  rowSpan?: number
  columnSpan?: number
}

export interface ItemsPaletteItem<D = DataFallbackType> extends BoardItemDefinitionBase<D> {}

export interface ItemsPaletteItemContext {
  showPreview: boolean
}

export interface BoardItemActions {
  removeItem(): void
}

export interface BoardItemsChangeDetail<D = DataFallbackType> {
  items: readonly BoardItemDefinition<D>[]
  movedItem?: BoardItemDefinition<D>
  resizedItem?: BoardItemDefinition<D>
  addedItem?: BoardItemDefinition<D>
  removedItem?: BoardItemDefinition<D>
}

export interface ItemPlacement {
  x: number
  y: number
  width: number
  height: number
}

export interface DndReorderState<D> {
  item: BoardItemDefinition<D>
  placement: ItemPlacement
  direction: 'horizontal' | 'vertical'
  conflicts: readonly BoardItemDefinition<D>[]
  disturbed: readonly BoardItemDefinition<D>[]
}

export interface DndInsertState<D> {
  item: BoardItemDefinition<D>
  placement: ItemPlacement
  conflicts: readonly BoardItemDefinition<D>[]
  disturbed: readonly BoardItemDefinition<D>[]
}

export interface DndResizeState<D> {
  item: BoardItemDefinition<D>
  placement: ItemPlacement
  direction: 'horizontal' | 'vertical'
  isMinimalColumnsReached: boolean
  isMinimalRowsReached: boolean
  conflicts: readonly BoardItemDefinition<D>[]
  disturbed: readonly BoardItemDefinition<D>[]
}

export interface ItemRemovedState<D> {
  item: BoardItemDefinition<D>
  disturbed: readonly BoardItemDefinition<D>[]
}

export interface BoardI18nStrings<D = DataFallbackType> {
  liveAnnouncementDndStarted: (operationType: DndOperationType) => string
  liveAnnouncementDndItemReordered: (operation: DndReorderState<D>) => string
  liveAnnouncementDndItemResized: (operation: DndResizeState<D>) => string
  liveAnnouncementDndItemInserted: (operation: DndInsertState<D>) => string
  liveAnnouncementDndCommitted: (operationType: DndOperationType) => string
  liveAnnouncementDndDiscarded: (operationType: DndOperationType) => string
  liveAnnouncementItemRemoved: (operation: ItemRemovedState<D>) => string
  navigationAriaLabel?: string
  navigationAriaDescription?: string
  navigationItemAriaLabel?: (item: null | BoardItemDefinition<D>) => string
}

export interface BoardItemI18nStrings {
  dragHandleAriaLabel?: string
  dragHandleAriaDescription?: string
  dragHandleTooltipText?: string
  resizeHandleAriaLabel?: string
  resizeHandleAriaDescription?: string
  resizeHandleTooltipText?: string
}

export interface ItemsPaletteI18nStrings<D = DataFallbackType> {
  liveAnnouncementDndStarted: string
  liveAnnouncementDndDiscarded: string
  navigationAriaLabel?: string
  navigationAriaDescription?: string
  navigationItemAriaLabel?: (item: ItemsPaletteItem<D>) => string
}

export interface GridLayoutItem {
  id: ItemId
  width: number
  height: number
  x: number
  y: number
}

export interface GridLayout {
  items: readonly GridLayoutItem[]
  columns: number
  rows: number
}

export interface GridContext {
  getWidth: (colspan: number) => number
  getHeight: (rowspan: number) => number
  getColOffset: (x: number) => number
  getRowOffset: (y: number) => number
}

export interface Rect {
  left: number
  right: number
  top: number
  bottom: number
}

export type Transform = TransformMove | TransformRemove
export interface TransformMove {
  type: 'move'
  x: number
  y: number
  width: number
  height: number
}
export interface TransformRemove {
  type: 'remove'
}

export interface BoardTransition<D> {
  operation: Operation
  interactionType: InteractionType
  boardId: string
  itemsLayout: GridLayout
  layoutEngine: LayoutEngine
  insertionDirection: null | Direction
  draggableItem: BoardItemDefinitionBase<D>
  draggableRect: Rect
  acquiredItem: null | BoardItemDefinitionBase<D>
  collisionIds: Set<ItemId>
  layoutShift: null | LayoutShift
  path: readonly Position[]
}

export interface RemoveTransition<D> {
  items: readonly BoardItemDefinition<D>[]
  removedItem: BoardItemDefinitionBase<D>
  layoutShift: LayoutShift
}

export type TransitionAnnouncement =
  | { type: 'dnd-started'; item: BoardItemDefinitionBase<unknown>; operation: Operation }
  | {
      type: 'dnd-action'
      item: BoardItemDefinitionBase<unknown>
      operation: Operation
      placement: Omit<GridLayoutItem, 'id'>
      direction: null | Direction
      conflicts: Set<ItemId>
      disturbed: Set<ItemId>
    }
  | { type: 'dnd-committed'; item: BoardItemDefinitionBase<unknown>; operation: Operation }
  | { type: 'dnd-discarded'; item: BoardItemDefinitionBase<unknown>; operation: Operation }
  | { type: 'item-removed'; item: BoardItemDefinitionBase<unknown>; disturbed: Set<ItemId> }

export interface BoardItemContextValue {
  isActive: Ref<boolean> | ComputedRef<boolean>
  isDragActive: Ref<boolean>
  isHidden: Ref<boolean>
  dragHandle: {
    registerElement: (el: HTMLElement | null) => void
    onPointerDown: (event: PointerEvent) => void
    onKeyDown: (event: KeyboardEvent) => void
    activeState: ComputedRef<HandleActiveState>
    onDirectionClick: (direction: Direction, operation: HandleOperation) => void
    initialShowButtons: ComputedRef<boolean>
  }
  resizeHandle: ComputedRef<null | {
    onPointerDown: (event: PointerEvent) => void
    onKeyDown: (event: KeyboardEvent) => void
    activeState: HandleActiveState
    onDirectionClick: (direction: Direction, operation: HandleOperation) => void
  }>
}

export const BOARD_ITEM_CONTEXT_KEY: InjectionKey<BoardItemContextValue> = Symbol('cs-board-item-context')
