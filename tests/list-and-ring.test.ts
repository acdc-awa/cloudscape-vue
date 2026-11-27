import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { CsList, CsProgressRing, CsTable } from '../src'

describe('CsTable rowDensity', () => {
  const columns = [{ id: 'name', header: '名称', key: 'name' }]
  const items = [{ id: 1, name: 'Node A' }]

  it('defaults to cs-density-default', () => {
    const wrapper = mount(CsTable, { props: { items, columns, trackBy: 'id' } })
    expect(wrapper.classes()).toContain('cs-density-default')
  })

  it('applies compact and comfortable density classes', () => {
    const compact = mount(CsTable, { props: { items, columns, rowDensity: 'compact' } })
    expect(compact.classes()).toContain('cs-density-compact')

    const comfortable = mount(CsTable, { props: { items, columns, rowDensity: 'comfortable' } })
    expect(comfortable.classes()).toContain('cs-density-comfortable')
  })

  it('shows drag handle column only when draggableRows is true and items > 1', () => {
    const single = mount(CsTable, { props: { items, columns, trackBy: 'id', draggableRows: true } })
    expect(single.findAll('[data-cs-drag-handle]')).toHaveLength(0)

    const multi = mount(CsTable, {
      props: {
        items: [
          { id: 1, name: 'Node A' },
          { id: 2, name: 'Node B' },
        ],
        columns,
        trackBy: 'id',
        draggableRows: true,
      },
    })
    expect(multi.findAll('[data-cs-drag-handle]')).toHaveLength(2)
    expect(multi.findAll('tr[data-cs-drag-key]')).toHaveLength(2)
  })
})

describe('CsList', () => {
  const items = [
    { id: 1, name: 'srv-1' },
    { id: 2, name: 'srv-2' },
  ]

  it('renders items with shared density class and item slot', () => {
    const wrapper = mount(CsList, {
      props: { items, trackBy: 'id', rowDensity: 'comfortable', stripedRows: true },
      slots: {
        item: '<template #item="{ item }"><span class="row-name">{{ item.name }}</span></template>',
      },
    })
    expect(wrapper.classes()).toContain('cs-list')
    expect(wrapper.classes()).toContain('cs-density-comfortable')
    expect(wrapper.classes()).toContain('is-striped')
    expect(wrapper.findAll('.cs-list-item')).toHaveLength(2)
    expect(wrapper.findAll('.row-name').map((n) => n.text())).toEqual(['srv-1', 'srv-2'])
  })

  it('renders empty and loading states', () => {
    const empty = mount(CsList, { props: { items: [], emptyText: '无服务器' } })
    expect(empty.text()).toContain('无服务器')

    const loading = mount(CsList, { props: { items: [], loading: true, loadingText: '加载中' } })
    expect(loading.text()).toContain('加载中')
  })
})

describe('CsProgressRing', () => {
  it('renders track only when value is null or 0', () => {
    const empty = mount(CsProgressRing, { props: { value: null } })
    expect(empty.findAll('circle')).toHaveLength(1)

    const zero = mount(CsProgressRing, { props: { value: 0 } })
    expect(zero.findAll('circle')).toHaveLength(1)
  })

  it('renders fill arc with clamped percentage and semantic status class', () => {
    const half = mount(CsProgressRing, {
      props: { value: 50, size: 16, status: 'warning', ariaLabel: 'CPU 50%' },
    })
    expect(half.classes()).toContain('cs-progress-ring--warning')
    expect(half.attributes('width')).toBe('16')
    expect(half.attributes('aria-valuenow')).toBe('50')
    expect(half.findAll('circle')).toHaveLength(2)
  })
})
