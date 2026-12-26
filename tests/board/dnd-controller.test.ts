import { afterEach, describe, expect, it, vi } from 'vitest'
import { DragAndDropController } from '../../src/board/dnd-controller/controller'
import { getHoveredDroppables } from '../../src/board/dnd-controller/get-hovered-droppables'
import { Coordinates } from '../../src/board/utils/coordinates'
import { throttle } from '../../src/board/utils/throttle'

function mockElRect(left: number, top: number, width: number, height: number): HTMLElement {
  const el = document.createElement('div')
  el.getBoundingClientRect = () =>
    ({
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect
  return el
}

describe('DragAndDropController & getHoveredDroppables', () => {
  afterEach(() => {
    vi.useRealTimers()
  })
  it('returns only droppables within minimal intersecting placement bounds', () => {
    const p00 = mockElRect(0, 0, 100, 100)
    const p10 = mockElRect(110, 0, 100, 100)
    const p01 = mockElRect(0, 110, 100, 100)
    const p11 = mockElRect(110, 110, 100, 100)

    const hovered = getHoveredDroppables(
      { left: 10, top: 10, right: 170, bottom: 90 },
      [
        ['p00', p00],
        ['p10', p10],
        ['p01', p01],
        ['p11', p11],
      ]
    )
    expect(hovered).toEqual(['p00', 'p10'])
  })

  it('orchestrates start -> update -> acquire -> submit and discard events', () => {
    const ctrl = new DragAndDropController()
    const onStart = vi.fn()
    const onUpdate = vi.fn()
    const onSubmit = vi.fn()
    const onDiscard = vi.fn()
    const onAcquire = vi.fn()

    ctrl.on('start', onStart)
    ctrl.on('update', onUpdate)
    ctrl.on('submit', onSubmit)
    ctrl.on('discard', onDiscard)
    ctrl.on('acquire', onAcquire)

    const dropEl = mockElRect(200, 200, 120, 96)
    ctrl.addDroppable('ph-1', { scale: () => ({ width: 240, height: 192 }) }, dropEl)

    ctrl.start({
      operation: 'insert',
      interactionType: 'pointer',
      draggableItem: { id: 'widget-1', data: {} },
      startCoordinates: new Coordinates({ x: 10, y: 10 }),
      getCollisionRect: (_op, coords, dropTarget) => ({
        left: coords.x,
        top: coords.y,
        right: coords.x + (dropTarget ? 240 : 100),
        bottom: coords.y + (dropTarget ? 192 : 100),
      }),
    })

    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onStart.mock.calls[0][0].collisionIds).toEqual([])

    ctrl.update(new Coordinates({ x: 210, y: 210 }))
    expect(onUpdate).toHaveBeenCalledTimes(1)
    expect(onUpdate.mock.calls[0][0].collisionIds).toEqual(['ph-1'])
    expect(onUpdate.mock.calls[0][0].dropTarget).not.toBeNull()

    ctrl.acquire('ph-1', () => null)
    expect(onAcquire).toHaveBeenCalledWith(expect.objectContaining({ droppableId: 'ph-1' }))

    ctrl.submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)

    ctrl.discard()
    expect(onDiscard).not.toHaveBeenCalled()

    ctrl.start({
      operation: 'reorder',
      interactionType: 'keyboard',
      draggableItem: { id: 'widget-1', data: {} },
      startCoordinates: new Coordinates({ x: 0, y: 0 }),
      getCollisionRect: (_op, coords) => ({
        left: coords.x,
        top: coords.y,
        right: coords.x + 100,
        bottom: coords.y + 100,
      }),
    })
    ctrl.discard()
    expect(onDiscard).toHaveBeenCalledTimes(1)
    ctrl.removeDroppable('ph-1')
    expect(ctrl.getDroppables()).toHaveLength(0)
  })

  it('discards an existing transition before starting a new one', () => {
    const ctrl = new DragAndDropController()
    const events: string[] = []
    ctrl.on('start', (d) => events.push(`start:${d.draggableItem.id}`))
    ctrl.on('discard', () => events.push('discard'))

    const makeTransition = (id: string) => ({
      operation: 'insert' as const,
      interactionType: 'pointer' as const,
      draggableItem: { id, data: {} },
      startCoordinates: new Coordinates({ x: 0, y: 0 }),
      getCollisionRect: (_op: unknown, coords: Coordinates) => ({
        left: coords.x,
        top: coords.y,
        right: coords.x + 100,
        bottom: coords.y + 100,
      }),
    })

    ctrl.start(makeTransition('a'))
    ctrl.start(makeTransition('b'))
    expect(events).toEqual(['start:a', 'discard', 'start:b'])
  })

  it('re-arms throttle after cancel so repeated drag/resize sessions keep firing', () => {
    vi.useFakeTimers()
    const fn = vi.fn()
    const throttled = throttle(fn, 10)

    throttled('first')
    throttled('queued-before-cancel')
    throttled.cancel()
    vi.advanceTimersByTime(50)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenNthCalledWith(1, 'first')

    // Starting a new session after cancel must execute both leading and trailing calls.
    throttled('second-leading')
    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenNthCalledWith(2, 'second-leading')

    throttled('second-trailing')
    vi.advanceTimersByTime(30)
    expect(fn).toHaveBeenCalledTimes(3)
    expect(fn).toHaveBeenNthCalledWith(3, 'second-trailing')
  })
})
