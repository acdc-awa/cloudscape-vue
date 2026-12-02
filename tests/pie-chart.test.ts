import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { CsPieChart } from '../src/chart'

describe('CsPieChart', () => {
  it('renders empty text when data is empty or all zero', () => {
    const empty = mount(CsPieChart, {
      props: { data: [], emptyText: '暂无流量数据' },
    })
    expect(empty.text()).toContain('暂无流量数据')
    expect(empty.findAll('path.cs-pie-chart__slice')).toHaveLength(0)

    const allZero = mount(CsPieChart, {
      props: { data: [{ title: 'A', value: 0 }], emptyText: '无正数' },
    })
    expect(allZero.text()).toContain('无正数')
  })

  it('renders single 100% slice cleanly using full ring path', () => {
    const wrapper = mount(CsPieChart, {
      props: {
        data: [{ title: '香港节点', value: 42 }],
        variant: 'donut',
        innerMetricValue: '42 GB',
        innerMetricDescription: '总流量',
      },
    })
    const slices = wrapper.findAll('path.cs-pie-chart__slice')
    expect(slices).toHaveLength(1)
    expect(slices[0].attributes('fill-rule')).toBe('evenodd')
    expect(wrapper.find('.cs-pie-chart__inner-value').text()).toBe('42 GB')
    expect(wrapper.find('.cs-pie-chart__inner-desc').text()).toBe('总流量')
  })

  it('renders multiple slices, supports hover popover and legend toggle filtering', async () => {
    const wrapper = mount(CsPieChart, {
      props: {
        data: [
          { title: '香港', value: 60 },
          { title: '日本', value: 40 },
        ],
        detailPopoverContent: (datum, sum) => [
          { key: '承载用量', value: `${datum.value} GB` },
          { key: '占比', value: `${((datum.value / sum) * 100).toFixed(1)}%`, accent: true },
        ],
      },
    })

    expect(wrapper.findAll('path.cs-pie-chart__slice')).toHaveLength(2)
    expect(wrapper.findAll('button.cs-pie-chart__legend-item')).toHaveLength(2)

    // Hover first slice shows popover with custom detail rows
    await wrapper.findAll('path.cs-pie-chart__slice')[0].trigger('mouseenter', {
      clientX: 120,
      clientY: 80,
    })
    const popover = wrapper.find('.cs-pie-chart__popover')
    expect(popover.exists()).toBe(true)
    expect(popover.text()).toContain('香港')
    expect(popover.text()).toContain('60 GB')
    expect(popover.text()).toContain('60.0%')

    // Clicking first legend hides it, leaving 1 visible slice at 100%
    await wrapper.findAll('button.cs-pie-chart__legend-item')[0].trigger('click')
    expect(wrapper.findAll('path.cs-pie-chart__slice')).toHaveLength(1)
    expect(wrapper.findAll('button.cs-pie-chart__legend-item')[0].classes()).toContain(
      'cs-pie-chart__legend-item--hidden',
    )

    // Clicking again restores it
    await wrapper.findAll('button.cs-pie-chart__legend-item')[0].trigger('click')
    expect(wrapper.findAll('path.cs-pie-chart__slice')).toHaveLength(2)
  })

  it('supports clicking between slices without blur/mouseleave clearing the second slice popover', async () => {
    const wrapper = mount(CsPieChart, {
      props: {
        data: [
          { title: '香港', value: 60 },
          { title: '日本', value: 40 },
        ],
      },
    })

    const slices = wrapper.findAll('path.cs-pie-chart__slice')
    await slices[0].trigger('click', { clientX: 110, clientY: 70 })
    expect(wrapper.find('.cs-pie-chart__popover').text()).toContain('香港')

    // Simulate mobile switching to second slice: first slice blurs/leaves, second slice is clicked
    await slices[0].trigger('blur')
    await slices[0].trigger('mouseleave')
    await slices[1].trigger('click', { clientX: 90, clientY: 130 })

    const popover = wrapper.find('.cs-pie-chart__popover')
    expect(popover.exists()).toBe(true)
    expect(popover.text()).toContain('日本')

    // Clicking the same pinned slice closes the popover
    await slices[1].trigger('click', { clientX: 90, clientY: 130 })
    expect(wrapper.find('.cs-pie-chart__popover').exists()).toBe(false)
  })
})
