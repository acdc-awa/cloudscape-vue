<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useSlots, watch } from 'vue'
import { basicSetup } from 'codemirror'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { EditorView, placeholder as cmPlaceholder } from '@codemirror/view'
import { indentUnit } from '@codemirror/language'
import { linter as cmLinter, lintGutter, type Diagnostic } from '@codemirror/lint'
import { openSearchPanel, search } from '@codemirror/search'
import Button from '../Button.vue'
import Icon from '../Icon.vue'
import Spinner from '../Spinner.vue'
import { useFormFieldContext } from '../form-field-context'
import { createCloudscapeEditorTheme } from './theme'
import type {
  CodeEditorDiagnostic,
  CodeEditorLinter,
  CodeEditorMode,
} from './types'

const LANGUAGE_LABELS: Record<string, string> = {
  json: 'JSON',
  yaml: 'YAML',
  yml: 'YAML',
  markdown: 'Markdown',
  md: 'Markdown',
  plaintext: 'Plain text',
  text: 'Plain text',
}

const props = withDefaults(
  defineProps<{
    modelValue?: string
    language?: string
    languageLabel?: string
    languageExtension?: Extension
    height?: number | string
    minHeight?: number
    resizable?: boolean
    readonly?: boolean
    invalid?: boolean
    warning?: boolean
    placeholder?: string
    loading?: boolean
    errorState?: string
    errorStateRecoveryText?: string
    lint?: boolean
    linter?: CodeEditorLinter
    extensions?: Extension[]
    wrapLines?: boolean
    lineNumbers?: boolean
    fontFamily?: 'mono' | 'sans'
    showStatusBar?: boolean
    previewable?: boolean
    mode?: CodeEditorMode
    editTabLabel?: string
    previewTabLabel?: string
    controlId?: string
    ariaLabel?: string
    ariaLabelledby?: string
    ariaDescribedby?: string
  }>(),
  {
    modelValue: '',
    language: 'plaintext',
    languageLabel: undefined,
    languageExtension: undefined,
    height: 360,
    minHeight: 160,
    resizable: true,
    readonly: false,
    invalid: undefined,
    warning: undefined,
    placeholder: '',
    loading: false,
    errorState: undefined,
    errorStateRecoveryText: '重试',
    lint: true,
    linter: undefined,
    extensions: () => [],
    wrapLines: true,
    lineNumbers: true,
    fontFamily: 'mono',
    showStatusBar: true,
    previewable: false,
    mode: undefined,
    editTabLabel: '编辑',
    previewTabLabel: '预览',
    controlId: undefined,
    ariaLabel: '代码编辑器',
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
  }
)

const fieldContext = useFormFieldContext(() => ({
  controlId: props.controlId,
  invalid: props.invalid,
  warning: props.warning,
  ariaLabel: props.ariaLabel,
  ariaLabelledby: props.ariaLabelledby,
  ariaDescribedby: props.ariaDescribedby,
}))

const isInvalid = computed(() => Boolean(fieldContext.value.invalid))
const isWarning = computed(() => Boolean(fieldContext.value.warning && !fieldContext.value.invalid))

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'update:mode', mode: CodeEditorMode): void
  (e: 'validate', diagnostics: CodeEditorDiagnostic[]): void
  (e: 'lint', errors: number, warnings: number): void
  (e: 'resize', height: number): void
  (e: 'recovery-click'): void
}>()

const slots = useSlots()
const editorHostRef = ref<HTMLDivElement | null>(null)
let view: EditorView | null = null
let applyingExternal = false

const languageCompartment = new Compartment()
const themeCompartment = new Compartment()
const wrapCompartment = new Compartment()
const readOnlyCompartment = new Compartment()
const lintCompartment = new Compartment()
const extraCompartment = new Compartment()

const cursorRow = ref(1)
const cursorCol = ref(1)
const diagnostics = ref<CodeEditorDiagnostic[]>([])
const paneTab = ref<'hidden' | 'error' | 'warning'>('hidden')

