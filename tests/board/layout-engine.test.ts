import { describe, expect, it } from 'vitest'
import { LayoutEngine, Position, interpretItems, transformItems, type BoardItemDefinition } from '@acdc-awa/cloudscape-vue/board'

const makeItems = (): BoardItemDefinition<{ title: string }>[] => [
  { id: 'a', columnSpan: 2, rowSpan: 2, data: { title: 'A' } },
  { id: 'b', columnSpan: 2, rowSpan: 2, data: { title: 'B' } },
  { id: 'c', columnSpan: 2, rowSpan: 2, data: { title: 'C' } },
]

describe('Board LayoutEngine & interpretItems', () => {
  it('interprets initial grid layout across 4, 2, and 1 columns', () => {
    const items = makeItems()

    const l4 = interpretItems(items, 4)
    expect(l4.columns).toBe(4)
    expect(l4.rows).toBe(4)
    expect(l4.items).toEqual([
      { id: 'a', x: 0, y: 0, width: 2, height: 2 },
      { id: 'b', x: 2, y: 0, width: 2, height: 2 },
      { id: 'c', x: 0, y: 2, width: 2, height: 2 },
    ])

    const l2 = interpretItems(items, 2)
    expect(l2.rows).toBe(6)
    expect(l2.items.map((it) => ({ id: it.id, y: it.y, width: it.width }))).toEqual([
      { id: 'a', y: 0, width: 2 },
      { id: 'b', y: 2, width: 2 },
      { id: 'c', y: 4, width: 2 },
    ])

    const l1 = interpretItems(items, 1)
    expect(l1.items.every((it) => it.x === 0 && it.width === 1)).toBe(true)
  })

  it('supports LayoutEngine.move with neighbor swap and loop-backtracking restoration', () => {
    const layout = interpretItems(makeItems(), 4)
    const engine = new LayoutEngine(layout)

    // Move 'a' across to x=2 (swapping past 'b')
    const shifted = engine.move({
      itemId: 'a',
      path: [new Position({ x: 1, y: 0 }), new Position({ x: 2, y: 0 })],
    })
    expect(shifted.conflicts).toEqual([])
    const aAfter = shifted.next.items.find((i) => i.id === 'a')!
    const bAfter = shifted.next.items.find((i) => i.id === 'b')!
    expect({ x: aAfter.x, y: aAfter.y }).toEqual({ x: 2, y: 0 })
    expect({ x: bAfter.x, y: bAfter.y }).toEqual({ x: 0, y: 0 })

    // Backtrack along path to origin: exact initial layout is restored
    const restored = engine.move({
      itemId: 'a',
      path: [
        new Position({ x: 1, y: 0 }),
        new Position({ x: 2, y: 0 }),
        new Position({ x: 1, y: 0 }),
        new Position({ x: 0, y: 0 }),
      ],
    })
    expect(restored.next.items.find((i) => i.id === 'a')?.x).toBe(0)
    expect(restored.next.items.find((i) => i.id === 'b')?.x).toBe(2)
  })

  it('rejects out-of-bounds moves cleanly', () => {
    const engine = new LayoutEngine(interpretItems(makeItems(), 4))
    expect(() =>
      engine.move({
        itemId: 'a',
        path: [new Position({ x: 3, y: 0 })], // width=2 -> x+width = 5 > 4
      })
    ).toThrow('Invalid move: outside grid.')
  })

  it('resizes an item and resolves overlaps downward', () => {
    const engine = new LayoutEngine(interpretItems(makeItems(), 4))
    const shift = engine.resize({
      itemId: 'a',
      path: [new Position({ x: 4, y: 3 })],
    })
    const resized = shift.next.items.find((i) => i.id === 'a')!
    expect({ width: resized.width, height: resized.height }).toEqual({ width: 4, height: 3 })
    // 'b' and 'c' must have no overlap with 'a'
    const b = shift.next.items.find((i) => i.id === 'b')!
    expect(b.y).toBeGreaterThanOrEqual(3)
  })

  it('inserts an item from palette and compacts cleanly on remove', () => {
    const layout = interpretItems(makeItems(), 4)
    const engine = new LayoutEngine(layout)

    const inserted = engine.insert({
      itemId: 'd',
      width: 2,
      height: 2,
      path: [new Position({ x: 2, y: 2 })],
    })
    expect(inserted.conflicts).toEqual([])
    expect(inserted.next.items.find((i) => i.id === 'd')).toMatchObject({
      id: 'd',
      x: 2,
      y: 2,
      width: 2,
      height: 2,
    })

    const engineAfter = new LayoutEngine(inserted.next)
    const removed = engineAfter.remove('a')
    expect(removed.next.items.some((i) => i.id === 'a')).toBe(false)
    // 'c' at x=0, y=2 should float up to y=0
    expect(removed.next.items.find((i) => i.id === 'c')?.y).toBe(0)
  })

  it('transformItems preserves unchanged offsets and updates resized item spans only', () => {
    const source: BoardItemDefinition<{ title: string }>[] = [
      { id: 'a', columnSpan: 2, rowSpan: 2, columnOffset: { 4: 0, 2: 0 }, data: { title: 'A' } },
      { id: 'b', columnSpan: 2, rowSpan: 2, columnOffset: { 4: 2, 2: 0 }, data: { title: 'B' } },
    ]
    const layout = interpretItems(source, 4)
    const engine = new LayoutEngine(layout)
    const shift = engine.resize({ itemId: 'b', path: [new Position({ x: 4, y: 4 })] })
    const out = transformItems(source, shift.next, 'b')
    expect(out[0].columnOffset?.[2]).toBe(0)
    expect(out[1].rowSpan).toBe(4)
    expect(out[1].columnOffset?.[2]).toBeUndefined()
  })
})
