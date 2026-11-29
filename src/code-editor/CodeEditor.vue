<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { basicSetup } from 'codemirror'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { EditorView, placeholder as cmPlaceholder } from '@codemirror/view'
import { LanguageDescription, indentUnit } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { linter as cmLinter, lintGutter, type Diagnostic } from '@codemirror/lint'
import { openSearchPanel, search } from '@codemirror/search'
import Button from '../Button.vue'
import Checkbox from '../Checkbox.vue'
import FormField from '../FormField.vue'
import Icon from '../Icon.vue'
import Modal from '../Modal.vue'
import Select from '../Select.vue'
import Spinner from '../Spinner.vue'
import { createCloudscapeEditorTheme } from './theme'
import type {
  CodeEditorDiagnostic,
  CodeEditorLinter,
  CodeEditorPreferences,
  CodeEditorThemeMode,
} from './types'

const props = withDefaults(
  defineProps<{
    modelValue?: string
    language?: string
    languageLabel?: string
    height?: number | string
    minHeight?: number
    resizable?: boolean
    readonly?: boolean
    placeholder?: string
    loading?: boolean
    errorState?: string
    errorStateRecoveryText?: string
    lint?: boolean
    linter?: CodeEditorLinter
    extensions?: Extension[]
    preferences?: Partial<CodeEditorPreferences>
    showStatusBar?: boolean
    ariaLabel?: string
  }>(),
  {
    modelValue: '',
    language: 'plaintext',
    languageLabel: undefined,
    height: 360,
    minHeight: 160,
    resizable: true,
    readonly: false,
    placeholder: '',
    loading: false,
    errorState: undefined,
    errorStateRecoveryText: '重试',
    lint: true,
    linter: undefined,
    extensions: () => [],
    preferences: undefined,
    showStatusBar: true,
    ariaLabel: '代码编辑器',
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'update:preferences', prefs: CodeEditorPreferences): void
  (e: 'validate', diagnostics: CodeEditorDiagnostic[]): void
  (e: 'lint', errors: number, warnings: number): void
  (e: 'resize', height: number): void
  (e: 'recovery-click'): void
}>()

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
const prefsModalOpen = ref(false)

const internalPrefs = ref<CodeEditorPreferences>({
  wrapLines: props.preferences?.wrapLines ?? true,
  theme: props.preferences?.theme ?? 'auto',
})

watch(
  () => props.preferences,
  (next) => {
    if (!next) return
    internalPrefs.value = {
      wrapLines: next.wrapLines ?? internalPrefs.value.wrapLines,
      theme: next.theme ?? internalPrefs.value.theme,
    }
  },
  { deep: true }
)

const draftWrapLines = ref(true)
const draftTheme = ref<CodeEditorThemeMode>('auto')

// 监听全局暗色类变化（html.dark / data-awsui-mode="dark"）
const documentIsDark = ref(false)
let darkObserver: MutationObserver | null = null

function readDocumentDark(): boolean {
  if (typeof document === 'undefined') return false
  const el = document.documentElement
  return el.classList.contains('dark') || el.getAttribute('data-awsui-mode') === 'dark'
}

const effectiveDark = computed(() => {
  if (internalPrefs.value.theme === 'dark') return true
  if (internalPrefs.value.theme === 'light') return false
  return documentIsDark.value
})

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
  const matched = LanguageDescription.matchLanguageName(languages, props.language, true)
  return matched ? matched.name : props.language.toUpperCase()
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

async function loadLanguageExtension(lang: string): Promise<Extension> {
  const normalized = (lang || '').trim().toLowerCase()
  if (!normalized || normalized === 'plaintext' || normalized === 'text') return []
  const desc = LanguageDescription.matchLanguageName(languages, normalized, true)
  if (!desc) return []
  try {
    return await desc.load()
  } catch {
    return []
  }
}

let langLoadSeq = 0
async function applyLanguage(lang: string) {
  const seq = ++langLoadSeq
  const ext = await loadLanguageExtension(lang)
  if (seq !== langLoadSeq || !view) return
  view.dispatch({ effects: languageCompartment.reconfigure(ext) })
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
      languageCompartment.of([]),
      themeCompartment.of(createCloudscapeEditorTheme(effectiveDark.value)),
      wrapCompartment.of(internalPrefs.value.wrapLines ? EditorView.lineWrapping : []),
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

  void applyLanguage(props.language)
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
  () => props.language,
  (lang) => {
    void applyLanguage(lang)
  }
)

watch(effectiveDark, (dark) => {
  if (!view) return
  view.dispatch({
    effects: themeCompartment.reconfigure(createCloudscapeEditorTheme(dark)),
  })
})

watch(
  () => internalPrefs.value.wrapLines,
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
  openSearchPanel(view)
  view.focus()
}

function openPreferences() {
  draftWrapLines.value = internalPrefs.value.wrapLines
  draftTheme.value = internalPrefs.value.theme
  prefsModalOpen.value = true
}

function savePreferences() {
  const next: CodeEditorPreferences = {
    wrapLines: draftWrapLines.value,
    theme: draftTheme.value,
  }
  internalPrefs.value = next
  emit('update:preferences', next)
  prefsModalOpen.value = false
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

const themeOptions = [
  { label: '跟随系统（默认）', value: 'auto' },
  { label: '浅色主题', value: 'light' },
  { label: '深色主题', value: 'dark' },
]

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
  getView: () => view,
})
</script>

<template>
  <div class="cs-code-editor" :class="{ 'is-dark': effectiveDark }">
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
      v-show="!loading && !errorState"
      ref="editorHostRef"
      class="cs-ce-editor-host"
      :style="{ height: `${editorHeightPx}px` }"
    />

    <!-- 错误/警告展开面板 -->
    <div v-if="showStatusBar && paneTab !== 'hidden' && activePaneItems.length > 0" class="cs-ce-pane">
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
        <button
          type="button"
          class="cs-ce-icon-btn"
          title="编辑器偏好设置"
          aria-label="编辑器偏好设置"
          @click="openPreferences"
        >
          <Icon name="settings" size="small" />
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

    <!-- 偏好设置弹窗 -->
    <Modal v-model:visible="prefsModalOpen" header="编辑器偏好设置" size="small">
      <div class="cs-ce-prefs-form">
        <FormField label="主题">
          <Select
            :model-value="draftTheme"
            :options="themeOptions"
            @update:model-value="(v) => (draftTheme = (Array.isArray(v) ? v[0] : v) as CodeEditorThemeMode)"
          />
        </FormField>
        <Checkbox v-model="draftWrapLines">自动换行</Checkbox>
      </div>
      <template #footer>
        <div class="cs-ce-prefs-footer">
          <Button type="button" variant="link" @click="prefsModalOpen = false">取消</Button>
          <Button type="button" variant="primary" @click="savePreferences">确认</Button>
        </div>
      </template>
    </Modal>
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

.cs-code-editor:focus-within {
  border-color: var(--color-border-input-focused-ppoq5z, #006ce0);
  box-shadow: 0 0 0 1px var(--color-border-input-focused-ppoq5z, #006ce0);
}

.cs-ce-editor-host {
  inline-size: 100%;
  min-block-size: 120px;
  overflow: hidden;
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

.cs-ce-prefs-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cs-ce-prefs-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