// 编辑 / 预览单框切换
const internalMode = ref<CodeEditorMode>(props.mode ?? 'edit')
watch(
  () => props.mode,
  (next) => {
    if (next) internalMode.value = next
  }
)

const hasPreview = computed(() => props.previewable || Boolean(slots.preview))
const hasHeader = computed(() => hasPreview.value || Boolean(slots.toolbar))
const activeMode = computed<CodeEditorMode>(() => (hasPreview.value ? internalMode.value : 'edit'))

function setMode(next: CodeEditorMode) {
  if (internalMode.value === next) return
  internalMode.value = next
  emit('update:mode', next)
}

// 监听全局暗色类变化（html.dark / data-awsui-mode="dark"）
const documentIsDark = ref(false)
let darkObserver: MutationObserver | null = null

function readDocumentDark(): boolean {
  if (typeof document === 'undefined') return false
  const el = document.documentElement
  return el.classList.contains('dark') || el.getAttribute('data-awsui-mode') === 'dark'
}

// 高度管理
function parseInitialHeight(h: number | string): number {
  if (typeof h === 'number' && Number.isFinite(h)) return Math.max(props.minHeight, h)
  const parsed = Number.parseInt(String(h), 10)
  return Number.isFinite(parsed) ? Math.max(props.minHeight, parsed) : 360
}

const editorHeightPx = ref(parseInitialHeight(props.height))
watch(
  () => props.height,
  (h) => {
    editorHeightPx.value = parseInitialHeight(h)
  }
)

const displayLanguageLabel = computed(() => {
  if (props.languageLabel) return props.languageLabel
  const key = (props.language || '').trim().toLowerCase()
  return LANGUAGE_LABELS[key] ?? (key ? key.toUpperCase() : 'Plain text')
})

const errorItems = computed(() => diagnostics.value.filter((d) => d.severity === 'error'))
const warningItems = computed(() => diagnostics.value.filter((d) => d.severity === 'warning'))
const activePaneItems = computed(() =>
  paneTab.value === 'error'
    ? errorItems.value
    : paneTab.value === 'warning'
    ? warningItems.value
    : []
)

// 内置 JSON 基础校验（外部传入 props.linter 时优先使用外部）
function defaultJsonLinter(src: string): CodeEditorDiagnostic[] {
  if (!src.trim()) return []
  try {
    JSON.parse(src)
    return []
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err)
    let line = 1
    const lc = raw.match(/line (\d+)/i)
    if (lc) {
      line = Number(lc[1])
    } else {
      const pos = raw.match(/position (\d+)/i)
      if (pos) {
        const idx = Math.min(Number(pos[1]), src.length)
        line = src.slice(0, idx).split('\n').length
      }
    }
    return [{ line, severity: 'error', message: raw }]
  }
}

function buildLintExtension(): Extension {
  if (!props.lint) return []
  const sourceFn = cmLinter(
    async (editorView): Promise<Diagnostic[]> => {
      const src = editorView.state.doc.toString()
      let raw: CodeEditorDiagnostic[] = []
      if (props.linter) {
        raw = await props.linter(src, props.language)
      } else if (props.language.toLowerCase() === 'json') {
        raw = defaultJsonLinter(src)
      }
      diagnostics.value = raw
      const errs = raw.filter((d) => d.severity === 'error').length
      const warns = raw.filter((d) => d.severity === 'warning').length
      if (errs === 0 && paneTab.value === 'error') paneTab.value = 'hidden'
      if (warns === 0 && paneTab.value === 'warning') paneTab.value = 'hidden'
      emit('validate', raw)
      emit('lint', errs, warns)

      const totalLines = editorView.state.doc.lines
      return raw.map((d) => {
        const ln = Math.min(Math.max(1, Math.floor(d.line || 1)), totalLines)
        const lineInfo = editorView.state.doc.line(ln)
        return {
          from: lineInfo.from,
          to: lineInfo.to,
          severity: d.severity,
          message: d.message,
        }
      })
    },
    { delay: 300 }
  )
  return [sourceFn, lintGutter()]
}

