import { useCallback, useEffect, useRef, useState } from 'react'
import { BookPlus, Timer, X } from 'lucide-react'
import { api } from './model'
import { isPreviewMode } from './preview'
import { Panel } from './reports'

type Entry = { id: number; word: string; context: string; meaning: string; due: string; step: number }
const intervals = [1, 2, 4, 7, 15, 30, 60]
const vocabKey = 'ielts.preview.vocabulary.v1'
function readLocal<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback } catch { return fallback }
}
function saveLocal(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Current session remains usable. */ }
}
function due(entry: Entry, at: number) { return Date.parse(entry.due) <= at }

export function useVocabulary() {
  const [entries, setEntries] = useState<Entry[]>([])
  const current = useRef<Entry[]>([])
  const [now, setNow] = useState(Date.now)
  const [notice, setNotice] = useState('')
  const notify = useRef<number | undefined>(undefined)

  const replace = useCallback((value: Entry[]) => {
    current.current = value
    setEntries(value)
    if (isPreviewMode()) saveLocal(vocabKey, value)
  }, [])
  function report(text: string) {
    setNotice(text)
    window.clearTimeout(notify.current)
    notify.current = window.setTimeout(() => setNotice(''), 3600)
  }
  useEffect(() => {
    let active = true
    if (isPreviewMode()) replace(readLocal<Entry[]>(vocabKey, []))
    else api<Entry[]>('/vocabulary').then(items => { if (active && !current.current.length) replace(items) })
      .catch(() => { if (active) setNotice('暂时无法读取生词库。') })
    const tick = window.setInterval(() => setNow(Date.now()), 15000)
    return () => { active = false; window.clearInterval(tick); window.clearTimeout(notify.current) }
  }, [replace])

  const save = async (raw: string, context = '', meaning = '') => {
    const word = raw.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ')
    if (!/^[a-z]+(?:[ '-][a-z]+){0,5}$/.test(word)) { report('请选择英文单词或短语。'); return }
    try {
      const existing = current.current.find(item => item.word === word)
      const item = isPreviewMode()
        ? { id: existing?.id ?? Date.now(), step: existing?.step ?? 0, due: existing?.due ?? new Date().toISOString(),
          word, context: existing?.context || context, meaning: existing?.meaning || meaning }
        : await api<Entry>('/vocabulary', 'POST', { word, context: context.slice(0, 450), meaning })
      replace([...current.current.filter(entry => entry.id !== item.id), item])
      setNow(Date.now()); report(existing ? '已在生词库 · ' + word : '已加入生词库 · ' + word)
    } catch (error) { report((error as Error).message) }
  }

  async function review(item: Entry, remembered: boolean) {
    try {
      const step = remembered ? Math.min(item.step + 1, intervals.length) : 0
      const wait = step ? intervals[step - 1] * 86400000 : 600000
      const updated = isPreviewMode() ? { ...item, step, due: new Date(Date.now() + wait).toISOString() }
        : await api<Entry>('/vocabulary/' + item.id + '/review', 'POST', { remembered })
      replace(current.current.map(entry => entry.id === item.id ? updated : entry))
      setNow(Date.now())
      report('下次复习 · ' + new Date(updated.due).toLocaleString())
    } catch (error) { report((error as Error).message) }
  }
  const sorted = [...entries].sort((a, b) => a.due.localeCompare(b.due))
  return { entries: sorted, dueCount: sorted.filter(item => due(item, now)).length, now, notice, save, review }
}

export function WordSelection({ save, page }: { save: (word: string, context: string) => Promise<void>; page: string }) {
  const [selection, setSelection] = useState<{ word: string; context: string; x: number; y: number } | null>(null)
  useEffect(() => {
    setSelection(null)
    function capture(event: PointerEvent | KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (target?.closest('.word-picker')) return
      const native = window.getSelection()
      const input = target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.type === 'text') ? target : null
      const word = (input && input.selectionEnd !== input.selectionStart
        ? input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0) : native?.toString() ?? '').trim()
      if (word.length > 80 || !/^[A-Za-z]+(?:[ ’'-][A-Za-z]+){0,5}$/.test(word)) { setSelection(null); return }
      const rect = !input && native?.rangeCount ? native.getRangeAt(0).getBoundingClientRect() : input?.getBoundingClientRect()
      if (!rect) return
      const context = input ? input.value.slice(Math.max(0, (input.selectionStart ?? 0) - 130), (input.selectionEnd ?? 0) + 130)
        : native?.anchorNode?.parentElement?.textContent?.slice(0, 450) ?? ''
      const y = event instanceof PointerEvent ? event.clientY : rect.bottom
      setSelection({ word, context, x: Math.max(8, Math.min(innerWidth - 180, rect.left)), y: Math.max(5, Math.min(innerHeight - 60, y + 16)) })
    }
    function hide() { setSelection(null) }
    document.addEventListener('pointerup', capture)
    document.addEventListener('keyup', capture)
    window.addEventListener('scroll', hide, true)
    return () => {
      document.removeEventListener('pointerup', capture)
      document.removeEventListener('keyup', capture)
      window.removeEventListener('scroll', hide, true)
    }
  }, [page])
  return selection && <button className="button primary word-picker" style={{ left: selection.x, top: selection.y }}
    onClick={() => { void save(selection.word, selection.context); setSelection(null); window.getSelection()?.removeAllRanges() }}>
    <BookPlus size={16}/> 加入生词库
  </button>
}

export function Vocabulary({ library }: { library: ReturnType<typeof useVocabulary> }) {
  const [word, setWord] = useState('')
  const [meaning, setMeaning] = useState('')
  const [all, setAll] = useState(false)
  const [revealed, setRevealed] = useState<number | null>(null)
  const [working, setWorking] = useState(false)
  const queue = library.entries.filter(entry => due(entry, library.now))
  const item = queue[0]
  return <section className="practice-page">
    <header className="page-title"><div><h1>生词库</h1><p>在应用任意页面选中英文即可收藏。完成复习后，熟悉的词会逐步延长复习间隔。</p></div><span className="tag">{queue.length} 个待复习</span></header>
    <div className="practice-layout">
      <Panel title="手动添加">
        <form onSubmit={e => { e.preventDefault(); void library.save(word, '', meaning); setWord(''); setMeaning('') }}>
          <label className="field">英文词汇<input required value={word} maxLength={80} onChange={e => setWord(e.target.value)}/></label>
          <label className="field">释义（可选）<input value={meaning} maxLength={150} onChange={e => setMeaning(e.target.value)}/></label>
          <button className="button primary"><BookPlus size={17}/> 收藏</button>
        </form>
      </Panel>
      <Panel title="到期复习">
        {item ? <>
          <p className="vocab-focus" lang="en">{item.word}</p>
          {revealed === item.id ? <>
            <p>{item.meaning || '这个词没有手动添加释义。'}</p>
            {item.context && <p className="muted" lang="en">{item.context}</p>}
            <div className="practice-actions">{[false, true].map(value => <button key={String(value)} disabled={working}
              className={'button ' + (value ? 'primary' : 'secondary')} onClick={() => {
                setWorking(true); void library.review(item, value).finally(() => { setWorking(false); setRevealed(null) })
              }}>{value ? '记得' : '忘记了'}</button>)}</div>
          </> : <button className="button primary" onClick={() => setRevealed(item.id)}>查看释义与上下文</button>}
        </> : <p className="muted">现在没有到期的单词。</p>}
        <button className="text-button" onClick={() => setAll(!all)} aria-expanded={all}>全部收藏 · {library.entries.length}</button>
        {all && library.entries.map(entry => <article className="practice-result" key={entry.id}>
          <strong lang="en">{entry.word}</strong><p>{entry.meaning || entry.context || '—'}</p>
          <small className="muted">复习时间 · {new Date(entry.due).toLocaleString()}</small>
        </article>)}
      </Panel>
    </div>
  </section>
}

type Focus = { phase: 'focus' | 'break'; remaining: number; end: number | null; count: number }
const focusKey = 'ielts.focus.v1'
const minutes = { focus: 25, break: 5 }
const initial: Focus = { phase: 'focus', remaining: 25 * 60, end: null, count: 0 }
export function Pomodoro() {
  const [open, setOpen] = useState(false)
  const [focus, setFocus] = useState<Focus>(() => readLocal(focusKey, initial))
  const [now, setNow] = useState(Date.now)
  const [alert, setAlert] = useState('')
  const remaining = focus.end === null ? focus.remaining : Math.max(0, Math.ceil((focus.end - now) / 1000))
  const countdown = Math.floor(remaining / 60).toString().padStart(2, '0') + ':' + (remaining % 60).toString().padStart(2, '0')
  useEffect(() => saveLocal(focusKey, focus), [focus])
  useEffect(() => {
    if (focus.end === null) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [focus.end])
  useEffect(() => {
    if (focus.end === null || remaining !== 0) return
    const phase = focus.phase === 'focus' ? 'break' : 'focus'
    setAlert(phase === 'break' ? '专注结束，可以休息了。' : '休息结束，可以开始下一轮。')
    setFocus({ phase, remaining: minutes[phase] * 60, end: null, count: focus.count + Number(phase === 'break') })
    setOpen(true)
  }, [focus, remaining])
  return <div className="focus-control">
    <button className="button appearance-trigger" aria-expanded={open} onClick={() => setOpen(!open)}><Timer size={17}/> {focus.end !== null ? countdown : '番茄钟'}</button>
    {open && <section className="focus-panel" aria-label="番茄钟">
      <header><strong>{focus.phase === 'focus' ? '专注' : '休息'} · {minutes[focus.phase]} 分钟</strong>
        <button className="icon-button" aria-label="关闭番茄钟面板" onClick={() => setOpen(false)}><X size={16}/></button></header>
      <time>{countdown}</time>
      <p className="muted">完成 {focus.count} 轮</p>
      {alert && <p role="status">{alert}</p>}
      <div className="practice-actions">
        <button className="button primary" onClick={() => {
          const at = Date.now(); setNow(at); setAlert('')
          setFocus({ ...focus, remaining, end: focus.end ? null : at + remaining * 1000 })
        }}>{focus.end ? '暂停' : '开始'}</button>
        <button className="button secondary" onClick={() => {
          setAlert(''); setFocus({ ...focus, remaining: minutes[focus.phase] * 60, end: null })
        }}>重置</button>
      </div>
    </section>}
  </div>
}
