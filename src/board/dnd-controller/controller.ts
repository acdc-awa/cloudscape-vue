// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import { onBeforeUnmount, watchEffect, type Ref } from 'vue'
import type { BoardItemDefinitionBase, ItemId, Rect } from '../interfaces'
import { Coordinates } from '../utils/coordinates'
import { EventEmitter } from './event-emitter'
import { getHoveredDroppables } from './get-hovered-droppables'

type Item = BoardItemDefinitionBase<any>

export type Operation = 'reorder' | 'resize' | 'insert'
export type InteractionType = 'pointer' | 'keyboard'

export interface DropTargetContext {
  scale: (item: Item, size?: { width: number; height: number }) => { width: number; height: number }
}

export interface DragAndDropData {
  operation: Operation
  interactionType: InteractionType
  draggableItem: Item
  collisionRect: Rect
  positionOffset: Coordinates
  coordinates: Coordinates
  collisionIds: ItemId[]
  dropTarget: null | DropTargetContext
}

export interface Droppable {
  element: HTMLElement
  context: DropTargetContext
}

export interface AcquireData {
  droppableId: ItemId
  draggableItem: Item
  renderAcquiredItem: () => unknown
}

export interface DragAndDropEvents {
  start: (data: DragAndDropData) => void
  update: (data: DragAndDropData) => void
  submit: () => void
  discard: () => void
  acquire: (data: AcquireData) => void
}

interface Transition {
  operation: Operation
  interactionType: InteractionType
  draggableItem: Item
  getCollisionRect: (operation: Operation, coordinates: Coordinates, dropTarget: null | DropTargetContext) => Rect
  startCoordinates: Coordinates
}

export class DragAndDropController extends EventEmitter<DragAndDropEvents> {
  private droppables = new Map<ItemId, Droppable>()
  private transition: null | Transition = null

  public start(transition: Transition) {
    if (this.transition) {
      this.emit('discard')
      this.transition = null
    }
    this.transition = { ...transition }
    this.emit('start', this.getDragAndDropData(transition, transition.startCoordinates))
  }

  public update(coordinates: Coordinates) {
    if (this.transition) {
      this.emit('update', this.getDragAndDropData(this.transition, coordinates))
    }
  }

  public submit() {
    if (!this.transition) {
      return
    }
    this.emit('submit')
    this.transition = null
  }

  public discard() {
    if (!this.transition) {
      return
    }
    this.emit('discard')
    this.transition = null
  }

  public acquire(droppableId: ItemId, renderAcquiredItem: () => unknown) {
    if (this.transition) {
      this.emit('acquire', { droppableId, draggableItem: this.transition.draggableItem, renderAcquiredItem })
    }
  }

  public addDroppable(id: ItemId, context: DropTargetContext, element: HTMLElement) {
    this.droppables.set(id, { element, context })
  }

  public removeDroppable(id: ItemId) {
    this.droppables.delete(id)
  }

  public getDroppables() {
    return [...this.droppables.entries()]
  }

  private getDragAndDropData(transition: Transition, coordinates: Coordinates): DragAndDropData {
    const positionOffset = Coordinates.cursorOffset(coordinates, transition.startCoordinates)
    const collisionRect = this.getCollisionRect(transition, coordinates)
    const { collisionIds, dropTarget } = this.getCollisions(collisionRect)
    return { ...transition, positionOffset, coordinates, collisionRect, collisionIds, dropTarget }
  }

  private getCollisionRect(transition: Transition, coordinates: Coordinates) {
    const originalCollisionRect = transition.getCollisionRect(transition.operation, coordinates, null)
    const { dropTarget } = this.getCollisions(originalCollisionRect)
    return transition.getCollisionRect(transition.operation, coordinates, dropTarget)
  }

  private getCollisions(collisionRect: Rect) {
    const droppableEntries = [...this.droppables.entries()]
    const droppableElements: [ItemId, HTMLElement][] = droppableEntries.map(([id, entry]) => [id, entry.element])
    const collisionIds = getHoveredDroppables(collisionRect, droppableElements)
    if (collisionIds.length === 0) {
      return { collisionIds, dropTarget: null }
    }
    const matchedDroppable = droppableEntries.find(([id]) => id === collisionIds[0])
    if (!matchedDroppable) {
      throw new Error('Invariant violation: no droppable matches collision.')
    }
    return { collisionIds, dropTarget: matchedDroppable[1].context }
  }
}

const controller = new DragAndDropController()

export function useDragSubscription<K extends keyof DragAndDropEvents>(event: K, handler: DragAndDropEvents[K]) {
  const unsub = controller.on(event, handler)
  onBeforeUnmount(unsub)
  return unsub
}

export function useDraggable({
  getItem,
  getCollisionRect,
}: {
  getItem: () => Item
  getCollisionRect: (operation: Operation, coordinates: Coordinates, dropTarget: null | DropTargetContext) => Rect
}) {
  return {
    start(operation: Operation, interactionType: InteractionType, startCoordinates: Coordinates) {
      controller.start({ operation, interactionType, draggableItem: getItem(), getCollisionRect, startCoordinates })
    },
    updateTransition(coordinates: Coordinates) {
      controller.update(coordinates)
    },
    submitTransition() {
      controller.submit()
    },
    discardTransition() {
      controller.discard()
    },
    acquire(droppableId: ItemId, renderAcquiredItem: () => unknown) {
      controller.acquire(droppableId, renderAcquiredItem)
    },
    getDroppables() {
      return controller.getDroppables()
    },
  }
}

export function useBoardTransfer() {
  return {
    acquire(droppableId: ItemId, renderAcquiredItem: () => unknown) {
      controller.acquire(droppableId, renderAcquiredItem)
    },
    getDroppables() {
      return controller.getDroppables()
    },
  }
}

export function useDroppable({
  getItemId,
  context,
  elementRef,
}: {
  getItemId: () => ItemId
  context: DropTargetContext
  elementRef: Ref<HTMLElement | null>
}) {
  let registeredId: ItemId | null = null

  watchEffect((onCleanup) => {
    const id = getItemId()
    const el = elementRef.value
    if (!el) return
    registeredId = id
    controller.addDroppable(id, context, el)
    onCleanup(() => {
      if (registeredId !== null) {
        controller.removeDroppable(registeredId)
        registeredId = null
      }
    })
  })
}
