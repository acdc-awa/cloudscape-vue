import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { CsBoard, CsBoardItem, CsItemsPalette, type BoardItemDefinition, type BoardItemsChangeDetail, type ItemsPaletteItem } from '@acdc-awa/cloudscape-vue/board'
import { CSB } from '../../src/board/board-classes'

function mockBoundingRect(
  el: Element,
  rect: { left: number; top: number; width: number; height: number }
) {
  ;(el as HTMLElement).getBoundingClientRect = () =>
    ({
      left: rect.left,
      top: rect.top,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      width: rect.width,
      height: rect.height,
      x: rect.left,
      y: rect.top,
      toJSON: () => ({}),
    }) as DOMRect
}

function mockPlaceholderGridRects(container: Element, colWidth = 96, gap = 4, rowHeight = 96) {
  for (const ph of container.querySelectorAll('[data-board-placeholder-id]')) {
    const id = ph.getAttribute('data-board-placeholder-id') ?? ''
    const parts = id.split('-')
    const c = Number(parts[parts.length - 1])
    const r = Number(parts[parts.length - 2])
    if (Number.isFinite(c) && Number.isFinite(r)) {
      mockBoundingRect(ph, {
        left: c * (colWidth + gap),
        top: r * (rowHeight + gap),
        width: colWidth,
        height: rowHeight,
      })
    }
  }
}

