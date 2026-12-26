import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { CsPropertyFilter } from '../src'
import type { PropertyFilterProperty, PropertyFilterQuery } from '../src/property-filter-types'

const propsConfig: PropertyFilterProperty[] = [
  { key: 'ip', propertyLabel: 'IP', operators: ['=', '!='] },
  { key: 'category', propertyLabel: '分类', operators: ['=', '!='] },
  { key: 'time_range', propertyLabel: '时间范围', single: true },
]

describe('CsPropertyFilter visual operator picker', () => {
  it('shows operator bar in dropdown and applies negated option token', async () => {
    const wrapper = mount(CsPropertyFilter, {
      props: {
        query: { tokens: [], operation: 'and' },
        filteringProperties: propsConfig,
        filteringOptions: [
          { propertyKey: 'category', value: 'inbounds', label: '入站证书' },
          { propertyKey: 'category', value: 'auth', label: '认证' },
        ],
      },
    })

    const input = wrapper.find('input')
    await input.trigger('focus')
    await input.setValue('分类 = ')

    const opBtns = wrapper.findAll('.cs-pf-op-btn')
    expect(opBtns.length).toBe(2)
    expect(opBtns[1].text()).toContain('!=')

    // 点击切换到 !=
    await opBtns[1].trigger('click')
    expect((input.element as HTMLInputElement).value).toBe('分类 != ')

    // 选择「入站证书」→ 应生成 != token
    const opt = wrapper.findAll('.cs-pf-option').find((b) => b.text().includes('入站证书'))
    expect(opt).toBeTruthy()
    await opt!.trigger('click')

    const emitted = wrapper.emitted('update:query') as [PropertyFilterQuery][]
    expect(emitted[0][0].tokens).toEqual([
      { propertyKey: 'category', operator: '!=', value: 'inbounds', label: '入站证书' },
    ])
  })

  it('cycles operator when clicking token operator button', async () => {
    const wrapper = mount(CsPropertyFilter, {
      props: {
        query: {
          tokens: [{ propertyKey: 'ip', operator: '=', value: '1.2.3.4', label: '1.2.3.4' }],
          operation: 'and',
        },
        filteringProperties: propsConfig,
      },
    })

    const opBtn = wrapper.find('.cs-pf-token-op--btn')
    expect(opBtn.exists()).toBe(true)
    expect(opBtn.text()).toBe('=')

    await opBtn.trigger('click')
    const emitted = wrapper.emitted('update:query') as [PropertyFilterQuery][]
    expect(emitted[0][0].tokens[0].operator).toBe('!=')
  })

  it('hides operator toggle button when property only allows default =', () => {
    const wrapper = mount(CsPropertyFilter, {
      props: {
        query: {
          tokens: [{ propertyKey: 'time_range', operator: '=', value: 'a|b', label: 'a~b' }],
          operation: 'and',
        },
        filteringProperties: propsConfig,
      },
    })
    expect(wrapper.find('.cs-pf-token-op--btn').exists()).toBe(false)
  })
})
