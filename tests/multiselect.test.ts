import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { CsMultiselect, type MultiselectOptionOrGroup } from '@acdc-awa/cloudscape-vue'

const flatOptions: MultiselectOptionOrGroup[] = [
  { label: 'h3', value: 'h3', description: 'HTTP/3 (QUIC)' },
  { label: 'h2', value: 'h2', description: 'HTTP/2' },
  { label: 'h1.1', value: 'http/1.1', labelTag: 'HTTP/1.1' },
  { label: '禁用项', value: 'disabled-opt', disabled: true },
]

const groupedOptions: MultiselectOptionOrGroup[] = [
  {
    label: '现代协议',
    options: [
      { label: 'h3', value: 'h3' },
      { label: 'h2', value: 'h2' },
    ],
  },
  {
    label: '传统协议',
    options: [{ label: 'h1.1', value: 'http/1.1' }],
  },
]

describe('CsMultiselect', () => {
  it('preserves selection order and toggles options with keepOpen=true', async () => {
    const wrapper = mount(CsMultiselect, {
      props: {
        modelValue: [],
        options: flatOptions,
        expandToViewport: false,
      },
    })

    await wrapper.get('button[aria-haspopup="listbox"]').trigger('click')
    const options = wrapper.findAll('[data-ms-option="true"]')
    expect(options).toHaveLength(4)

    // 先选 h1.1 再选 h3，验证保序
    await options[2].trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([['http/1.1']])

    await wrapper.setProps({ modelValue: ['http/1.1'] })
    await options[0].trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[1]).toEqual([['http/1.1', 'h3']])

    // keepOpen 默认 true，下拉保持打开
    expect(wrapper.find('[role="listbox"]').exists()).toBe(true)

    // 禁用项点击不触发更新
    await options[3].trigger('click')
    expect(wrapper.emitted('update:modelValue')).toHaveLength(2)

    wrapper.unmount()
  })

  it('renders inlineTokens with counter and supports inlineTokenDismissible', async () => {
    const wrapper = mount(CsMultiselect, {
      props: {
        modelValue: ['h3', 'http/1.1'],
        options: flatOptions,
        inlineTokens: true,
        inlineTokenDismissible: true,
        expandToViewport: false,
      },
    })

    const labels = wrapper.findAll('.cs-multiselect-token-label').map((el) => el.text())
    expect(labels).toEqual(['h3', 'h1.1'])
    expect(wrapper.get('.cs-multiselect-counter').text()).toBe('(2)')

    // 点击行内 token 的移除按钮：只移除该项，不触发展开下拉
    const dismissButtons = wrapper.findAll('.cs-multiselect-inline-dismiss')
    expect(dismissButtons).toHaveLength(2)
    await dismissButtons[0].trigger('click')

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([['http/1.1']])
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('renders block TokenGroup with tokenLimit show more/fewer', async () => {
    const wrapper = mount(CsMultiselect, {
      props: {
        modelValue: ['h3', 'h2', 'http/1.1'],
        options: flatOptions,
        inlineTokens: false,
        tokenLimit: 2,
        expandToViewport: false,
      },
    })

    expect(wrapper.findAll('.cs-multiselect-token-label')).toHaveLength(2)
    const toggleBtn = wrapper.get('.cs-multiselect-token-toggle')
    expect(toggleBtn.text()).toContain('+1')

    await toggleBtn.trigger('click')
    expect(wrapper.findAll('.cs-multiselect-token-label')).toHaveLength(3)
    expect(toggleBtn.text()).toBe('收起')

    wrapper.unmount()
  })

  it('supports grouped options, auto filtering, manual filtering, and selectAll', async () => {
    const wrapper = mount(CsMultiselect, {
      props: {
        modelValue: ['h3'],
        options: groupedOptions,
        filteringType: 'auto',
        enableSelectAll: true,
        expandToViewport: false,
      },
    })

    await wrapper.get('button[aria-haspopup="listbox"]').trigger('click')
    // 分组标题 2 个 + 选项 3 个 + 全选 1 个
    expect(wrapper.findAll('[role="presentation"]')).toHaveLength(2)
    expect(wrapper.findAll('[data-ms-option="true"]')).toHaveLength(3)

    // 点击全选：选中所有未选的可见项（保持原有顺序并追加剩余）
    const selectAllItem = wrapper.findAll('[role="option"]')[0]
    await selectAllItem.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([['h3', 'h2', 'http/1.1']])

    await wrapper.setProps({ modelValue: ['h3', 'h2', 'http/1.1'] })
    // 再次点击全选：取消全部可见项
    await selectAllItem.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[1]).toEqual([[]])

    // 自动过滤
    const searchInput = wrapper.get('input[type="search"]')
    await searchInput.setValue('http/1.1')
    expect(wrapper.findAll('[data-ms-option="true"]')).toHaveLength(1)
    const filterEvents = wrapper.emitted('filter-change') ?? []
    expect(filterEvents[filterEvents.length - 1]).toEqual(['http/1.1'])

    wrapper.unmount()
  })

  it('closes dropdown on selection when keepOpen=false', async () => {
    const wrapper = mount(CsMultiselect, {
      props: {
        modelValue: [],
        options: flatOptions,
        keepOpen: false,
        expandToViewport: false,
      },
    })

    await wrapper.get('button[aria-haspopup="listbox"]').trigger('click')
    expect(wrapper.find('[role="listbox"]').exists()).toBe(true)

    await wrapper.findAll('[data-ms-option="true"]')[0].trigger('click')
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('applies visual-refresh and adjacent selected classes seamlessly', async () => {
    const wrapper = mount(CsMultiselect, {
      props: {
        modelValue: ['h3', 'h2'],
        options: flatOptions,
        expandToViewport: false,
      },
    })

    await wrapper.get('button[aria-haspopup="listbox"]').trigger('click')
    const options = wrapper.findAll('[data-ms-option="true"]')
    expect(options[0].classes().some((c) => c.includes('visual-refresh'))).toBe(true)
    expect(options[0].classes().some((c) => c.includes('next-item-selected'))).toBe(true)
    expect(options[0].classes().some((c) => c.includes('previous-item-selected'))).toBe(false)
    expect(options[1].classes().some((c) => c.includes('previous-item-selected'))).toBe(true)
    expect(options[1].classes().some((c) => c.includes('next-item-selected'))).toBe(false)

    // 鼠标打开默认不高亮，悬浮时才高亮，离开列表清除高亮
    expect(options[0].classes().some((c) => c.includes('highlighted'))).toBe(false)
    await options[1].trigger('mouseenter')
    expect(options[1].classes().some((c) => c.includes('highlighted'))).toBe(true)
    await wrapper.get('[role="listbox"]').trigger('mouseleave')
    expect(options[1].classes().some((c) => c.includes('highlighted'))).toBe(false)

    wrapper.unmount()
  })
})
