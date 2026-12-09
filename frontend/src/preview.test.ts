import { beforeEach, describe, expect, it } from 'vitest'
import { DEMO_ESSAY, DEMO_QUESTION, DEMO_REFERENCE, previewApi, resetPreviewData } from './preview'
import type { GradeRecord, HistoryItem, LessonRecord } from './model'
import type { MemoryProfile } from './memory'

describe('web preview engine', () => {
  beforeEach(() => {
    resetPreviewData()
  })

  it('pre-seeds history and aggregates recurring cross-essay memory out of the box', async () => {
    const history = await previewApi<HistoryItem[]>('/history')
    expect(history.length).toBe(3)
    expect(history.some(item => item.kind === 'lesson')).toBe(true)
    expect(history.filter(item => item.kind === 'grade').length).toBe(2)

    const memory = await previewApi<MemoryProfile>('/memory')
    expect(memory.essays).toBe(2)
    expect(memory.recurring).toBe(1)
    expect(memory.topics[0]?.title).toBe('主谓一致')
    expect(memory.topics[0]?.essay_count).toBe(2)
  })

  it('supports generating both built-in demo and custom preview lessons & grades', async () => {
    const sample = await previewApi<{ question: string; reference: string; essay: string }>('/demo')
    expect(sample.question).toBe(DEMO_QUESTION)
    expect(sample.reference).toBe(DEMO_REFERENCE)
    expect(sample.essay).toBe(DEMO_ESSAY)

    const customLesson = await previewApi<LessonRecord>('/lesson', 'POST', {
      task: 'task2',
      question: 'Should museums be free for everyone?',
      chart: '',
      target: 7,
      reference: 'Public museums preserve shared heritage. Free admission widens cultural access.\n\nHowever, maintenance requires steady funding.',
    })
    expect(customLesson.report.sentences.every(s => customLesson.source.reference.includes(s.original))).toBe(true)

    const customGrade = await previewApi<GradeRecord>('/grade', 'POST', {
      task: 'task2',
      question: 'Should museums be free for everyone?',
      chart: '',
      target: 7,
      essay: 'Education play a major role in society. Free museums are good for students.',
    })
    expect(customGrade.report.lower).toBeLessThanOrEqual(customGrade.report.upper)
    expect(customGrade.report.corrections.some(c => c.category === '主谓一致')).toBe(true)

    const updatedMemory = await previewApi<MemoryProfile>('/memory')
    expect(updatedMemory.essays).toBe(3)
    expect(updatedMemory.topics[0]?.essay_count).toBe(3)
  })

  it('serves materials discovery, analysis, filing, guided hints, news, and usage', async () => {
    const found = await previewApi<{ plan: { category: string }; articles: { id: string; title: string }[] }>('/materials/discover', 'POST', {
      task: 'task2',
      question: 'Governments should spend more on public transport than roads.',
      keywords: '',
    })
    expect(found.articles.length).toBeGreaterThan(0)

    const card = await previewApi<{ notes: { title: string; lines: { en: string }[]; expressions: { line: number; highlight: string }[] } }>('/materials/analyze', 'POST', {
      task: 'task2',
      question: 'Governments should spend more on public transport than roads.',
      plan: found.plan,
      article: found.articles[0],
    })
    expect(card.notes.expressions.every(e => card.notes.lines[e.line - 1]?.en.toLowerCase().includes(e.highlight.toLowerCase()))).toBe(true)

    const saved = await previewApi<{ id: number }>('/materials', 'POST', card)
    const refiled = await previewApi<{ filing: { tags: string[]; personal_note: string } }>(`/materials/${saved.id}`, 'PUT', {
      category: 'cities',
      tags: ['公交优先'],
      personal_note: '测试归档笔记',
    })
    expect(refiled.filing.tags).toEqual(['公交优先'])
    expect(refiled.filing.personal_note).toBe('测试归档笔记')

    const hints = await previewApi<{ options: { sentence: string }[] }>('/guided/hints', 'POST', { layout: 'chart', starter: 'Overall,' })
    expect(hints.options.length).toBeGreaterThan(0)

    const news = await previewApi<{ stories: { id: string; title: string; source: string; snippet: string }[] }>('/news?code=GB&name=United+Kingdom')
    expect(news.stories.length).toBeGreaterThan(0)
    const brief = await previewApi<{ sentences: { en: string; zh: string }[] }>('/news/reading', 'POST', news.stories[0])
    expect(brief.sentences.length).toBeGreaterThan(0)

    const usage = await previewApi<{ rows: { model: string }[] }>('/usage?start=2026-12-09T00:00:00Z&end=2026-12-10T00:00:00Z')
    expect(usage.rows.length).toBeGreaterThan(0)
  })
})