function createEditor() {
  if (!editorHostRef.value) return
  if (view) {
    view.destroy()
    view = null
  }

  const updateListener = EditorView.updateListener.of((u) => {
    if (u.selectionSet || u.docChanged) {
      const head = u.state.selection.main.head
      const line = u.state.doc.lineAt(head)
      cursorRow.value = line.number
      cursorCol.value = head - line.from + 1
    }
    if (u.docChanged && !applyingExternal) {
      emit('update:modelValue', u.state.doc.toString())
    }
  })

  const state = EditorState.create({
    doc: props.modelValue ?? '',
    extensions: [
      basicSetup,
      indentUnit.of('  '),
      search({ top: true }),
      props.placeholder ? cmPlaceholder(props.placeholder) : [],
      EditorView.contentAttributes.of({ 'aria-label': props.ariaLabel }),
      languageCompartment.of(props.languageExtension ?? []),
      themeCompartment.of(createCloudscapeEditorTheme(documentIsDark.value, props.fontFamily)),
      wrapCompartment.of(props.wrapLines ? EditorView.lineWrapping : []),
      readOnlyCompartment.of([
        EditorState.readOnly.of(props.readonly),
        EditorView.editable.of(!props.readonly),
      ]),
      lintCompartment.of(buildLintExtension()),
      extraCompartment.of(props.extensions ?? []),
      updateListener,
    ],
  })

  view = new EditorView({
    state,
    parent: editorHostRef.value,
  })
}

watch(
  () => props.modelValue,
  (val) => {
    if (!view) return
    const next = val ?? ''
    const current = view.state.doc.toString()
    if (next === current) return
    applyingExternal = true
    view.dispatch({
      changes: { from: 0, to: current.length, insert: next },
    })
    applyingExternal = false
  }
)

watch(
  () => props.languageExtension,
  (ext) => {
    if (!view) return
    view.dispatch({
      effects: languageCompartment.reconfigure(ext ?? []),
    })
  }
)

watch([documentIsDark, () => props.fontFamily], ([dark, fontMode]) => {
  if (!view) return
  view.dispatch({
    effects: themeCompartment.reconfigure(createCloudscapeEditorTheme(dark, fontMode)),
  })
})

watch(
  () => props.wrapLines,
  (wrap) => {
    if (!view) return
    view.dispatch({
      effects: wrapCompartment.reconfigure(wrap ? EditorView.lineWrapping : []),
    })
  }
)

watch(
  () => props.readonly,
  (ro) => {
    if (!view) return
    view.dispatch({
      effects: readOnlyCompartment.reconfigure([
        EditorState.readOnly.of(ro),
        EditorView.editable.of(!ro),
      ]),
    })
  }
)

watch(
  [() => props.lint, () => props.linter],
  () => {
    if (!view) return
    view.dispatch({
      effects: lintCompartment.reconfigure(buildLintExtension()),
    })
  }
)

watch(
  () => props.extensions,
  (exts) => {
    if (!view) return
    view.dispatch({
      effects: extraCompartment.reconfigure(exts ?? []),
    })
  }
)

function togglePane(tab: 'error' | 'warning') {
  paneTab.value = paneTab.value === tab ? 'hidden' : tab
}

function jumpToDiagnostic(item: CodeEditorDiagnostic) {
  if (!view) return
  const ln = Math.min(Math.max(1, Math.floor(item.line || 1)), view.state.doc.lines)
  const lineInfo = view.state.doc.line(ln)
  const col = Math.max(0, (item.column ?? 1) - 1)
  const pos = Math.min(lineInfo.from + col, lineInfo.to)
  view.dispatch({
    selection: { anchor: pos },
    scrollIntoView: true,
  })
  view.focus()
}

