import type { Extension } from '@codemirror/state'

export type CodeEditorMode = 'edit' | 'preview'

export type CodeEditorThemeMode = 'auto' | 'light' | 'dark'

export interface CodeEditorPreferences {
  wrapLines: boolean
  theme: CodeEditorThemeMode
}

export interface CodeEditorDiagnostic {
  line: number
  column?: number
  severity: 'error' | 'warning'
  message: string
}

export type CodeEditorLinter = (
  source: string,
  language: string
) => CodeEditorDiagnostic[] | Promise<CodeEditorDiagnostic[]>

export type CodeEditorExtension = Extension
