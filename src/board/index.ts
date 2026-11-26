// Official Vue 3 port of @cloudscape-design/board-components (Apache-2.0).
export { default as CsBoard } from './Board.vue'
export { default as CsBoardItem } from './BoardItem.vue'
export { default as CsItemsPalette } from './ItemsPalette.vue'

export { LayoutEngine } from './layout-engine/engine'
export type {
  CommittedMove,
  InsertCommand,
  LayoutShift,
  MoveCommand,
  ResizeCommand,
} from './layout-engine/interfaces'

export { Position } from './utils/position'
export {
  interpretItems,
  transformItems,
  createPlaceholdersLayout,
  getDefaultColumnSpan,
  getDefaultRowSpan,
  getMinColumnSpan,
  getMinRowSpan,
} from './utils/layout'

export type {
  BoardColumns,
  BoardDensity,
  BoardI18nStrings,
  BoardItemActions,
  BoardItemColumnOffset,
  BoardItemColumnSpan,
  BoardItemDefinition,
  BoardItemDefinitionBase,
  BoardItemI18nStrings,
  BoardItemsChangeDetail,
  BoardItemSizeDefinition,
  Direction,
  DndInsertState,
  DndOperationType,
  DndReorderState,
  DndResizeState,
  GridContext,
  GridLayout,
  GridLayoutItem,
  ItemId,
  ItemPlacement,
  ItemRemovedState,
  ItemsPaletteI18nStrings,
  ItemsPaletteItem,
  ItemsPaletteItemContext,
  Rect,
} from './interfaces'
