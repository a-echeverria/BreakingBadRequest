<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { basicSetup } from 'codemirror'
import { EditorView, placeholder } from '@codemirror/view'
import { EditorState, Compartment } from '@codemirror/state'
import { json, jsonParseLinter } from '@codemirror/lang-json'
import { linter, lintGutter } from '@codemirror/lint'

const props = withDefaults(defineProps<{
  modelValue?: string
  disabled?: boolean
  minHeight?: string
  accent?: 'blue' | 'green'
  placeholder?: string
}>(), {
  modelValue: '',
  disabled: false,
  minHeight: '8rem',
  accent: 'blue',
})
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const editorHost = ref<HTMLDivElement | null>(null)
const formatError = ref<string | null>(null)
let view: EditorView | null = null
let isExternalUpdate = false
let clearErrorTimeout: ReturnType<typeof setTimeout> | undefined

const readOnlyCompartment = new Compartment()
const editableCompartment = new Compartment()

function buildTheme() {
  return EditorView.theme({
    '&': { fontSize: '0.875rem', backgroundColor: 'transparent' },
    '&.cm-focused': { outline: 'none' },
    '.cm-content': {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      padding: '0.5rem',
      minHeight: props.minHeight,
    },
    '.cm-gutters': { backgroundColor: 'transparent', border: 'none' },
    '.cm-scroller': { overflow: 'auto', fontFamily: 'inherit' },
  })
}

onMounted(() => {
  const updateListener = EditorView.updateListener.of((update) => {
    if (update.docChanged && !isExternalUpdate) emit('update:modelValue', update.state.doc.toString())
  })
  const state = EditorState.create({
    doc: props.modelValue ?? '',
    extensions: [
      basicSetup,
      json(),
      linter(jsonParseLinter()),
      lintGutter(),
      readOnlyCompartment.of(EditorState.readOnly.of(props.disabled)),
      editableCompartment.of(EditorView.editable.of(!props.disabled)),
      buildTheme(),
      updateListener,
      EditorView.contentAttributes.of({ spellcheck: 'false' }),
      ...(props.placeholder ? [placeholder(props.placeholder)] : []),
    ],
  })
  view = new EditorView({ state, parent: editorHost.value! })
})

onBeforeUnmount(() => {
  view?.destroy()
  view = null
  clearTimeout(clearErrorTimeout)
})

watch(() => props.modelValue, (newVal) => {
  if (!view) return
  const currentDoc = view.state.doc.toString()
  const next = newVal ?? ''
  if (next === currentDoc) return
  isExternalUpdate = true
  view.dispatch({ changes: { from: 0, to: currentDoc.length, insert: next } })
  isExternalUpdate = false
})

watch(() => props.disabled, (isDisabled) => {
  if (!view) return
  view.dispatch({
    effects: [
      readOnlyCompartment.reconfigure(EditorState.readOnly.of(isDisabled)),
      editableCompartment.reconfigure(EditorView.editable.of(!isDisabled)),
    ],
  })
})

function formatJson() {
  if (!view) return
  const doc = view.state.doc.toString()
  try {
    const pretty = JSON.stringify(JSON.parse(doc), null, 2)
    formatError.value = null
    view.dispatch({ changes: { from: 0, to: doc.length, insert: pretty } })
  } catch {
    formatError.value = 'Cannot format: not valid JSON'
    clearTimeout(clearErrorTimeout)
    clearErrorTimeout = setTimeout(() => { formatError.value = null }, 3000)
  }
}
</script>

<template>
  <div>
    <div
      class="w-full rounded border overflow-hidden focus-within:ring-1"
      :class="[
        disabled ? 'bg-gray-100' : 'bg-white',
        accent === 'blue' ? 'border-blue-200 focus-within:ring-blue-400' : 'border-green-200 focus-within:ring-green-400',
      ]"
    >
      <div class="flex items-center justify-end gap-2 border-b px-2 py-1"
        :class="accent === 'blue' ? 'border-blue-100' : 'border-green-100'">
        <span v-if="formatError" class="text-xs text-red-500">{{ formatError }}</span>
        <button
          type="button"
          @click="formatJson"
          :disabled="disabled"
          class="rounded px-2 py-0.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
          :class="accent === 'blue' ? 'bg-blue-100 text-blue-700 hover:bg-blue-200' : 'bg-green-100 text-green-700 hover:bg-green-200'"
        >Format</button>
      </div>
      <div ref="editorHost"></div>
    </div>
  </div>
</template>
