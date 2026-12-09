import { isPreviewMode, previewApi } from './preview'

export type Task = 'academic1' | 'general1' | 'task2'
export type Mode = 'study' | 'practice' | 'exam'
export interface Source {
  task: Task
  question: string
  chart: string
  target: number
}
export type GuidedLayout = 'opinion' | 'discussion' | 'tradeoffs' | 'solutions' | 'two_part' | 'chart' | 'letter'
export interface GuidedDraft {
  task: Task
  question: string
  chart: string
  layout: GuidedLayout
  slots: Record<string, string>
}
export interface Draft extends Source {
  reference: string
  essay: string
  outline: string
  mode: Mode
  deadline: number | null
  paused_seconds: number | null
  demo: boolean
  guided?: GuidedDraft | null
}
export interface Settings {
  base_url: string
  text_model: string
  vision_model: string
  speech_model?: string
  speech_voice?: string
  key: string
}
export interface Term { term: string; meaning: string; example: string }
export interface Exercise { kind: string; prompt: string; answer: string; explanation: string }
export interface Lesson {
  translation: string
  question_type: string
  keywords: Term[]
  risks: string[]
  positions: { title: string; advice: string }[]
  paragraphs: { title: string; purpose: string; chain: string[]; evidence: string }[]
  sentences: { original: string; translation: string; function: string; grammar: string; transfer: string }[]
  vocabulary: Term[]
  exercises: Exercise[]
  strengths: string[]
  improvements: string[]
  plan: string[]
  revised_reference: string
}
export interface Criterion { score: number; comment: string; evidence: string[] }
export interface Correction {
  original: string
  corrected: string
  category: string
  severity: 'error' | 'suggestion' | 'upgrade'
  explanation: string
  transfer: string
}
export interface Grade {
  lower: number
  upper: number
  summary: string
  criteria: Record<'task' | 'coherence' | 'lexical' | 'grammar', Criterion>
  strengths: string[]
  improvements: string[]
  corrections: Correction[]
  revised_essay: string
}
export interface HistoryItem { id: number; kind: 'lesson' | 'grade'; demo: number; question: string; created_at: string }
export interface LessonRecord extends HistoryItem { kind: 'lesson'; source: Source & { reference: string }; report: Lesson }
export interface GradeRecord extends HistoryItem { kind: 'grade'; source: Source & { essay: string }; report: Grade }
export type Report = LessonRecord | GradeRecord
export interface Transcription { question: string; reference: string; chart: string; notes: string[] }

export const defaults: Draft = {
  task: 'task2', question: '', chart: '', reference: '', essay: '', outline: '',
  target: 6.5, mode: 'practice', deadline: null, paused_seconds: null, demo: true,
}
export const tasks: Record<Task, string> = {
  task2: 'Task 2 · 议论文', academic1: 'Academic Task 1 · 图表', general1: 'General Training Task 1 · 书信',
}
const settingsDefaults = { base_url: 'https://api.openai.com/v1', text_model: '', vision_model: '', key: '' }
export const draftKey = 'ielts.pending-draft.v1'
export const settingsKey = 'ielts.model.v1'

export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) as T : fallback
  } catch { return fallback }
}

export function readSettings(): Settings {
  const saved = readLocal<Partial<Settings> | null>(settingsKey, null)
  return {
    base_url: saved?.base_url ?? settingsDefaults.base_url,
    text_model: saved?.text_model ?? '',
    vision_model: saved?.vision_model ?? '',
    speech_model: saved?.speech_model ?? '',
    speech_voice: saved?.speech_voice ?? 'alloy',
    key: '',
  }
}

export function wordCount(text: string): number {
  return text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length ?? 0
}

export function clock(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}

export async function api<T>(route: string, method = 'GET', data?: unknown): Promise<T> {
  if (isPreviewMode()) return previewApi<T>(route, method, data)
  let response: Response
  try {
    response = await fetch('/api' + route, {
      method, headers: data === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
    })
  } catch { throw new Error('无法连接本地服务，请确认启动窗口仍在运行。') }
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(typeof payload?.detail === 'string' ? payload.detail : '请求失败，请稍后重试。')
  return payload as T
}

export function asImage(file: File): Promise<{ mime: string; data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('无法读取图片。'))
    reader.onload = () => resolve({ mime: file.type, data: String(reader.result).split(',')[1] })
    reader.readAsDataURL(file)
  })
}