describe('CsBoard, CsBoardItem, and CsItemsPalette', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('mounts always-present placeholder cells alongside board items in the same grid and handles removal', async () => {
    vi.useFakeTimers()
    const items = ref<BoardItemDefinition<{ title: string }>[]>([
      { id: 'kpi', columnSpan: 2, rowSpan: 2, data: { title: 'KPI' } },
      { id: 'chart', columnSpan: 2, rowSpan: 2, data: { title: 'Chart' } },
    ])
    let lastChange: BoardItemsChangeDetail<{ title: string }> | null = null

    const wrapper = mount(
      defineComponent({
        components: { CsBoard, CsBoardItem },
        setup() {
          return {
            items,
            onChange: (d: BoardItemsChangeDetail<{ title: string }>) => {
              lastChange = d
              items.value = [...d.items]
            },
          }
        },
        template: `
          <CsBoard :items="items" @items-change="onChange">
            <template #item="{ item, actions }">
              <CsBoardItem :item-id="item.id">
                <template #header>{{ item.data.title }}</template>
                <template #settings>
                  <button :data-testid="'remove-' + item.id" @click="actions.removeItem()">移除</button>
                </template>
                <div>Body {{ item.id }}</div>
              </CsBoardItem>
            </template>
          </CsBoard>
        `,
      }),
      { attachTo: document.body }
    )

    // 4 columns * 2 rows = 8 placeholder cells at rest with state='default'
    const placeholders = wrapper.findAll('[data-board-placeholder-id]')
    expect(placeholders).toHaveLength(8)
    expect(placeholders[0].attributes('data-placeholder-state')).toBe('default')

    // Drag & resize handles exist for both board items
    expect(wrapper.findAll('[data-board-drag-handle]')).toHaveLength(2)
    expect(wrapper.findAll('[data-board-resize-handle]')).toHaveLength(2)

    // Remove first item
    await wrapper.get('[data-testid="remove-kpi"]').trigger('click')
    vi.advanceTimersByTime(220)
    await Promise.resolve()

    expect(lastChange).not.toBeNull()
    expect(lastChange!.removedItem?.id).toBe('kpi')
    expect(items.value.map((i) => i.id)).toEqual(['chart'])
    wrapper.unmount()
  })

  it('ignores single clicks and keyboard events on drag handles without locking the board', async () => {
    const boardItems = ref<BoardItemDefinition<{ title: string }>[]>([
      { id: 'left', columnSpan: 2, rowSpan: 2, data: { title: 'Left' } },
      { id: 'right', columnSpan: 2, rowSpan: 2, data: { title: 'Right' } },
    ])
    const paletteItems: ItemsPaletteItem<{ title: string }>[] = [
      { id: 'cpu', data: { title: 'CPU 监控' }, definition: { defaultColumnSpan: 2, defaultRowSpan: 2 } },
      { id: 'mem', data: { title: '内存监控' }, definition: { defaultColumnSpan: 2, defaultRowSpan: 2 } },
    ]
    const changes: BoardItemsChangeDetail<{ title: string }>[] = []

    const wrapper = mount(
      defineComponent({
        components: { CsBoard, CsBoardItem, CsItemsPalette },
        setup() {
          return {
            boardItems,
            paletteItems,
            onChange: (d: BoardItemsChangeDetail<{ title: string }>) => {
              changes.push(d)
              boardItems.value = [...d.items]
            },
          }
        },
        template: `
          <div>
            <CsBoard :items="boardItems" @items-change="onChange">
              <template #item="{ item }">
                <CsBoardItem :item-id="item.id">
                  <template #header>{{ item.data.title }}</template>
                  <div>Body</div>
                </CsBoardItem>
              </template>
            </CsBoard>
            <CsItemsPalette :items="paletteItems">
              <template #item="{ item }">
                <CsBoardItem :item-id="item.id">
                  <template #header>{{ item.data.title }}</template>
                  <div>Palette</div>
                </CsBoardItem>
              </template>
            </CsItemsPalette>
          </div>
        `,
      }),
      { attachTo: document.body }
    )

    try {
      const clickWithoutDrag = async (el: Element) => {
        el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 10 }))
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 11, clientY: 11 }))
        window.dispatchEvent(new PointerEvent('pointerup', { clientX: 11, clientY: 11 }))
        await nextTick()
      }

      const boardHandle = wrapper.get('[data-item-id="left"] [data-board-drag-handle]')
      const resizeHandle = wrapper.get('[data-item-id="left"] [data-board-resize-handle]')
      const cpuHandle = wrapper.get('[data-item-id="cpu"] [data-board-drag-handle]')
      const memHandle = wrapper.get('[data-item-id="mem"] [data-board-drag-handle]')

      // Clicking board drag/resize handles or multiple palette handles must not activate drag mode
      await clickWithoutDrag(boardHandle.element)
      await clickWithoutDrag(resizeHandle.element)
      await clickWithoutDrag(cpuHandle.element)
      await clickWithoutDrag(memHandle.element)

      // Keyboard keys on handles must also be ignored
      await boardHandle.trigger('keydown', { key: ' ' })
      await boardHandle.trigger('keydown', { key: 'Enter' })
      await boardHandle.trigger('keydown', { key: 'ArrowRight' })

      expect(wrapper.find('[data-board-placeholder-id]').attributes('data-placeholder-state')).toBe('default')
      expect(wrapper.findAll('[data-board-drag-handle]').every((h) => h.attributes('aria-pressed') === 'false')).toBe(
        true
      )
      expect(wrapper.findAll(`.${CSB['board-item'].active}`)).toHaveLength(0)
      expect(changes).toHaveLength(0)
    } finally {
      wrapper.unmount()
    }
  })

  it('renders CsItemsPalette items with drag handles and no resize handles', () => {
    const paletteItems: ItemsPaletteItem<{ title: string }>[] = [
      { id: 'cpu', data: { title: 'CPU 监控' }, definition: { defaultColumnSpan: 2, defaultRowSpan: 2 } },
    ]

    const wrapper = mount(
      defineComponent({
        components: { CsItemsPalette, CsBoardItem },
        setup() {
          return { paletteItems }
        },
        template: `
          <CsItemsPalette :items="paletteItems">
            <template #item="{ item, showPreview }">
              <CsBoardItem :item-id="item.id">
                <template #header>{{ item.data.title }}</template>
                <div>{{ showPreview ? 'Preview' : 'Palette' }}</div>
              </CsBoardItem>
            </template>
          </CsItemsPalette>
        `,
      }),
      { attachTo: document.body }
    )

    expect(wrapper.findAll('[data-board-drag-handle]')).toHaveLength(1)
    expect(wrapper.findAll('[data-board-resize-handle]')).toHaveLength(0)
    expect(wrapper.text()).toContain('CPU 监控')
    wrapper.unmount()
  })

  it('allows resizing the same board item multiple consecutive times via pointer', async () => {
    vi.useFakeTimers()
    const items = ref<BoardItemDefinition<{ title: string }>[]>([
      { id: 'a', columnSpan: 1, rowSpan: 2, data: { title: 'Widget A' } },
    ])
    const changes: BoardItemsChangeDetail<{ title: string }>[] = []

    const wrapper = mount(
      defineComponent({
        components: { CsBoard, CsBoardItem },
        setup() {
          return {
            items,
            onChange: (d: BoardItemsChangeDetail<{ title: string }>) => {
              changes.push(d)
              items.value = [...d.items]
            },
          }
        },
        template: `
          <CsBoard :items="items" @items-change="onChange">
            <template #item="{ item }">
              <CsBoardItem :item-id="item.id">
                <template #header>{{ item.data.title }}</template>
                <div>Body</div>
              </CsBoardItem>
            </template>
          </CsBoard>
        `,
      }),
      { attachTo: document.body }
    )

    const boardEl = wrapper.element as HTMLElement
    const origElementFromPoint = document.elementFromPoint
    document.elementFromPoint = vi.fn(() => boardEl)

    try {
      // Match default 1200px 4-col BoardGrid metrics: colWidth=285, gap=20, rowHeight=96
      mockPlaceholderGridRects(boardEl, 285, 20, 96)
      mockBoundingRect(wrapper.get('[data-item-id="a"]').element, { left: 0, top: 0, width: 285, height: 212 })

      const resizeHandle = () => wrapper.get('[data-board-resize-handle]').element

      // 1st resize: columnSpan 1 -> 2
      resizeHandle().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 280, clientY: 206 }))
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 300, clientY: 206 }))
      await nextTick()
      vi.advanceTimersByTime(20)
      mockPlaceholderGridRects(boardEl, 285, 20, 96)
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 206 }))
      vi.advanceTimersByTime(20)
      window.dispatchEvent(new PointerEvent('pointerup', { clientX: 500, clientY: 206 }))
      await nextTick()

      expect(changes).toHaveLength(1)
      expect(changes[0].resizedItem?.columnSpan).toBe(2)

      // 2nd resize on the exact same item: columnSpan 2 -> 3
      mockPlaceholderGridRects(boardEl, 285, 20, 96)
      mockBoundingRect(wrapper.get('[data-item-id="a"]').element, { left: 0, top: 0, width: 590, height: 212 })

      resizeHandle().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 585, clientY: 206 }))
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 605, clientY: 206 }))
      await nextTick()
      vi.advanceTimersByTime(20)
      mockPlaceholderGridRects(boardEl, 285, 20, 96)
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 800, clientY: 206 }))
      vi.advanceTimersByTime(20)
      window.dispatchEvent(new PointerEvent('pointerup', { clientX: 800, clientY: 206 }))
      await nextTick()

      expect(changes).toHaveLength(2)
      expect(changes[1].resizedItem?.columnSpan).toBe(3)
    } finally {
      document.elementFromPoint = origElementFromPoint
      wrapper.unmount()
    }
  })

  it('allows dragging a drawer palette item out, releasing outside, and dragging it into the board again', async () => {
    vi.useFakeTimers()
    const boardItems = ref<BoardItemDefinition<{ title: string }>[]>([
      { id: 'base', columnSpan: 2, rowSpan: 2, data: { title: 'Base' } },
    ])
    const catalog: ItemsPaletteItem<{ title: string }>[] = [
      { id: 'cpu', data: { title: 'CPU 监控' }, definition: { defaultColumnSpan: 2, defaultRowSpan: 2 } },
    ]
    const changes: BoardItemsChangeDetail<{ title: string }>[] = []

    const wrapper = mount(
      defineComponent({
        components: { CsBoard, CsBoardItem, CsItemsPalette },
        setup() {
          return {
            boardItems,
            paletteItems: catalog,
            onChange: (d: BoardItemsChangeDetail<{ title: string }>) => {
              changes.push(d)
              boardItems.value = [...d.items]
            },
          }
        },
        template: `
          <div>
            <div data-testid="board-host">
              <CsBoard :items="boardItems" @items-change="onChange">
                <template #item="{ item }">
                  <CsBoardItem :item-id="item.id">
                    <template #header>{{ item.data.title }}</template>
                    <div>Board</div>
                  </CsBoardItem>
                </template>
              </CsBoard>
            </div>
            <div data-testid="palette-host">
              <CsItemsPalette :items="paletteItems">
                <template #item="{ item }">
                  <CsBoardItem :item-id="item.id">
                    <template #header>{{ item.data.title }}</template>
                    <div>Palette</div>
                  </CsBoardItem>
                </template>
              </CsItemsPalette>
            </div>
          </div>
        `,
      }),
      { attachTo: document.body }
    )

    const boardHost = wrapper.get('[data-testid="board-host"]').element as HTMLElement
    const boardRoot = boardHost.firstElementChild as HTMLElement
    const paletteHost = wrapper.get('[data-testid="palette-host"]').element as HTMLElement
    const origElementFromPoint = document.elementFromPoint
    document.elementFromPoint = vi.fn((x: number) => (x < 450 ? boardRoot : paletteHost))

    try {
      mockPlaceholderGridRects(boardRoot)
      const getPaletteContainer = () => document.querySelector('[data-item-id="cpu"]')!
      const getPaletteHandle = () => getPaletteContainer().querySelector('[data-board-drag-handle]')!
      mockBoundingRect(getPaletteContainer(), { left: 500, top: 0, width: 200, height: 150 })

      // 1st drag: leave palette, hover board, then return and release back in palette
      getPaletteHandle().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 505, clientY: 10 }))
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 515, clientY: 10 }))
      vi.advanceTimersByTime(20)
      mockPlaceholderGridRects(boardRoot)
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 205, clientY: 10 }))
      vi.advanceTimersByTime(20)
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 505, clientY: 10 }))
      vi.advanceTimersByTime(20)
      window.dispatchEvent(new PointerEvent('pointerup', { clientX: 505, clientY: 10 }))
      await nextTick()

      expect(changes).toHaveLength(0)

      // 2nd drag of the exact same palette item must still work and insert onto board
      mockPlaceholderGridRects(boardRoot)
      mockBoundingRect(getPaletteContainer(), { left: 500, top: 0, width: 200, height: 150 })

      getPaletteHandle().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 505, clientY: 10 }))
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 515, clientY: 10 }))
      vi.advanceTimersByTime(20)
      mockPlaceholderGridRects(boardRoot)
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 205, clientY: 10 }))
      vi.advanceTimersByTime(20)
      window.dispatchEvent(new PointerEvent('pointerup', { clientX: 205, clientY: 10 }))
      await nextTick()

      expect(changes).toHaveLength(1)
      expect(changes[0].addedItem?.id).toBe('cpu')
    } finally {
      document.elementFromPoint = origElementFromPoint
      wrapper.unmount()
    }
  })

  it('adapts 4-column board items to 6-column spans when container reaches >= 2100px', async () => {
    const items = ref<BoardItemDefinition<{ title: string }>[]>([
      { id: 'kpi', columnSpan: 4, rowSpan: 2, columnOffset: { 4: 0 }, data: { title: 'KPI' } },
      { id: 'trend', columnSpan: 2, rowSpan: 3, columnOffset: { 4: 0 }, data: { title: 'Trend' } },
      { id: 'share', columnSpan: 2, rowSpan: 3, columnOffset: { 4: 2 }, data: { title: 'Share' } },
    ])

    let activeWidth = 1200
    const origGetRect = HTMLElement.prototype.getBoundingClientRect
    const origResizeObserver = globalThis.ResizeObserver
    const observerCallbacks: ResizeObserverCallback[] = []

    HTMLElement.prototype.getBoundingClientRect = function () {
      return {
        left: 0,
        top: 0,
        right: activeWidth,
        bottom: 600,
        width: activeWidth,
        height: 600,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect
    }

    globalThis.ResizeObserver = class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        observerCallbacks.push(cb)
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver

    const wrapper = mount(
      defineComponent({
        components: { CsBoard, CsBoardItem },
        setup() {
          return { items }
        },
        template: `
          <CsBoard :items="items">
            <template #item="{ item }">
              <CsBoardItem :item-id="item.id">
                <template #header>{{ item.data.title }}</template>
                <div>Body {{ item.id }}</div>
              </CsBoardItem>
            </template>
          </CsBoard>
        `,
      }),
      { attachTo: document.body }
    )

    try {
      await nextTick()
      // Initially 1200px -> 4 columns
      expect(wrapper.find(`.${CSB['internal/grid']['columns-4']}`).exists()).toBe(true)
      const gridItemFor = (id: string) => wrapper.get(`[data-item-id="${id}"]`).element.parentElement as HTMLElement
      expect(gridItemFor('kpi').style.gridColumnEnd).toBe('span 4')
      expect(gridItemFor('trend').style.gridColumnEnd).toBe('span 2')
      expect(gridItemFor('share').style.gridColumnEnd).toBe('span 2')

      // Widen container to 2160px -> switches to 6 columns with 4->6 and 2+2->3+3 spans
      activeWidth = 2160
      for (const cb of observerCallbacks) {
        cb([{ contentRect: { width: 2160 } } as ResizeObserverEntry], {} as ResizeObserver)
      }
      await nextTick()

      expect(wrapper.find(`.${CSB['internal/grid']['columns-6']}`).exists()).toBe(true)
      expect(gridItemFor('kpi').style.gridColumnStart).toBe('1')
      expect(gridItemFor('kpi').style.gridColumnEnd).toBe('span 6')
      expect(gridItemFor('trend').style.gridColumnStart).toBe('1')
      expect(gridItemFor('trend').style.gridColumnEnd).toBe('span 3')
      expect(gridItemFor('share').style.gridColumnStart).toBe('4')
      expect(gridItemFor('share').style.gridColumnEnd).toBe('span 3')
    } finally {
      HTMLElement.prototype.getBoundingClientRect = origGetRect
      globalThis.ResizeObserver = origResizeObserver
      wrapper.unmount()
    }
  })

  it('forces single-column mode when forceSingleColumn is true regardless of container width', async () => {
    const items = ref<BoardItemDefinition<{ title: string }>[]>([
      { id: 'a', columnSpan: 2, rowSpan: 2, data: { title: 'A' } },
      { id: 'b', columnSpan: 2, rowSpan: 2, data: { title: 'B' } },
    ])
    const forceSingle = ref(false)

    const wrapper = mount(
      defineComponent({
        components: { CsBoard, CsBoardItem },
        setup() {
          return { items, forceSingle }
        },
        template: `
          <CsBoard :items="items" :force-single-column="forceSingle">
            <template #item="{ item }">
              <CsBoardItem :item-id="item.id">
                <template #header>{{ item.data.title }}</template>
                <div>Body</div>
              </CsBoardItem>
            </template>
          </CsBoard>
        `,
      }),
      { attachTo: document.body }
    )

    try {
      await nextTick()
      expect(wrapper.find('.cs-board-single-col').exists()).toBe(false)
      expect(wrapper.find(`.${CSB['internal/grid']['columns-4']}`).exists()).toBe(true)

      forceSingle.value = true
      await nextTick()
      expect(wrapper.find('.cs-board-single-col').exists()).toBe(true)
      expect(wrapper.find(`.${CSB['internal/grid']['columns-1']}`).exists()).toBe(true)
      expect(wrapper.findAll('[data-board-placeholder-id]')).toHaveLength(0)
    } finally {
      wrapper.unmount()
    }
  })
})