function openSearch() {
  if (!view) return
  if (activeMode.value !== 'edit') setMode('edit')
  openSearchPanel(view)
  view.focus()
}

// 底部拖拽调高
function onResizeStart(e: MouseEvent) {
  if (!props.resizable) return
  e.preventDefault()
  const startY = e.clientY
  const startHeight = editorHeightPx.value
  const onMove = (ev: MouseEvent) => {
    const next = Math.max(props.minHeight, Math.round(startHeight + (ev.clientY - startY)))
    editorHeightPx.value = next
    emit('resize', next)
  }
  const onUp = () => {
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
  }
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
}

onMounted(() => {
  documentIsDark.value = readDocumentDark()
  if (typeof MutationObserver !== 'undefined') {
    darkObserver = new MutationObserver(() => {
      documentIsDark.value = readDocumentDark()
    })
    darkObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-awsui-mode'],
    })
  }
  createEditor()
})

onBeforeUnmount(() => {
  darkObserver?.disconnect()
  darkObserver = null
  view?.destroy()
  view = null
})

defineExpose({
  focus: () => view?.focus(),
  openSearch,
  setMode,
  getView: () => view,
})
</script>

<template>
  <div
    :id="fieldContext.controlId"
    class="cs-code-editor"
    :class="{
      'is-dark': documentIsDark,
      'is-invalid': isInvalid,
      'is-warning': isWarning,
      'no-line-numbers': !lineNumbers,
      'font-sans': fontFamily === 'sans',
    }"
    :aria-invalid="isInvalid ? 'true' : undefined"
    :aria-labelledby="fieldContext.ariaLabelledby"
    :aria-describedby="fieldContext.ariaDescribedby"
  >
    <!-- 顶部栏：仿 GitHub Release 编辑 / 预览单框切换 + 工具栏插槽 -->
    <div v-if="hasHeader" class="cs-ce-header">
      <div v-if="hasPreview" class="cs-ce-mode-tabs" role="tablist" aria-label="编辑器视图切换">
        <button
          type="button"
          role="tab"
          class="cs-ce-mode-tab"
          :class="{ 'is-active': activeMode === 'edit' }"
          :aria-selected="activeMode === 'edit'"
          @click="setMode('edit')"
        >
          {{ editTabLabel }}
        </button>
        <button
          type="button"
          role="tab"
          class="cs-ce-mode-tab"
          :class="{ 'is-active': activeMode === 'preview' }"
          :aria-selected="activeMode === 'preview'"
          @click="setMode('preview')"
        >
          {{ previewTabLabel }}
        </button>
      </div>
      <div v-if="$slots.toolbar" v-show="activeMode === 'edit'" class="cs-ce-header-toolbar">
        <slot name="toolbar" :mode="activeMode" />
      </div>
    </div>

    <!-- 主体包装（支持无状态栏时右下角拖拽调高） -->
    <div class="cs-ce-body-wrap">
      <!-- 加载态 -->
      <div v-if="loading" class="cs-ce-overlay" :style="{ height: `${editorHeightPx}px` }">
        <Spinner />
        <span>正在加载编辑器...</span>
      </div>

      <!-- 错误恢复态 -->
      <div v-else-if="errorState" class="cs-ce-overlay is-error" :style="{ height: `${editorHeightPx}px` }">
        <Icon name="status-negative" />
        <span>{{ errorState }}</span>
        <Button type="button" variant="normal" @click="emit('recovery-click')">
          {{ errorStateRecoveryText }}
        </Button>
      </div>

      <!-- 编辑器主体 -->
      <div
        v-show="!loading && !errorState && activeMode === 'edit'"
        ref="editorHostRef"
        class="cs-ce-editor-host"
        :style="{ height: `${editorHeightPx}px` }"
      />

      <!-- 预览主体（复用同一个文本框尺寸与边框） -->
      <div
        v-if="!loading && !errorState && hasPreview && activeMode === 'preview'"
        class="cs-ce-preview"
        :style="{ height: `${editorHeightPx}px` }"
      >
        <slot name="preview" />
      </div>

      <!-- 无状态栏时的右下角拖拽柄 -->
      <div
        v-if="!showStatusBar && resizable && !loading && !errorState"
        class="cs-ce-floating-resize"
        title="拖动调整编辑器高度"
        aria-label="调整编辑器高度"
        @mousedown="onResizeStart"
      >
        <Icon name="resize-area" size="small" />
      </div>
    </div>

    <!-- 错误/警告展开面板 -->
    <div
      v-if="showStatusBar && activeMode === 'edit' && paneTab !== 'hidden' && activePaneItems.length > 0"
      class="cs-ce-pane"
    >
      <div class="cs-ce-pane-header">
        <span class="cs-ce-pane-title">
          {{ paneTab === 'error' ? `错误 (${errorItems.length})` : `警告 (${warningItems.length})` }}
        </span>
        <button
          type="button"
          class="cs-ce-icon-btn"
          aria-label="关闭诊断面板"
          @click="paneTab = 'hidden'"
        >
          <Icon name="close" size="small" />
        </button>
      </div>
      <ul class="cs-ce-pane-list">
        <li v-for="(item, idx) in activePaneItems" :key="`${item.line}-${idx}`">
          <button type="button" class="cs-ce-pane-item" @click="jumpToDiagnostic(item)">
            <Icon
              :name="item.severity === 'error' ? 'status-negative' : 'status-warning'"
              size="small"
              :class="item.severity === 'error' ? 'is-err' : 'is-warn'"
            />
            <span class="cs-ce-pane-loc">第 {{ item.line }} 行</span>
            <span class="cs-ce-pane-msg">{{ item.message }}</span>
          </button>
        </li>
      </ul>
    </div>

    <!-- Cloudscape 底部状态栏 -->
    <div v-if="showStatusBar" class="cs-ce-status-bar">
      <div class="cs-ce-status-left">
        <span class="cs-ce-lang">{{ displayLanguageLabel }}</span>
        <span class="cs-ce-sep" aria-hidden="true">|</span>
        <span class="cs-ce-cursor">行 {{ cursorRow }}, 列 {{ cursorCol }}</span>
        <template v-if="lint">
          <span class="cs-ce-sep" aria-hidden="true">|</span>
          <button
            type="button"
            class="cs-ce-tab-btn"
            :class="{ 'is-active': paneTab === 'error', 'has-items': errorItems.length > 0 }"
            :disabled="errorItems.length === 0"
            @click="togglePane('error')"
          >
            <Icon name="status-negative" size="small" />
            <span>{{ errorItems.length }} 错误</span>
          </button>
          <button
            type="button"
            class="cs-ce-tab-btn"
            :class="{ 'is-active': paneTab === 'warning', 'has-items': warningItems.length > 0 }"
            :disabled="warningItems.length === 0"
            @click="togglePane('warning')"
          >
            <Icon name="status-warning" size="small" />
            <span>{{ warningItems.length }} 警告</span>
          </button>
        </template>
      </div>

      <div class="cs-ce-status-right">
        <button
          type="button"
          class="cs-ce-icon-btn"
          title="查找与替换 (Ctrl+F)"
          aria-label="查找与替换"
          @click="openSearch"
        >
          <Icon name="search" size="small" />
        </button>
        <div
          v-if="resizable"
          class="cs-ce-resize-handle"
          title="拖动调整编辑器高度"
          aria-label="调整编辑器高度"
          @mousedown="onResizeStart"
        >
          <Icon name="resize-area" size="small" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cs-code-editor {
  display: flex;
  flex-direction: column;
  inline-size: 100%;
  border: 1px solid var(--color-border-input-default-jtkw9d, #7d8998);
  border-radius: var(--border-radius-input-k1q34z, 8px);
  overflow: hidden;
  background: var(--color-background-container-content-mjfil9, #ffffff);
  box-sizing: border-box;
}

.cs-code-editor.is-dark {
  background: #0f141a;
}

.cs-code-editor:focus-within {
  border-color: var(--color-border-input-focused-ppoq5z, #006ce0);
  box-shadow: 0 0 0 1px var(--color-border-input-focused-ppoq5z, #006ce0);
}

.cs-code-editor.is-invalid {
  border-color: var(--color-text-status-error-ri38gt, #db0000);
  border-inline-start-width: var(--border-invalid-width-b183os, 8px);
}

.cs-code-editor.is-warning {
  border-color: var(--color-text-status-warning-fabq6h, #855900);
  border-inline-start-width: var(--border-invalid-width-b183os, 8px);
}

.cs-code-editor.is-invalid:focus-within {
  border-color: var(--color-text-status-error-ri38gt, #db0000);
  box-shadow: 0 0 0 var(--border-control-invalid-focus-ring-shadow-spread-bl5nmx, 2px)
    var(--color-border-item-focused-sewkzn, #006ce0);
}

.cs-code-editor.is-warning:focus-within {
  border-color: var(--color-text-status-warning-fabq6h, #855900);
  box-shadow: 0 0 0 var(--border-control-invalid-focus-ring-shadow-spread-bl5nmx, 2px)
    var(--color-border-item-focused-sewkzn, #006ce0);
}

/* 顶部栏（仿 GitHub Release Write / Preview） */
.cs-ce-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 10px 0;
  min-block-size: 40px;
  border-block-end: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
  background: var(--color-background-container-header-e7q1s3, #f9fafb);
  user-select: none;
}

.cs-code-editor.is-dark .cs-ce-header {
  background: #161d26;
  border-block-end-color: #2a3441;
}

.cs-ce-mode-tabs {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  align-self: stretch;
}

.cs-ce-mode-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 6px 14px 7px;
  margin-block-end: -1px;
  border: 1px solid transparent;
  border-block-end: 1px solid transparent;
  border-radius: 6px 6px 0 0;
  background: transparent;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: color 0.15s ease;
}

.cs-ce-mode-tab:hover:not(.is-active) {
  color: var(--color-text-body-default-b2us04, #0f141a);
}

.cs-code-editor.is-dark .cs-ce-mode-tab:hover:not(.is-active) {
  color: #e9ebed;
}

.cs-ce-mode-tab.is-active {
  color: var(--color-text-body-default-b2us04, #0f141a);
  background: #ffffff;
  border-color: var(--color-border-divider-default-diwd4w, #d5dbdb);
  border-block-end-color: #ffffff;
}

.cs-code-editor.is-dark .cs-ce-mode-tab.is-active {
  color: #e9ebed;
  background: #0f141a;
  border-color: #2a3441;
  border-block-end-color: #0f141a;
}

.cs-ce-header-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  margin-inline-start: auto;
  padding-block-end: 6px;
}

.cs-ce-body-wrap {
  position: relative;
  inline-size: 100%;
}

.cs-ce-editor-host {
  inline-size: 100%;
  min-block-size: 120px;
  overflow: hidden;
}

.cs-code-editor.no-line-numbers :deep(.cm-gutters) {
  display: none;
}

.cs-code-editor.no-line-numbers :deep(.cm-content) {
  padding: 12px 14px;
}

.cs-code-editor.font-sans :deep(.cm-editor) {
  font-family: var(--font-family-base-c9u5cr, "Open Sans", -apple-system, BlinkMacSystemFont, sans-serif);
  font-size: 14px;
}

.cs-code-editor.font-sans :deep(.cm-scroller) {
  line-height: 1.65;
}

.cs-ce-preview {
  inline-size: 100%;
  min-block-size: 120px;
  padding: 14px 16px;
  overflow-y: auto;
  box-sizing: border-box;
  background: #ffffff;
  color: var(--color-text-body-default-b2us04, #0f141a);
}

.cs-code-editor.is-dark .cs-ce-preview {
  background: #0f141a;
  color: #e9ebed;
}

.cs-ce-floating-resize {
  position: absolute;
  inset-inline-end: 4px;
  inset-block-end: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 20px;
  block-size: 20px;
  cursor: ns-resize;
  color: var(--color-text-body-secondary-66ygbb, #687078);
  opacity: 0.65;
  z-index: 2;
}

.cs-ce-floating-resize:hover {
  opacity: 1;
}

.cs-ce-overlay {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
  font-size: 13px;
}

.cs-ce-overlay.is-error {
  color: var(--color-text-status-error-ri38gt, #d91515);
}

.cs-ce-pane {
  border-block-start: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
  background: var(--color-background-container-content-mjfil9, #ffffff);
  max-block-size: 180px;
  display: flex;
  flex-direction: column;
}

.cs-ce-pane-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  border-block-end: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-body-default-b2us04, #0f141a);
}

.cs-ce-pane-list {
  list-style: none;
  margin: 0;
  padding: 4px 0;
  overflow-y: auto;
}

.cs-ce-pane-item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  inline-size: 100%;
  padding: 5px 12px;
  border: none;
  background: transparent;
  color: var(--color-text-body-default-b2us04, #0f141a);
  font-size: 12px;
  text-align: start;
  cursor: pointer;
}

.cs-ce-pane-item:hover {
  background: var(--color-background-dropdown-item-hover-pvfsrg, #f3f3f7);
}

.cs-ce-pane-item .is-err {
  color: var(--color-text-status-error-ri38gt, #d91515);
  flex-shrink: 0;
}

.cs-ce-pane-item .is-warn {
  color: var(--color-text-status-warning-fabq6h, #8d6605);
  flex-shrink: 0;
}

.cs-ce-pane-loc {
  font-weight: 600;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
  flex-shrink: 0;
}

.cs-ce-pane-msg {
  word-break: break-word;
}

.cs-ce-status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-block-size: 32px;
  padding: 0 10px;
  border-block-start: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
  background: var(--color-background-container-content-mjfil9, #f9fafb);
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
  font-size: 12px;
  user-select: none;
  flex-wrap: wrap;
}

.cs-code-editor.is-dark .cs-ce-status-bar {
  background: #161d26;
  border-block-start-color: #2a3441;
}

.cs-ce-status-left,
.cs-ce-status-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.cs-ce-lang {
  font-weight: 600;
  color: var(--color-text-body-default-b2us04, #0f141a);
}

.cs-ce-sep {
  opacity: 0.4;
}

.cs-ce-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: transparent;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
  font-size: 12px;
  padding: 2px 6px;
  border-radius: 4px;
  cursor: pointer;
}

.cs-ce-tab-btn:disabled {
  cursor: default;
  opacity: 0.55;
}

.cs-ce-tab-btn.has-items {
  color: var(--color-text-body-default-b2us04, #0f141a);
  font-weight: 600;
}

.cs-ce-tab-btn.is-active,
.cs-ce-tab-btn:hover:not(:disabled) {
  background: var(--color-background-dropdown-item-hover-pvfsrg, #e9ebed);
}

.cs-ce-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 24px;
  block-size: 24px;
  border: none;
  background: transparent;
  color: var(--color-text-interactive-default-pauydh, #424650);
  border-radius: 4px;
  cursor: pointer;
}

.cs-ce-icon-btn:hover {
  color: var(--color-text-interactive-hover-zj1911, #0f141a);
  background: var(--color-background-dropdown-item-hover-pvfsrg, #e9ebed);
}

.cs-ce-resize-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 20px;
  block-size: 20px;
  cursor: ns-resize;
  color: var(--color-text-interactive-default-pauydh, #424650);
}
</style>
