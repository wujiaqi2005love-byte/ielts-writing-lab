import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, ArrowRight, ClipboardPaste, Compass, Image as ImageIcon, MapPin, BookOpen, ChartNoAxesColumn, ChevronRight, Clock3, Download, FileImage, FlaskConical, Globe2, Headphones, BookPlus, History, Layers3, House, Library, Menu, PenLine, Settings2, Sparkles, X } from 'lucide-react'
import { api, asImage, clock, defaults, draftKey, readLocal, readSettings, settingsKey, tasks, wordCount, type Draft, type GradeRecord, type HistoryItem, type LessonRecord, type Mode, type Report, type Settings, type Task, type Transcription } from './model'
import { DEMO_QUESTION, isPreviewMode, resetPreviewData, sampleTranscription } from './preview'
import { PreviewBanner, PreviewTourDialog, tourSeenKey, type TourStep } from './preview-tour'
import { GradeView, List, Panel } from './reports'
import { LessonView } from './lesson-report'
import { BackgroundPicker, backgroundStyle, getBackground, readAppearance } from './background'
import { ProviderSettings } from './providers'
import { GoalPicker } from './goal-picker'
import { UsagePanel } from './usage-panel'
import { Materials, type MaterialsTab } from './materials'
import { GuidedWriting } from './guided-writing'
import { fromWorkspace } from './writing-structures'
import { MemoryView, type MemoryProfile } from './memory'
import { ListeningPractice } from './practice'
import { Pomodoro, useVocabulary, Vocabulary, WordSelection } from './study-tools'
import './style.css'

const NewsLab = lazy(() => import('./news-lab'))

const navigation = [
  { id: 'home', title: '学习首页', icon: House },
  { id: 'lesson', title: '范文精讲', icon: BookOpen },
  { id: 'writing', title: '写作工作台', icon: PenLine },
  { id: 'guided', title: '结构写作', icon: Layers3 },
  { id: 'listening', title: '听写与中译英', icon: Headphones },
  { id: 'vocabulary', title: '生词库', icon: BookPlus },
  { id: 'grade', title: '批改报告', icon: ChartNoAxesColumn },
  { id: 'history', title: '学习记录', icon: History },
  { id: 'errors', title: '学习记忆', icon: Library },
  { id: 'materials', title: '素材库', icon: Library },
  { id: 'lab', title: '实验室', icon: Globe2 },
  { id: 'settings', title: '模型设置', icon: Settings2 },
] as const
type Page = typeof navigation[number]['id']
type LessonStage = 'materials' | 'review' | 'report'
const lessonStages = [{ id: 'materials', name: '导入素材' }, { id: 'review', name: '核对原文' }, { id: 'report', name: '学习报告' }] as const
type Message = { text: string; error?: boolean }
const modes: Record<Mode, string> = { study: '学习', practice: '练习', exam: '考试' }
const durations = { academic1: 1200, general1: 1200, task2: 2400 }
const imgTypes = ['image/png', 'image/jpeg', 'image/webp']

function useDraft() {
  const savedLabel = isPreviewMode() ? '已保存在浏览器（预览）' : '已保存到本机'
  const [draft, setDraft] = useState<Draft>(defaults)
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState('正在加载')
  const pending = useRef<Draft | null>(null)
  const saving = useRef(false)
  const savedLocally = useRef(false)
  const delay = useRef<number | undefined>(undefined)

  async function flush() {
    if (saving.current || !pending.current) return
    const snapshot = pending.current
    saving.current = true
    setStatus('正在同步')
    try {
      await api('/draft', 'PUT', snapshot)
      if (pending.current === snapshot) {
        pending.current = null
        try { localStorage.removeItem(draftKey) } catch { /* Browser storage is optional. */ }
        setStatus(savedLabel)
      }
    } catch {
      setStatus(savedLocally.current ? '已暂存在浏览器 · 等待同步' : '保存失败 · 请保留此页面')
      return
    } finally { saving.current = false }
    if (pending.current) void flush()
  }

  useEffect(() => {
    const recovered = readLocal<Draft | null>(draftKey, null)
    if (recovered) {
      pending.current = recovered
      savedLocally.current = true
      setDraft({ ...defaults, ...recovered })
      setReady(true)
      void flush()
    } else {
      api<Draft | null>('/draft').then(data => {
        if (data) setDraft({ ...defaults, ...data })
        setStatus(savedLabel)
        setReady(true)
      }).catch(() => setStatus('草稿加载失败 · 刷新后重试'))
    }
    const retry = window.setInterval(() => { void flush() }, 10000)
    return () => { window.clearInterval(retry); window.clearTimeout(delay.current) }
  }, [])

  function update(next: Draft) {
    setDraft(next)
    pending.current = next
    try {
      localStorage.setItem(draftKey, JSON.stringify(next))
      savedLocally.current = true
    } catch { savedLocally.current = false }
    setStatus('待同步')
    window.clearTimeout(delay.current)
    delay.current = window.setTimeout(() => { void flush() }, 450)
  }
  return { draft, update, status, ready }
}

