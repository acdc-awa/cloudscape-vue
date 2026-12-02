export type PropertyFilterOperator = '=' | '!=' | ':' | '!:'

export interface PropertyFilterToken {
  /** 属性 key；为空/undefined 表示自由文本关键词 */
  propertyKey?: string
  operator: PropertyFilterOperator
  value: string
  /** 可选展示名（如枚举值 'billing' -> '财务套餐'） */
  label?: string
}

export interface PropertyFilterQuery {
  tokens: PropertyFilterToken[]
  operation: 'and' | 'or'
}

export interface PropertyFilterOption {
  propertyKey: string
  value: string
  label?: string
}

export interface PropertyFilterProperty {
  key: string
  /** 属性中文展示名，如「分类」「操作人」 */
  propertyLabel: string
  /** 取值分组标题，如「选择分类」 */
  groupValuesLabel?: string
  /** 支持的操作符，默认 ['='] */
  operators?: ReadonlyArray<PropertyFilterOperator>
  defaultOperator?: PropertyFilterOperator
  /** 同属性仅允许保留单个 token（新值自动替换旧值，适合单值查询参数） */
  single?: boolean
  /** 是否使用 #custom-control 插槽渲染自定义控件（如日期范围选择器） */
  customControl?: boolean
  /** 自由输入值时的占位提示 */
  placeholder?: string
}
