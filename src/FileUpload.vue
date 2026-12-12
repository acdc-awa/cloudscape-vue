<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Button from './Button.vue'
import Icon from './Icon.vue'
import { useFormFieldContext } from './form-field-context'

export type FileUploadDropzoneMode = 'auto' | 'always' | 'none'
export type FileUploadTokenAlignment = 'vertical' | 'horizontal'
export type FileUploadButtonVariant = 'normal' | 'primary' | 'icon'

export interface FileUploadI18nStrings {
  uploadButtonText?: (multiple: boolean) => string
  dropzoneText?: (multiple: boolean) => string
  removeFileAriaLabel?: (fileIndex: number, fileName: string) => string
  limitShowMore?: (hiddenCount: number) => string
  limitShowFewer?: string
  formatFileSize?: (bytes: number) => string
  formatFileLastModified?: (date: Date) => string
}

const props = withDefaults(
  defineProps<{
    modelValue?: File[]
    multiple?: boolean
    accept?: string
    disabled?: boolean
    invalid?: boolean
    warning?: boolean
    dropzone?: FileUploadDropzoneMode
    buttonText?: string
    dropzoneText?: string
    buttonVariant?: FileUploadButtonVariant
    showIcon?: boolean
    iconName?: string
    constraintText?: string
    errorText?: string
    warningText?: string
    fileErrors?: (string | null | undefined)[]
    fileWarnings?: (string | null | undefined)[]
    showFileSize?: boolean
    showFileLastModified?: boolean
    showFileThumbnail?: boolean
    tokenLimit?: number
    fileTokenAlignment?: FileUploadTokenAlignment
    hideTokens?: boolean
    controlId?: string
    ariaLabel?: string
    ariaLabelledby?: string
    ariaDescribedby?: string
    i18nStrings?: FileUploadI18nStrings
  }>(),
  {
    modelValue: () => [],
    multiple: false,
    accept: undefined,
    disabled: false,
    invalid: undefined,
    warning: undefined,
    dropzone: 'auto',
    buttonText: undefined,
    dropzoneText: undefined,
    buttonVariant: 'normal',
    showIcon: true,
    iconName: 'upload',
    constraintText: undefined,
    errorText: undefined,
    warningText: undefined,
    fileErrors: undefined,
    fileWarnings: undefined,
    showFileSize: true,
    showFileLastModified: false,
    showFileThumbnail: false,
    tokenLimit: undefined,
    fileTokenAlignment: 'vertical',
    hideTokens: false,
    controlId: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
    i18nStrings: undefined,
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

const isInvalid = computed(() => Boolean(fieldContext.value.invalid || props.errorText))
const isWarning = computed(() => Boolean(!isInvalid.value && (fieldContext.value.warning || props.warningText)))

const emit = defineEmits<{
  (e: 'update:modelValue', files: File[]): void
  (e: 'change', files: File[]): void
}>()

const inputRef = ref<HTMLInputElement | null>(null)
const isWindowDragging = ref(false)
const isDropzoneHovered = ref(false)
const expanded = ref(false)
let windowDragDepth = 0

const files = computed(() => props.modelValue ?? [])

const effectiveButtonText = computed(() => {
  if (props.buttonText) return props.buttonText
  if (props.i18nStrings?.uploadButtonText) return props.i18nStrings.uploadButtonText(props.multiple)
  return props.multiple ? '选择文件' : '选择文件'
})

const effectiveDropzoneText = computed(() => {
  if (props.dropzoneText) return props.dropzoneText
  if (props.i18nStrings?.dropzoneText) return props.i18nStrings.dropzoneText(props.multiple)
  return props.multiple ? '将文件拖放到此处上传' : '将单个文件拖放到此处上传'
})

const showDropzone = computed(() => {
  if (props.disabled || props.dropzone === 'none') return false
  if (props.dropzone === 'always') return true
  return isWindowDragging.value
})

const visibleFiles = computed(() => {
  if (!props.tokenLimit || props.tokenLimit <= 0 || expanded.value) {
    return files.value
  }
  return files.value.slice(0, props.tokenLimit)
})

const hiddenCount = computed(() => {
  if (!props.tokenLimit || props.tokenLimit <= 0) return 0
  return Math.max(0, files.value.length - props.tokenLimit)
})

// 缩略图 ObjectURL 缓存（随 files 变化自动创建与释放）
const thumbnailUrls = ref<Map<File, string>>(new Map())

function syncThumbnails(list: File[]) {
  const prev = thumbnailUrls.value
  const next = new Map<File, string>()
  if (props.showFileThumbnail && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    for (const file of list) {
      if (file.type && file.type.startsWith('image/')) {
        const existing = prev.get(file)
        next.set(file, existing ?? URL.createObjectURL(file))
      }
    }
  }
  for (const [file, url] of prev.entries()) {
    if (!next.has(file) && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url)
    }
  }
  thumbnailUrls.value = next
}

watch(
  [files, () => props.showFileThumbnail],
  ([list]) => {
    syncThumbnails(list)
  },
  { immediate: true }
)

function defaultFormatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function defaultFormatDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`
}

function formatSize(bytes: number): string {
  return props.i18nStrings?.formatFileSize
    ? props.i18nStrings.formatFileSize(bytes)
    : defaultFormatSize(bytes)
}

function formatLastModified(ts: number): string {
  const d = new Date(ts)
  return props.i18nStrings?.formatFileLastModified
    ? props.i18nStrings.formatFileLastModified(d)
    : defaultFormatDate(d)
}

function triggerFileSelect() {
  if (props.disabled) return
  inputRef.value?.click()
}

function applyIncomingFiles(incoming: File[]) {
  if (props.disabled || incoming.length === 0) return
  const next = props.multiple ? [...files.value, ...incoming] : [incoming[0]]
  emit('update:modelValue', next)
  emit('change', next)
}

function onInputChange(e: Event) {
  const input = e.target as HTMLInputElement
  const picked = Array.from(input.files ?? [])
  applyIncomingFiles(picked)
  input.value = ''
}

function onRemoveFile(index: number) {
  if (props.disabled) return
  const next = files.value.filter((_, idx) => idx !== index)
  emit('update:modelValue', next)
  emit('change', next)
}

function onDropzoneDragOver(e: DragEvent) {
  if (props.disabled) return
  e.preventDefault()
  isDropzoneHovered.value = true
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
}

function onDropzoneDragLeave(e: DragEvent) {
  e.preventDefault()
  isDropzoneHovered.value = false
}

function onDropzoneDrop(e: DragEvent) {
  e.preventDefault()
  isDropzoneHovered.value = false
  isWindowDragging.value = false
  windowDragDepth = 0
  if (props.disabled) return
  const dropped = Array.from(e.dataTransfer?.files ?? [])
  applyIncomingFiles(dropped)
}

function onWindowDragEnter(e: DragEvent) {
  if (props.dropzone !== 'auto' || props.disabled) return
  const types = Array.from(e.dataTransfer?.types ?? [])
  if (types.includes('Files')) {
    windowDragDepth += 1
    isWindowDragging.value = true
  }
}

function onWindowDragLeave() {
  if (props.dropzone !== 'auto') return
  windowDragDepth = Math.max(0, windowDragDepth - 1)
  if (windowDragDepth === 0) {
    isWindowDragging.value = false
  }
}

function onWindowDrop() {
  if (props.dropzone !== 'auto') return
  windowDragDepth = 0
  isWindowDragging.value = false
}

onMounted(() => {
  window.addEventListener('dragenter', onWindowDragEnter)
  window.addEventListener('dragleave', onWindowDragLeave)
  window.addEventListener('drop', onWindowDrop)
})

onBeforeUnmount(() => {
  window.removeEventListener('dragenter', onWindowDragEnter)
  window.removeEventListener('dragleave', onWindowDragLeave)
  window.removeEventListener('drop', onWindowDrop)
  for (const url of thumbnailUrls.value.values()) {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url)
    }
  }
})

function getRemoveAriaLabel(index: number, name: string): string {
  return props.i18nStrings?.removeFileAriaLabel
    ? props.i18nStrings.removeFileAriaLabel(index, name)
    : `移除文件 ${name}`
}

defineExpose({
  focus: () => inputRef.value?.focus(),
  open: triggerFileSelect,
})
</script>

<template>
  <div class="cs-file-upload" :class="{ 'is-disabled': disabled, 'is-invalid': isInvalid, 'is-warning': isWarning }">
    <input
      :id="fieldContext.controlId"
      ref="inputRef"
      class="cs-file-upload-native"
      type="file"
      :multiple="multiple"
      :accept="accept"
      :disabled="disabled"
      :aria-label="ariaLabel || (fieldContext.ariaLabelledby ? undefined : effectiveButtonText)"
      :aria-labelledby="fieldContext.ariaLabelledby"
      :aria-describedby="fieldContext.ariaDescribedby"
      :aria-invalid="isInvalid ? 'true' : undefined"
      @change="onInputChange"
    />

    <!-- 触发按钮（非常驻 dropzone 时位于顶部；常驻 dropzone 时内嵌在 dropzone 内部） -->
    <div v-if="dropzone !== 'always'" class="cs-file-upload-trigger">
      <Button
        type="button"
        :variant="buttonVariant"
        :icon-name="showIcon ? iconName : undefined"
        :disabled="disabled"
        :aria-label="buttonVariant === 'icon' ? ariaLabel || effectiveButtonText : undefined"
        @click="triggerFileSelect"
      >
        <template v-if="buttonVariant !== 'icon'">
          <slot>{{ effectiveButtonText }}</slot>
        </template>
      </Button>
    </div>

    <!-- 虚线拖拽区 -->
    <div
      v-if="showDropzone"
      class="cs-file-dropzone"
      :class="{ 'is-hovered': isDropzoneHovered, 'is-always': dropzone === 'always' }"
      @dragover="onDropzoneDragOver"
      @dragleave="onDropzoneDragLeave"
      @drop="onDropzoneDrop"
    >
      <div class="cs-file-dropzone-content">
        <Icon v-if="showIcon" :name="iconName" size="medium" />
        <div class="cs-file-dropzone-text">{{ effectiveDropzoneText }}</div>
        <Button
          v-if="dropzone === 'always'"
          type="button"
          :variant="buttonVariant === 'icon' ? 'normal' : buttonVariant"
          :disabled="disabled"
          @click="triggerFileSelect"
        >
          <slot>{{ effectiveButtonText }}</slot>
        </Button>
      </div>
    </div>

    <!-- 约束与整体错误/警告 -->
    <div v-if="constraintText" class="cs-file-upload-constraint">{{ constraintText }}</div>
    <div v-if="errorText" class="cs-file-upload-msg is-error" role="alert">
      <Icon name="status-negative" size="small" />
      <span>{{ errorText }}</span>
    </div>
    <div v-else-if="warningText" class="cs-file-upload-msg is-warning">
      <Icon name="status-warning" size="small" />
      <span>{{ warningText }}</span>
    </div>

    <!-- 已选文件卡片列表 -->
    <div v-if="!hideTokens && files.length > 0" class="cs-file-tokens-wrap">
      <div
        class="cs-file-tokens"
        :class="{ 'is-horizontal': fileTokenAlignment === 'horizontal' }"
      >
        <div
          v-for="(file, idx) in visibleFiles"
          :key="`${file.name}-${file.size}-${file.lastModified}-${idx}`"
          class="cs-file-token"
          :class="{
            'is-error': Boolean(fileErrors?.[idx]),
            'is-warning': !fileErrors?.[idx] && Boolean(fileWarnings?.[idx]),
          }"
        >
          <div class="cs-file-token-box">
            <img
              v-if="showFileThumbnail && thumbnailUrls.get(file)"
              class="cs-file-token-thumb"
              :src="thumbnailUrls.get(file)"
              :alt="file.name"
            />
            <span v-else class="cs-file-token-status">
              <Icon
                :name="
                  fileErrors?.[idx]
                    ? 'status-negative'
                    : fileWarnings?.[idx]
                    ? 'status-warning'
                    : 'status-positive'
                "
                size="small"
              />
            </span>
            <div class="cs-file-token-meta">
              <div class="cs-file-token-name" :title="file.name">{{ file.name }}</div>
              <div v-if="showFileSize || showFileLastModified" class="cs-file-token-sub">
                <span v-if="showFileSize">{{ formatSize(file.size) }}</span>
                <span v-if="showFileLastModified && file.lastModified">
                  {{ formatLastModified(file.lastModified) }}
                </span>
              </div>
            </div>
            <button
              type="button"
              class="cs-file-token-remove"
              :disabled="disabled"
              :aria-label="getRemoveAriaLabel(idx, file.name)"
              @click="onRemoveFile(idx)"
            >
              <Icon name="close" size="small" />
            </button>
          </div>
          <div v-if="fileErrors?.[idx]" class="cs-file-upload-msg is-error">
            <Icon name="status-negative" size="small" />
            <span>{{ fileErrors[idx] }}</span>
          </div>
          <div v-else-if="fileWarnings?.[idx]" class="cs-file-upload-msg is-warning">
            <Icon name="status-warning" size="small" />
            <span>{{ fileWarnings[idx] }}</span>
          </div>
        </div>
      </div>

      <button
        v-if="hiddenCount > 0"
        type="button"
        class="cs-file-tokens-toggle"
        @click="expanded = !expanded"
      >
        {{
          expanded
            ? i18nStrings?.limitShowFewer || '收起多余文件'
            : i18nStrings?.limitShowMore
            ? i18nStrings.limitShowMore(hiddenCount)
            : `展开其余 ${hiddenCount} 个文件`
        }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.cs-file-upload {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cs-file-upload-native {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  opacity: 0;
  pointer-events: none;
}

.cs-file-upload-trigger {
  display: flex;
  align-items: center;
}

.cs-file-dropzone {
  padding: 20px;
  border-radius: var(--border-radius-item-mitz8h, 8px);
  color: var(--color-text-body-secondary-66ygbb, #414d5c);
  background: var(--color-background-container-content-mjfil9, #ffffff);
  border: 1px dashed var(--color-border-input-default-jtkw9d, #7d8998);
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.cs-file-dropzone.is-hovered {
  color: var(--color-text-link-default-qabnuk, #006ce0);
  background: var(--color-background-item-selected-dotkup, #f0fbff);
  border-color: var(--color-border-item-selected-7104rh, #006ce0);
}

.cs-file-upload.is-invalid .cs-file-dropzone {
  border-color: var(--color-text-status-error-ri38gt, #db0000);
  border-inline-start: var(--border-invalid-width-b183os, 8px) solid
    var(--color-text-status-error-ri38gt, #db0000);
}

.cs-file-upload.is-warning .cs-file-dropzone {
  border-color: var(--color-text-status-warning-fabq6h, #855900);
  border-inline-start: var(--border-invalid-width-b183os, 8px) solid
    var(--color-text-status-warning-fabq6h, #855900);
}

.cs-file-dropzone-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-align: center;
}

.cs-file-dropzone-text {
  font-size: 13px;
  font-weight: 600;
}

.cs-file-upload-constraint {
  font-size: 12px;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
}

.cs-file-upload-msg {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
}

.cs-file-upload-msg.is-error {
  color: var(--color-text-status-error-ri38gt, #d91515);
}

.cs-file-upload-msg.is-warning {
  color: var(--color-text-status-warning-fabq6h, #8d6605);
}

.cs-file-tokens-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cs-file-tokens {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cs-file-tokens.is-horizontal {
  flex-direction: row;
  flex-wrap: wrap;
}

.cs-file-tokens.is-horizontal .cs-file-token {
  flex: 1 1 240px;
  min-inline-size: 220px;
  max-inline-size: 360px;
}

.cs-file-token {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cs-file-token-box {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px 8px 12px;
  border-radius: var(--border-radius-item-mitz8h, 8px);
  background: var(--color-background-item-selected-dotkup, #f0fbff);
  border: 1px solid var(--color-border-item-selected-7104rh, #006ce0);
}

.cs-file-token.is-error .cs-file-token-box {
  border-color: var(--color-border-status-error-nczvil, #d91515);
  background: color-mix(in srgb, var(--color-border-status-error-nczvil, #d91515) 6%, transparent);
}

.cs-file-token.is-warning .cs-file-token-box {
  border-color: var(--color-border-status-warning-zj1tu9, #8d6605);
  background: color-mix(in srgb, var(--color-border-status-warning-zj1tu9, #8d6605) 8%, transparent);
}

.cs-file-token-thumb {
  inline-size: 36px;
  block-size: 36px;
  border-radius: 4px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
}

.cs-file-token-status {
  display: inline-flex;
  margin-block-start: 2px;
  flex-shrink: 0;
  color: var(--color-text-status-success-1i2jf8, #037f0c);
}

.cs-file-token.is-error .cs-file-token-status {
  color: var(--color-text-status-error-ri38gt, #d91515);
}

.cs-file-token.is-warning .cs-file-token-status {
  color: var(--color-text-status-warning-fabq6h, #8d6605);
}

.cs-file-token-meta {
  flex: 1 1 auto;
  min-inline-size: 0;
}

.cs-file-token-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-body-default-b2us04, #0f141a);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cs-file-token-sub {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
}

.cs-file-token-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: var(--color-text-interactive-default-pauydh, #424650);
  padding: 2px;
  border-radius: 4px;
  cursor: pointer;
  flex-shrink: 0;
}

.cs-file-token-remove:hover:not(:disabled) {
  color: var(--color-text-interactive-hover-zj1911, #0f141a);
}

.cs-file-tokens-toggle {
  align-self: flex-start;
  border: none;
  background: transparent;
  color: var(--color-text-link-default-qabnuk, #006ce0);
  font-size: 13px;
  font-weight: 600;
  padding: 2px 0;
  cursor: pointer;
}

.cs-file-tokens-toggle:hover {
  text-decoration: underline;
}
</style>