function Title({ page, children, subtitle }: { page: string; children?: ReactNode; subtitle: string }) {
  return <div className="page-title"><div><h1>{page}</h1><p>{subtitle}</p></div>{children}</div>
}

function ImageInput({ label, files, onChange }: { label: string; files: File[]; onChange: (files: File[]) => void }) {
  return <div className="upload">
    <label><FileImage size={21}/><strong>{label}</strong><span>PNG / JPEG / WebP · 单张 ≤ 5 MB</span>
      <input type="file" accept={imgTypes.join(',')} multiple onChange={e => {
        const picked = Array.from(e.currentTarget.files ?? [])
        if (picked.length) onChange([...files, ...picked])
        e.currentTarget.value = ''
      }} /></label>
    {files.map((file, i) => <div className="file" key={i}><span>{i + 1}. {file.name}</span>
      <button className="icon-button" title="移除图片" aria-label={'移除 ' + file.name} onClick={() => onChange(files.filter((_, j) => i !== j))}><X size={17}/></button></div>)}
  </div>
}

function App() {
  const vocabulary = useVocabulary()
  const { draft: d, update, ready, status } = useDraft()
  const previewMode = isPreviewMode()
  const [page, setPage] = useState<Page>('home')
  const [tourOpen, setTourOpen] = useState(() => previewMode && !readLocal<number>(tourSeenKey, 0))
  const [materialsTab, setMaterialsTab] = useState<MaterialsTab>('library')
  const [settingsTab, setSettingsTab] = useState<'providers' | 'usage'>('providers')
  const [appearance, setAppearance] = useState(readAppearance)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [lessonStage, setLessonStage] = useState<LessonStage>('materials')
  const [showUploads, setShowUploads] = useState(false)
  const background = getBackground(appearance)
  const [settings, setSettings] = useState<Settings>(readSettings)
  const [message, setMessage] = useState<Message | null>(null)
  const [busy, setBusy] = useState('')
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [memory, setMemory] = useState<MemoryProfile | null>(null)
  const [lesson, setLesson] = useState<LessonRecord | null>(null)
  const [grade, setGrade] = useState<GradeRecord | null>(null)
  const [questionFiles, setQuestionFiles] = useState<File[]>([])
  const [referenceFiles, setReferenceFiles] = useState<File[]>([])
  const [preview, setPreview] = useState<Transcription | null>(null)
  const [navOpen, setNavOpen] = useState(false)
  const [now, setNow] = useState(Date.now())
  const current = useRef(d)
  current.current = d

  function patch(values: Partial<Draft>) {
    const next = { ...current.current, ...values }
    current.current = next
    update(next)
  }

  function go(next: Page) {
    if (next === 'materials') setMaterialsTab('library')
    setPage(next)
    setMessage(null)
    setNavOpen(false)
    window.scrollTo(0, 0)
  }

  function showLesson(stage: LessonStage) {
    setLessonStage(stage)
    window.scrollTo(0, 0)
  }

  const refresh = () => api<HistoryItem[]>('/history').then(setHistory)
  useEffect(() => { refresh().catch(e => setMessage({ text: e.message, error: true })) }, [])
  useEffect(() => {
    if (d.deadline === null) return
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [d.deadline])

  async function run(label: string, action: () => Promise<void>) {
    if (busy) return
    setBusy(label)
    setMessage(null)
    try { await action() }
    catch (e) { setMessage({ text: e instanceof Error ? e.message : '操作失败。', error: true }) }
    finally { setBusy('') }
  }

  function changeSettings(values: Partial<Settings>) {
    const next = { ...settings, ...values }
    setSettings(next)
    const { base_url, text_model, vision_model, speech_model, speech_voice } = next
    try { localStorage.setItem(settingsKey, JSON.stringify({ base_url, text_model, vision_model, speech_model, speech_voice })) } catch { /* Session settings remain usable. */ }
  }

  function config() {
    if (!settings.base_url.trim() || !settings.text_model.trim()) throw new Error('请先在模型设置填写 Base URL 和文本模型。')
    return settings
  }

  const source = () => ({ task: d.task, question: d.question, chart: d.chart, target: d.target, config: d.demo ? null : config() })
  const minimum = d.task === 'task2' ? 250 : 150
  const words = wordCount(d.essay)
  const time = d.deadline === null ? d.paused_seconds ?? durations[d.task] : Math.min(durations[d.task], Math.max(0, Math.ceil((d.deadline - now) / 1000)))
  const locked = d.mode === 'exam' && d.deadline !== null && time === 0

  function loadSample(full = false) {
    const replacesEssay = full && current.current.essay.trim()
    const replacesMaterial = current.current.question.trim() || current.current.reference.trim()
    if ((replacesEssay || replacesMaterial) && !window.confirm('载入示例会替换当前题目与范文' + (full ? '及作文草稿' : '') + '。继续吗？')) return
    void run('正在载入示例', async () => {
      const sample = await api<{ question: string; reference: string; essay: string }>('/demo')
      patch({ task: 'task2', question: sample.question, reference: sample.reference, chart: '', demo: true, ...(full ? { essay: sample.essay, deadline: null, paused_seconds: null } : {}) })
      setQuestionFiles([]); setReferenceFiles([]); setPreview(null)
      go(full ? 'writing' : 'lesson')
      if (!full) showLesson('review')
      setMessage({ text: full ? '示例草稿已载入，可以直接提交查看示例报告。' : '示例素材已载入，可以生成精讲。' })
    })
  }

  function recognize() {
    void run('正在识别图片，可能需要一两分钟', async () => {
      if (d.demo) throw new Error('图片识别需要视觉模型，请在模型设置切换到自有模型。')
      const files = [...questionFiles, ...referenceFiles]
      if (!files.length || files.length > 6) throw new Error('请上传 1 至 6 张图片。')
      if (files.some(f => !imgTypes.includes(f.type) || f.size > 5 * 1024 * 1024)) throw new Error('每张图片须为 PNG、JPEG 或 WebP，大小不超过 5 MB。')
      const model = config()
      const [question_images, reference_images] = await Promise.all([Promise.all(questionFiles.map(asImage)), Promise.all(referenceFiles.map(asImage))])
      const result = await api<Transcription>('/recognize', 'POST', { config: model, question_images, reference_images })
      setPreview({ ...result, question: questionFiles.length ? result.question : current.current.question,
        chart: questionFiles.length ? result.chart : current.current.chart,
        reference: referenceFiles.length ? result.reference : current.current.reference })
      showLesson('review')
    })
  }

  async function generateLesson() {
    const reviewed = preview
      ? { question: preview.question, chart: preview.chart, reference: preview.reference }
      : { question: d.question, chart: d.chart, reference: d.reference }
    if (!reviewed.question.trim() || !reviewed.reference.trim()) throw new Error('请填写或确认题目与范文。')
    const request = { ...source(), ...reviewed }
    if (preview) {
      patch(reviewed)
      setPreview(null)
      setQuestionFiles([])
      setReferenceFiles([])
    }
    setLesson(await api<LessonRecord>('/lesson', 'POST', request))
    showLesson('report')
    await refresh()
  }

  async function submitEssay() {
    if (!d.question.trim() || !d.essay.trim()) throw new Error('请填写题目和作文。')
    setGrade(await api<GradeRecord>('/grade', 'POST', { ...source(), essay: d.essay }))
    if (d.mode === 'exam' && d.deadline !== null) patch({ deadline: null, paused_seconds: time })
    go('grade')
    await refresh()
  }

  function openRecord(id: number) {
    void run('正在读取记录', async () => {
      const record = await api<Report>('/history/' + id)
      if (record.kind === 'lesson') { setLesson(record); go('lesson'); showLesson('report') }
      else { setGrade(record); go('grade') }
    })
  }

  function openMemory() {
    go('errors')
    setMemory(null)
    void run('正在汇总本地学习记录', async () => {
      setMemory(await api<MemoryProfile>('/memory'))
    })
  }

  function handleTour(step: TourStep) {
    if (step === 'lesson') {
      const target = history.find(item => item.kind === 'lesson')
      if (target) { openRecord(target.id); return }
      loadSample(false)
      return
    }
    if (step === 'grade') {
      const target = history.find(item => item.kind === 'grade')
      if (target) { openRecord(target.id); return }
      loadSample(true)
      return
    }
    if (step === 'writing') { loadSample(true); return }
    if (step === 'guided') {
      const base = d.question.trim() ? d : { ...d, task: 'task2' as Task, question: DEMO_QUESTION }
      patch({ task: base.task, question: base.question, guided: d.guided?.question ? d.guided : fromWorkspace(base) })
      go('guided')
      return
    }
    if (step === 'memory') { openMemory(); return }
    if (step === 'materials') { go('materials'); setMaterialsTab('find'); return }
    go('lab')
  }

  function resetPreview() {
    if (!window.confirm('恢复初始预览示例并清空当前浏览器中新增的草稿和记录吗？')) return
    void run('正在重置预览示例', async () => {
      resetPreviewData()
      current.current = defaults
      update(defaults)
      setLesson(null); setGrade(null); setMemory(null); setPreview(null)
      setQuestionFiles([]); setReferenceFiles([])
      await refresh()
      go('home')
      setMessage({ text: '已恢复初始预览示例数据。' })
    })
  }

  function downloadEssay() {
    const address = URL.createObjectURL(new Blob([d.essay], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = address
    a.download = 'ielts-draft.txt'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(address), 1000)
  }

  const taskField = <label className="field">写作任务<select value={d.task} onChange={e => patch({ task: e.target.value as Task, deadline: null, paused_seconds: null })}>
    {Object.entries(tasks).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
  const targetPicker = <GoalPicker value={d.target} onChange={target => patch({ target })}/>
  const targetField = <div className="field">目标分数{targetPicker}</div>
  const questionFields = <div className="fields">
    <div className="split compact">{taskField}{targetField}</div>
    <label className="field">写作题目<textarea lang="en" rows={3} maxLength={30000} value={d.question} placeholder="粘贴英文题目，或从图片识别" onChange={e => patch({ question: e.target.value })}/></label>
    {d.task === 'academic1' && <label className="field">图表数据与描述<textarea rows={3} maxLength={20000} value={d.chart} onChange={e => patch({ chart: e.target.value })} placeholder="核对并填写单位、类别、数值和趋势"/></label>}
  </div>

  const recent = history.slice(0, 5)
  function recordRows(items: HistoryItem[]) {
    return items.length ? <div className="record-list">{items.map(item => <button disabled={!!busy} key={item.id} onClick={() => openRecord(item.id)}>
      <span className="record-icon">{item.kind === 'lesson' ? <BookOpen size={19}/> : <ChartNoAxesColumn size={19}/>}</span>
      <span className="record-title"><strong lang="en">{item.question}</strong><small>{item.kind === 'lesson' ? '范文精讲' : '作文批改'}{item.demo ? ' · 示例' : ''} · {new Date(item.created_at).toLocaleString('zh-CN')}</small></span>
      <ChevronRight size={17}/></button>)}</div> : <div className="empty">这里会显示已生成的精讲和批改报告。</div>
  }

  return <div className={'app study-theme' + (background ? ' with-landmark' : '')} style={backgroundStyle(background)}>
    {background && <div className="landmark-wash" aria-hidden="true"/>}
    {appearanceOpen && <BackgroundPicker appearance={appearance} onChange={setAppearance} onClose={() => setAppearanceOpen(false)}/>}
    {tourOpen && <PreviewTourDialog onSelect={handleTour} onClose={() => setTourOpen(false)}/>}
    <aside className={navOpen ? 'sidebar open' : 'sidebar'}>
      <button className="brand" onClick={() => go('home')}><span className="brand-icon"><FlaskConical size={22}/></span>
        <span><strong>IELTS Writing Lab</strong><small>雅思写作实验室</small></span></button>
      <nav aria-label="主导航">
        {navigation.map(({ id, title, icon: Icon }) => <button key={id} className={page === id ? 'active' : ''} aria-current={page === id ? 'page' : undefined} disabled={!!busy}
          onClick={() => id === 'errors' ? openMemory() : go(id)}><Icon size={19}/>{title}{id === 'vocabulary' && vocabulary.dueCount > 0 && <span className="study-due" aria-label={vocabulary.dueCount + ' 个待复习'}>{vocabulary.dueCount}</span>}</button>)}
      </nav>
      <div className="side-bottom"><span className="dot"/><span>{previewMode ? '网页在线预览' : '本机学习空间'}</span><small>v0.1</small></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div><button className="icon-button hamburger" onClick={() => setNavOpen(!navOpen)} aria-label="切换导航"><Menu/></button><span>{navigation.find(item => item.id === page)?.title}</span></div>
        <div className="topbar-controls"><Pomodoro/><button className="button appearance-trigger" onClick={() => setAppearanceOpen(true)}><ImageIcon size={17}/> 学习背景</button>
        <button className={'mode-pill ' + (d.demo ? 'demo' : '')} onClick={() => go('settings')} disabled={!!busy}><span className="dot"/>{d.demo ? '示例模式' : '自有模型'}</button></div></header>
      <main>
        {previewMode && <PreviewBanner onOpenTour={() => setTourOpen(true)} onReset={resetPreview}/>}
        {!ready && <div className="notice" role="status">{status}</div>}
        {busy && <div className="notice working" role="status"><span className="spinner"/>{busy}</div>}
        {message && <div className={'notice ' + (message.error ? 'failure' : 'success')} role={message.error ? 'alert' : 'status'}>{message.text}
          <button className="icon-button" aria-label="关闭提示" onClick={() => setMessage(null)}><X size={17}/></button></div>}
        <fieldset className="view" disabled={!ready || !!busy}>
        {page === 'home' && <>
          <Title page="学习首页" subtitle="把每一次写作，变成下一篇的起点。" />
          <section className="hero">
            <div className="hero-copy"><h2>开始雅思写作练习</h2>
              <p>读懂题目、拆解范文，再写一篇自己的作文。</p>
              <div className="actions"><button className="button light" onClick={() => go('lesson')}>开始范文精讲 <ArrowRight size={17}/></button>
                <button className="button glass" onClick={() => go('listening')}><Headphones size={17}/> 开始听写</button>
                <button className="button glass" onClick={() => loadSample()}>载入示例素材</button>
                {previewMode && <button className="button glass" onClick={() => setTourOpen(true)}><Compass size={17}/> 怎么使用</button>}</div></div>
            {background && <button className="hero-location" title="更换学习背景" onClick={() => setAppearanceOpen(true)}><MapPin size={15}/>{background.title}{background.place && ' · ' + background.place}</button>}
          </section>
          <div className="metrics">
            <div><span className="metric-icon blue"><BookOpen size={20}/></span><span>范文精讲<strong>{history.filter(h => h.kind === 'lesson' && !h.demo).length}</strong></span></div>
            <div><span className="metric-icon mint"><ChartNoAxesColumn size={20}/></span><span>完成批改<strong>{history.filter(h => h.kind === 'grade' && !h.demo).length}</strong></span></div>
            <div className="target-metric"><span className="metric-icon gold"><PenLine size={20}/></span><div className="target-picker-slot">目标分数{targetPicker}</div></div>
          </div>
          <div className="split home-grid"><Panel title="最近学习">{recordRows(recent)}</Panel>
            <Panel title="继续写作"><p className="muted">{words ? '当前草稿 · ' + words + ' 词' : '打开工作台，写下自己的观点。'}</p>
              <button className="button primary" onClick={() => go('writing')}>打开工作台 <ArrowRight size={16}/></button>
              <button className="text-button" onClick={() => loadSample(true)}>体验示例批改</button></Panel></div>
        </>}
        {page === 'lesson' && <>
          <Title page="范文精讲" subtitle="导入原题和范文，然后按章节学习。">
            <button className="button secondary" onClick={() => loadSample()}>载入示例素材</button>
          </Title>
          <nav className="lesson-progress" aria-label="范文精讲流程">
            {lessonStages.map(({ id, name }) => <button key={id} aria-current={lessonStage === id ? 'step' : undefined}
              disabled={id === 'report' && !lesson} onClick={() => showLesson(id)}>{name}<ChevronRight size={16}/></button>)}
          </nav>
          {lessonStage === 'materials' && <>
            <Panel title="选择导入方式">
              <div className="import-methods">
                <button onClick={() => {setPreview(null); showLesson('review')}}>
                  <span className="metric-icon blue"><ClipboardPaste size={23}/></span>
                  <span><strong>粘贴文字</strong><small>直接输入英文题目和原始范文</small></span><ChevronRight size={19}/>
                </button>
                <button aria-pressed={showUploads} onClick={() => setShowUploads(value => !value)}>
                  <span className="metric-icon mint"><FileImage size={23}/></span>
                  <span><strong>上传截图</strong><small>用视觉模型识别题目和范文</small></span><ChevronRight size={19}/>
                </button>
              </div>
            </Panel>
            {showUploads && <Panel title="上传题目和范文截图">
              {d.demo ? <div className="hint"><span>截图识别需要自有模型。</span><button className="text-button" onClick={() => go('settings')}>去模型设置</button>
                {previewMode && <button className="button secondary" onClick={() => { setPreview(sampleTranscription()); showLesson('review') }}>体验识别核对界面</button>}</div> : <>
                <div className="split compact"><ImageInput label="题目截图（可多张）" files={questionFiles} onChange={setQuestionFiles}/>
                  <ImageInput label="范文截图（可多张）" files={referenceFiles} onChange={setReferenceFiles}/></div>
                <div className="actions"><button className="button primary" disabled={!questionFiles.length && !referenceFiles.length}
                  onClick={recognize}><FileImage size={17}/> 识别并核对</button><span className="muted">最多 6 张，按列表顺序识别</span></div>
              </>}
            </Panel>}
          </>}
          {lessonStage === 'review' && <div className="lesson-review">
            <Panel title={preview ? '核对识别结果' : '题目与原始范文'}>
              {preview && <div className="hint"><span>请核对题目、段落和图表数值，确认后再生成精讲。</span>
                {!!preview.notes.length && <List items={preview.notes}/>}</div>}
              <div className="fields">
                <label className="field">写作题目<textarea rows={3} maxLength={30000} lang="en" placeholder="粘贴英文题目"
                  value={preview?.question ?? d.question} onChange={e => preview ? setPreview({ ...preview, question: e.target.value }) : patch({ question: e.target.value })}/></label>
                {d.task === 'academic1' && <label className="field">图表数据与描述<textarea rows={3} maxLength={20000}
                  value={preview?.chart ?? d.chart} placeholder="核对单位、类别、数值和趋势"
                  onChange={e => preview ? setPreview({ ...preview, chart: e.target.value }) : patch({ chart: e.target.value })}/></label>}
                <label className="field">原始范文<textarea rows={9} maxLength={30000} lang="en" placeholder="粘贴完整范文，保留段落空行"
                  value={preview?.reference ?? d.reference} onChange={e => preview ? setPreview({ ...preview, reference: e.target.value }) : patch({ reference: e.target.value })}/></label>
              </div>
              {preview && <button className="text-button" onClick={() => setPreview(null)}>放弃识别结果</button>}
            </Panel>
            <Panel title="学习设置">
              <div className="fields">{taskField}{targetField}</div>
              <p className="muted">{d.demo ? '示例模式使用内置题目和范文。' : '确认后，题目和范文会发送给当前模型。'}</p>
              {!preview && <small role="status" className="muted">{status}</small>}
              <div className="actions">
                <button className="button primary" onClick={() => run('正在生成精讲', generateLesson)}><Sparkles size={17}/> {preview ? '确认原文并生成' : '生成范文精讲'}</button>
                <button className="button secondary" onClick={() => showLesson('materials')}><ArrowLeft size={16}/> 返回素材导入</button>
              </div>
            </Panel>
          </div>}
          {lessonStage === 'report' && lesson && <LessonView key={lesson.id} record={lesson} onWrite={() => {
            const { task, question, reference, chart } = lesson.source
            if (d.question !== question && d.essay.trim()
                && !window.confirm('要切换到这篇精讲的题目吗？现有作文内容会保留在草稿中。')) return
            patch({ task, question, reference, chart, ...(d.task !== task ? { deadline: null, paused_seconds: null } : {}) })
            go('writing')
          }}/>}
        </>}
        {page === 'writing' && <>
          <Title page="写作工作台" subtitle="草稿自动保存，写完后提交批改。"><div className="writing-title-actions">
            {d.mode !== 'exam' && <>
              <button className="button primary" onClick={() => go('guided')}><Layers3 size={16}/> 结构写作</button>
              <button className="button secondary" onClick={() => {go('materials'); setMaterialsTab('find')}}><BookOpen size={16}/> 找新闻素材</button>
            </>}
            <button className="button secondary" onClick={() => loadSample(true)}>载入示例草稿</button>
          </div></Title>
          <Panel title="写作设置">{questionFields}
            <div className="editor-bar"><div className="tabs" aria-label="写作模式">{Object.entries(modes).map(([value, label]) => <button key={value} aria-pressed={d.mode === value}
              className={d.mode === value ? 'selected' : ''} onClick={() => patch({ mode: value as Mode, deadline: null, paused_seconds: null })}>{label}</button>)}</div>
              <div className="actions timer"><Clock3 size={18}/><strong>{clock(time)}</strong>
                {d.deadline === null && <button className="button secondary" onClick={() => {
                  const start = Date.now()
                  setNow(start); patch({ deadline: start + (time || durations[d.task]) * 1000, paused_seconds: null })
                }}>{d.paused_seconds ? '继续' : '开始计时'}</button>}
                {d.deadline !== null && d.mode !== 'exam' && <button className="button secondary" onClick={() => patch({ deadline: null, paused_seconds: time })}>暂停</button>}
                {locked && <button className="button secondary" onClick={() => patch({ deadline: null, paused_seconds: null })}>重置</button>}
              </div></div>
          </Panel>
          <div className={d.mode === 'exam' ? '' : 'writing-grid'}>
            {d.mode !== 'exam' && <Panel title="我的提纲"><label className="field">段落与论点<textarea rows={8} maxLength={10000} value={d.outline} onChange={e => patch({ outline: e.target.value })} placeholder="记录每段的论点"/></label>
              {d.mode === 'study' && d.reference && <details className="expand"><summary>查看范文</summary><p className="pre" lang="en">{d.reference}</p></details>}</Panel>}
            <Panel title="我的作文">
              <label className="field">英文作文<textarea className="essay" lang="en" rows={12} maxLength={30000} value={d.essay} readOnly={locked}
                spellCheck={d.mode === 'study'} autoCorrect={d.mode === 'study' ? 'on' : 'off'} autoComplete="off"
                onChange={e => patch({ essay: e.target.value })} placeholder="Write your response here…" /></label>
              {locked && <p className="muted">考试计时结束，可以提交当前作文或重置计时。</p>}
              <div className="editor-bar"><div><strong>{words} / {minimum} 词</strong><br/><small className="muted" role="status">{status}</small></div>
                <div className="actions"><button className="button secondary" disabled={!words} onClick={downloadEssay}><Download size={16}/> 导出</button>
                <button className="button primary" disabled={!words} onClick={() => run('正在批改作文', submitEssay)}><Sparkles size={17}/> 提交批改</button></div></div>
            </Panel>
          </div>
        </>}
        {page === 'listening' && <ListeningPractice target={d.target} settings={settings} save={vocabulary.save}/>}
        {page === 'vocabulary' && <Vocabulary library={vocabulary}/>}
        {page === 'grade' && <><Title page="批改报告" subtitle="查看四项估分、原文证据和下一步练习。"><button className="button secondary" onClick={() => go('writing')}>返回写作</button></Title>
          {grade ? <GradeView key={grade.id} record={grade}/> : <div className="panel empty"><ChartNoAxesColumn size={26}/><p>提交作文后，报告会显示在这里。</p><button className="button primary" onClick={() => loadSample(true)}>体验示例批改</button></div>}</>}
        {page === 'history' && <><Title page="学习记录" subtitle="打开过往的精讲与批改，查看当时提交的原文。"/><Panel title="全部报告">{recordRows(history)}</Panel></>}
        {page === 'errors' && <><Title page="学习记忆" subtitle="查看哪些错误在不同作文中反复出现，并用自己的原句复练。"/>
          {memory && <MemoryView profile={memory} onOpenReport={openRecord}/>}</>}
        {page === 'guided' && <GuidedWriting draft={d.guided ?? fromWorkspace(d)} workspace={d}
          status={status} settings={settings} busy={Boolean(busy)} run={run} onChange={guided => patch({ guided })}
          onSettings={() => {setSettingsTab('providers'); go('settings')}}
          onSend={(guided, essay) => {
            if (essay.length > 30000) {setMessage({ text: '全文超过工作台长度上限，可以先导出或精简。', error: true }); return}
            if (d.essay.trim() && d.essay !== essay && !window.confirm('把结构稿送到工作台会替换那里现有的作文。结构稿仍会保存在这里。继续吗？')) return
            patch({ guided, task: guided.task, question: guided.question, chart: guided.chart, essay,
              mode: d.mode === 'exam' ? 'practice' : d.mode, deadline: null, paused_seconds: null })
            go('writing')
            setMessage({ text: '结构稿已送到写作工作台。' })
          }}/>}
        {page === 'materials' && <Materials key={materialsTab} initialTab={materialsTab} task={d.task} question={d.question}
          settings={settings} demo={d.demo} run={run} onSettings={() => {setSettingsTab('providers'); go('settings')}}/>}
        {page === 'lab' && <Suspense fallback={<p className="notice" role="status">正在加载世界地图…</p>}>
          <NewsLab settings={settings} onSettings={() => {setSettingsTab('providers'); go('settings')}}/>
        </Suspense>}
        {page === 'settings' && <>
          <Title page="模型设置" subtitle="管理文本、视觉与朗读模型，查看费用和用量。"/>
          <div className="tabs model-settings-tabs" aria-label="模型设置页面">
            <button aria-pressed={settingsTab === 'providers'} className={settingsTab === 'providers' ? 'selected' : ''} onClick={() => setSettingsTab('providers')}>模型配置</button>
            <button aria-pressed={settingsTab === 'usage'} className={settingsTab === 'usage' ? 'selected' : ''} onClick={() => setSettingsTab('usage')}>余额与用量</button>
          </div>
          {settingsTab === 'providers' ? <ProviderSettings settings={settings} demo={d.demo} onMode={demo => patch({ demo })} run={run}
            onApply={next => { changeSettings(next); patch({ demo: false }); setMessage({ text: '模型已应用，可以开始写作批改或范文精讲。' }) }}
            onClear={() => { changeSettings({ key: '' }); setMessage({ text: '已清除当前页面中的密钥。' }) }}/>
            : <UsagePanel settings={settings}/>}
        </>}
        </fieldset>
        <footer>IELTS Writing Lab <span>·</span> 独立写作训练工具</footer>
      </main>
    </div>
    <WordSelection save={vocabulary.save} page={page}/>
    {!!vocabulary.notice && <div className="study-toast" role="status">{vocabulary.notice}</div>}
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
