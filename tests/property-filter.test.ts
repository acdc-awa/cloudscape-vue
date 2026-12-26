import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import {
  CsPropertyFilter,
  type PropertyFilterOption,
  type PropertyFilterProperty,
  type PropertyFilterQuery,
} from '../src'

const properties: PropertyFilterProperty[] = [
  { key: 'category', propertyLabel: '分类', groupValuesLabel: '选择分类', single: true },
  { key: 'operator_name', propertyLabel: '操作人', single: true },
  { key: 'time_range', propertyLabel: '时间范围', single: true, customControl: true },
]

const options: PropertyFilterOption[] = [
  { propertyKey: 'category', value: 'billing', label: '财务套餐' },
  { propertyKey: 'category', value: 'users', label: '用户管理' },
]

describe('CsPropertyFilter', () => {
  it('selects property and option into a token and reopens dropdown on click while focused', async () => {
    const query = ref<PropertyFilterQuery>({ tokens: [], operation: 'and' })
    const wrapper = mount({
      components: { CsPropertyFilter },
      setup() {
        return { query, properties, options }
      },
      template: `
        <CsPropertyFilter
          v-model:query="query"
          :filtering-properties="properties"
          :filtering-options="options"
        />
      `,
    })

    const input = wrapper.find('input')
    await input.trigger('focus')
    expect(wrapper.find('.cs-pf-dropdown').exists()).toBe(true)

    // 选择「分类」属性
    const propBtn = wrapper.findAll('.cs-pf-option').find((b) => b.text().includes('分类'))
    expect(propBtn).toBeDefined()
    await propBtn!.trigger('click')
    await nextTick()

    // 选择「财务套餐」枚举值
    const optBtn = wrapper.findAll('.cs-pf-option').find((b) => b.text().includes('财务套餐'))
    expect(optBtn).toBeDefined()
    await optBtn!.trigger('click')
    await nextTick()

    expect(query.value.tokens).toHaveLength(1)
    expect(query.value.tokens[0]).toMatchObject({
      propertyKey: 'category',
      operator: '=',
      value: 'billing',
      label: '财务套餐',
    })
    expect(wrapper.find('.cs-pf-dropdown').exists()).toBe(false)

    // 输入框仍保持焦点时再次点击输入框应能重新打开下拉
    await input.trigger('click')
    expect(wrapper.find('.cs-pf-dropdown').exists()).toBe(true)

    // 点关闭按钮移除 token
    await wrapper.find('.cs-pf-token-close').trigger('click')
    expect(query.value.tokens).toHaveLength(0)
  })

  it('supports customControl slot apply and free-text enter submission', async () => {
    const query = ref<PropertyFilterQuery>({ tokens: [], operation: 'and' })
    const wrapper = mount({
      components: { CsPropertyFilter },
      setup() {
        return { query, properties, options }
      },
      template: `
        <CsPropertyFilter
          v-model:query="query"
          :filtering-properties="properties"
          :filtering-options="options"
        >
          <template #custom-control="{ property, apply }">
            <button
              v-if="property.key === 'time_range'"
              type="button"
              class="mock-apply-time"
              @click="apply('2026-12-01|2026-12-02', '12-01 ~ 12-02')"
            >
              应用时间
            </button>
          </template>
        </CsPropertyFilter>
      `,
    })

    const input = wrapper.find('input')
    await input.trigger('focus')
    const timeProp = wrapper.findAll('.cs-pf-option').find((b) => b.text().includes('时间范围'))
    await timeProp!.trigger('click')
    await nextTick()

    expect(wrapper.find('.mock-apply-time').exists()).toBe(true)
    await wrapper.find('.mock-apply-time').trigger('click')

    expect(query.value.tokens).toHaveLength(1)
    expect(query.value.tokens[0]).toMatchObject({
      propertyKey: 'time_range',
      value: '2026-12-01|2026-12-02',
      label: '12-01 ~ 12-02',
    })

    // 自由文本直接回车
    await input.setValue('192.168.1.1')
    await input.trigger('keydown', { key: 'Enter' })
    expect(query.value.tokens).toHaveLength(2)
    expect(query.value.tokens[1]).toMatchObject({ operator: ':', value: '192.168.1.1' })
  })

  it('renders tokens inside input control when inlineTokens is enabled', async () => {
    let clearedAll = 0
    const query = ref<PropertyFilterQuery>({
      tokens: [
        { propertyKey: 'category', operator: '=', value: 'billing', label: '财务套餐' },
        { operator: ':', value: 'alice' },
      ],
      operation: 'and',
    })
    const wrapper = mount({
      components: { CsPropertyFilter },
      setup() {
        return {
          query,
          properties,
          options,
          onClearAll: () => {
            clearedAll++
          },
        }
      },
      template: `
        <CsPropertyFilter
          v-model:query="query"
          :filtering-properties="properties"
          :filtering-options="options"
          filtering-placeholder="筛选"
          inline-tokens
          @clear-all="onClearAll"
        />
      `,
    })

    // tokens 嵌在 .cs-pf-control 内，不渲染下方独立行
    expect(wrapper.find('.cs-pf-control').exists()).toBe(true)
    expect(wrapper.find('.cs-pf-tokens-row').exists()).toBe(false)
    expect(wrapper.findAll('.cs-pf-control .cs-pf-token--inline')).toHaveLength(2)

    const input = wrapper.find('.cs-pf-inline-input')
    expect(input.attributes('placeholder')).toBe('')

    // 点单个 token 的关闭按钮不展开下拉
    await wrapper.find('.cs-pf-token-close').trigger('click')
    expect(query.value.tokens).toHaveLength(1)
    expect(wrapper.find('.cs-pf-dropdown').exists()).toBe(false)

    // 输入框有文字时点清除只清空输入，不移除 token
    await input.setValue('temp')
    await wrapper.find('.cs-pf-control-clear').trigger('click')
    expect((input.element as HTMLInputElement).value).toBe('')
    expect(query.value.tokens).toHaveLength(1)
    expect(clearedAll).toBe(0)

    // 输入框为空时按 Backspace 删除最后一个 token
    await input.trigger('keydown', { key: 'Backspace' })
    expect(query.value.tokens).toHaveLength(0)
    expect(input.attributes('placeholder')).toBe('筛选')

    // 重新加一个 token，空输入时点清除按钮触发 clearAll
    query.value = {
      tokens: [{ operator: ':', value: 'bob' }],
      operation: 'and',
    }
    await nextTick()
    await wrapper.find('.cs-pf-control-clear').trigger('click')
    expect(query.value.tokens).toHaveLength(0)
    expect(clearedAll).toBe(1)
  })

  it('hides already-selected single properties from stage-1 suggestions while keeping multi-value ones', async () => {
    const mixedProps: PropertyFilterProperty[] = [
      { key: 'category', propertyLabel: '分类', single: true },
      { key: 'operator_name', propertyLabel: '操作人', single: true },
      { key: 'tag', propertyLabel: '标签' },
    ]
    const mixedOpts: PropertyFilterOption[] = [
      { propertyKey: 'category', value: 'billing', label: '财务套餐' },
      { propertyKey: 'tag', value: 'vip', label: 'VIP' },
    ]
    const query = ref<PropertyFilterQuery>({
      tokens: [
        { propertyKey: 'category', operator: '=', value: 'billing', label: '财务套餐' },
        { propertyKey: 'tag', operator: '=', value: 'vip', label: 'VIP' },
      ],
      operation: 'and',
    })
    const wrapper = mount({
      components: { CsPropertyFilter },
      setup() {
        return { query, mixedProps, mixedOpts }
      },
      template: `
        <CsPropertyFilter
          v-model:query="query"
          :filtering-properties="mixedProps"
          :filtering-options="mixedOpts"
        />
      `,
    })

    const input = wrapper.find('input')
    await input.trigger('focus')

    const labels = () => wrapper.findAll('.cs-pf-option').map((b) => b.text())
    expect(labels().some((t) => t.includes('分类'))).toBe(false)
    expect(labels().some((t) => t.includes('操作人'))).toBe(true)
    expect(labels().some((t) => t.includes('标签'))).toBe(true)

    // 搜索关键词也不再推荐已选 single 属性的枚举值
    await input.setValue('财务')
    await nextTick()
    expect(labels().some((t) => t.includes('分类 = 财务套餐'))).toBe(false)

    // 全部 single 属性都已选且无非 single 属性时，空输入不弹出空白下拉框
    query.value = {
      tokens: [
        { propertyKey: 'category', operator: '=', value: 'billing', label: '财务套餐' },
        { propertyKey: 'operator_name', operator: '=', value: 'alice' },
      ],
      operation: 'and',
    }
    const singleOnlyWrapper = mount({
      components: { CsPropertyFilter },
      setup() {
        const onlySingle = mixedProps.filter((p) => p.single)
        return { query, onlySingle, mixedOpts }
      },
      template: `
        <CsPropertyFilter
          v-model:query="query"
          :filtering-properties="onlySingle"
          :filtering-options="mixedOpts"
        />
      `,
    })
    await singleOnlyWrapper.find('input').trigger('focus')
    expect(singleOnlyWrapper.find('.cs-pf-dropdown').exists()).toBe(false)

    // 移除 token 后属性重新出现
    await singleOnlyWrapper.find('.cs-pf-token-close').trigger('click')
    await singleOnlyWrapper.find('input').trigger('focus')
    const reopened = singleOnlyWrapper.findAll('.cs-pf-option').map((b) => b.text())
    expect(reopened.some((t) => t.includes('分类'))).toBe(true)
  })
})
