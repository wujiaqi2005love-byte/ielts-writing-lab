import { useRef, useState } from 'react'
import { ArrowDownToLine, ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Lightbulb, PenLine, Plus, Sparkles } from 'lucide-react'
import { api, tasks, wordCount, type Draft, type GuidedDraft, type GuidedLayout, type Settings } from './model'
import { isPreviewMode } from './preview'
import { Panel } from './reports'
import { applyStarter, compose, fromWorkspace, insertExample, matchedStarter, recommendedLayout, sectionText, structures, type Field } from './writing-structures'

interface Hint { title: string; why: string; sentence: string }
type Run = (label: string, work: () => Promise<void>) => Promise<void>
const MINIMUM = { academic1: 150, general1: 150, task2: 250 }

function localExamples(question: string, id: string, starter: string | undefined): Hint[] {
  if (!/income gap|income inequality|differences in earnings/i.test(question)) return []
  const examples: Record<string, Hint> = {
    intro_context: { title: '改写题目里的「最有效方式」', why: '把题目的绝对判断表达清楚，正文才能讨论它是否真是最有效的措施。',
      sentence: 'It is often argued that reducing the pay gap is the most effective way to improve social well-being.' },
    intro_position: { title: '部分同意', why: '承认缩小收入差距有帮助，再说明健康、住房等因素也影响幸福感。',
      sentence: 'In my view, narrower income gaps can reduce hardship, but accessible public services are also essential to a happier society.' },
    body_a_point: { title: '从经济压力切入', why: '把收入差距与可负担开支联系起来，让观点更具体。',
      sentence: 'One reason to support this view is that higher incomes for low-paid households can reduce financial stress.' },
    body_a_reason: { title: '解释钱怎么影响生活', why: '补出「可支配收入增加 → 基本开支更可负担 → 压力降低」的因果链。',
      sentence: 'This is because families with more disposable income are better able to cover rent and food without relying on debt.' },
    body_a_example: { title: '用必要开支举例', why: '以假设家庭说明论点，避免编造调查数据。',
      sentence: 'For example, a worker who can afford reliable childcare may find it easier to remain in employment.' },
    body_b_point: { title: '承认效果有边界', why: '解释为什么同样的收入分配下，公共服务质量仍然会改变幸福感。',
      sentence: 'However, equal earnings alone cannot guarantee a good quality of life where healthcare is difficult to access.' },
    body_b_reason: { title: '补充另一条因果链', why: '将医疗服务和健康安全感联系起来，清楚比较不同政策的作用。',
      sentence: 'One reason is that delayed treatment can reduce well-being regardless of how evenly income is distributed.' },
    body_b_example: { title: '用社区差异举例', why: '比较条件相近的社区，可以突出医疗服务这个不同变量。',
      sentence: 'For instance, two towns with similar wages may offer very different quality of life if only one has accessible clinics.' },
    summary_position: { title: '回到部分同意的立场', why: '总结两段已经建立的理由，不在这里加新论点。',
      sentence: 'In conclusion, reducing excessive income inequality can improve well-being, but it works best alongside investment in essential services.' },
  }
  const example = examples[id]
  if (!example) return []
  if (id === 'intro_context' && starter) {
    const continuation = starter.endsWith('about')
      ? 'the effect of income inequality on social well-being.'
      : 'narrowing the income gap is the most effective way to improve social well-being.'
    return [{ ...example, sentence: starter + ' ' + continuation }]
  }
  return [example]
}

export function GuidedWriting({ draft, workspace, status, settings, busy, run, onChange, onSend, onSettings }: {
  draft: GuidedDraft
  workspace: Draft
  status: string
  settings: Settings
  busy: boolean
  run: Run
  onChange: (draft: GuidedDraft) => void
  onSend: (draft: GuidedDraft, essay: string) => void
  onSettings: () => void
}) {
  const structure = structures[draft.layout]
  const [active, setActive] = useState(0)
  const [hintField, setHintField] = useState<string | null>(null)
  const [options, setOptions] = useState<Hint[]>([])
  const [hintType, setHintType] = useState('')
  const [working, setWorking] = useState(false)
  const [notice, setNotice] = useState('')
  const editor = useRef<HTMLDivElement>(null)
  const hintRequest = useRef(0)
  const block = structure.sections[Math.min(active, structure.sections.length - 1)]
  const essay = compose(draft)
  const count = wordCount(essay)
  const model = !workspace.demo && settings.base_url.trim() && settings.text_model.trim() ? settings : null
  const fromDifferentQuestion = workspace.question.trim() && (workspace.question !== draft.question || workspace.task !== draft.task)

  function clearHint() {
    hintRequest.current += 1
    setWorking(false)
    setHintField(null); setOptions([]); setHintType(''); setNotice('')
  }

  function layout(value: GuidedLayout) {
    clearHint()
    setActive(0)
    const nextTask = structures[value].task
    const chart = nextTask === 'academic1'
      ? (draft.task === 'academic1' ? draft.chart : workspace.chart)
      : ''
    onChange({ ...draft, layout: value, task: nextTask, chart })
  }

  function write(part: Field, value: string) {
    onChange({ ...draft, slots: { ...draft.slots, [part.id]: value.slice(0, 2400) } })
  }

  function goTo(index: number, scroll = false) {
    setActive(index)
    clearHint()
    if (scroll) window.requestAnimationFrame(() => editor.current?.scrollIntoView({ block: 'start' }))
  }

  function hint(part: Field) {
    if (hintField === part.id && !working) { clearHint(); return }
    setHintField(part.id); setOptions([]); setNotice('')
    if (!model) {
      setHintType(isPreviewMode() ? '预览示例提示' : '本地提示')
      const starter = matchedStarter(draft.slots[part.id] ?? '', part.starters)
      const builtIn = localExamples(draft.question, part.id, starter)
      if (builtIn.length || !isPreviewMode()) {
        setOptions(builtIn)
        return
      }
      void api<{ options: Hint[] }>('/guided/hints', 'POST', {
        layout: draft.layout, field: part.title, starter: starter ?? '', question: draft.question,
      }).then(result => setOptions(result.options))
      return
    }
    if (!draft.question.trim()) {
      setHintType('本地提示')
      setNotice('填写题目后，AI 可以给你贴合该题的例句。')
      return
    }
    setHintType('AI 提示')
    setWorking(true)
    const request = ++hintRequest.current
    void run('正在准备这个模块的写作提示', async () => {
      const fragment = draft.slots[part.id] ?? ''
      const context = [draft.slots.intro_position, sectionText(block, draft.slots)].filter(Boolean).join('\n')
      const payload = {
        task: draft.task, question: draft.question.trim(), layout: draft.layout, section: block.title,
        field: part.title, goal: part.goal, target: workspace.target, fragment,
        starter: matchedStarter(fragment, part.starters) ?? '', context: context.slice(0, 4800),
        chart: draft.task === 'academic1' ? draft.chart.slice(0, 6000) : '', config: model,
      }
      const result = await api<{ options: Hint[] }>('/guided/hints', 'POST', payload)
      if (request === hintRequest.current) setOptions(result.options)
    }).finally(() => {
      if (request === hintRequest.current) setWorking(false)
    })
  }

  function insert(part: Field, sentence: string) {
    const next = insertExample(draft.slots[part.id] ?? '', sentence, part.starters)
    if (next.length > 2400) { setNotice('这一栏已接近字数上限，请先整理内容。'); return }
    write(part, next)
    setNotice('已填入这一栏，并更新全文预览。')
  }

  function download() {
    const address = URL.createObjectURL(new Blob([essay], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = address; link.download = 'ielts-guided-draft.txt'; link.click()
    window.setTimeout(() => URL.revokeObjectURL(address), 1000)
  }

  return <div className="guided-page">
    <header className="page-title"><div><h1>结构写作</h1><p>选结构、逐段写，随时查看拼成的全文。</p></div>
      <button className="button primary" disabled={!count} onClick={() => onSend(draft, essay)}><PenLine size={16}/> 送到写作工作台</button>
    </header>
    <Panel title="题目与结构">
      {fromDifferentQuestion && <div className="guided-switch"><span>写作工作台还有一份不同的题目。</span>
        <button className="button secondary" onClick={() => {
          if (essay && !window.confirm('使用工作台的题目并保留当前模块中的文字？')) return
          onChange(fromWorkspace(workspace, draft.slots)); goTo(0)
        }}>使用工作台题目</button></div>}
      <div className="guided-inputs">
        <label className="field">作文题目<textarea lang="en" rows={3} value={draft.question} maxLength={30000}
          placeholder="输入英文题目，或从写作工作台进入" onChange={event => {
            onChange({ ...draft, question: event.target.value })
            clearHint()
          }}/></label>
        <div>
          <label className="field">结构模板<select value={draft.layout} aria-label="结构模板" onChange={event => layout(event.target.value as GuidedLayout)}>
            <optgroup label="Task 2">{Object.entries(structures).filter(([, value]) => value.task === 'task2')
              .map(([id, value]) => <option key={id} value={id}>{value.name}</option>)}</optgroup>
            <optgroup label="Task 1"><option value="chart">{structures.chart.name}</option><option value="letter">{structures.letter.name}</option></optgroup>
          </select></label>
          <button className="text-button" disabled={!draft.question.trim()} onClick={() => layout(recommendedLayout(draft.task, draft.question))}>按题目选结构</button>
        </div>
      </div>
      {draft.task === 'academic1' && <label className="field guided-chart">图表数据与描述<textarea rows={3} maxLength={20000} value={draft.chart}
        onChange={event => { onChange({ ...draft, chart: event.target.value }); clearHint() }} placeholder="填写核心数据和整体变化，供提示参考"/></label>}
      <p className="guided-outline"><BookOpen size={17}/><span>{structure.outline}</span></p>
    </Panel>
    <div className="guided-grid">
      <nav className="guided-steps" aria-label="写作段落">
        {structure.sections.map((item, index) => {
          const finished = item.fields.filter(part => draft.slots[part.id]?.trim()).length
          return <button key={item.id} aria-current={index === active ? 'step' : undefined} onClick={() => goTo(index)}>
            <span className="guided-step-number">{finished === item.fields.length ? <Check size={14}/> : index + 1}</span>
            <span><strong>{item.title}</strong><small>{finished}/{item.fields.length} 个模块已填写</small></span><ChevronRight size={16}/>
          </button>
        })}
      </nav>
      <div className="guided-editor" ref={editor}>
        <Panel title={block.title}>
          <p className="muted">{block.purpose}</p>
          {block.fields.map(part => {
            const content = draft.slots[part.id] ?? ''
            const starter = matchedStarter(content, part.starters)
            const showing = hintField === part.id
            return <section className="guided-field" key={part.id} aria-label={part.title}>
              <div className="guided-field-title"><h3>{part.title}</h3>
                <button className="button secondary" aria-expanded={showing} disabled={Boolean(model && busy)} onClick={() => hint(part)}><Lightbulb size={16}/> {model ? 'AI 提示' : '写作提示'}</button></div>
              <p className="muted">{part.goal}</p>
              {part.starters.length > 0 && <div className="guided-starters" aria-label={part.title + '句型'}>
                {part.starters.map(value => <button aria-pressed={value === starter} key={value} lang="en" onClick={() => {
                  write(part, applyStarter(content, value, part.starters)); clearHint()
                }}>{value}</button>)}</div>}
              <label className="field"><textarea lang="en" rows={3} aria-label={part.title} placeholder="写下你的英文表达"
                maxLength={2400} value={content} onChange={event => write(part, event.target.value)}/></label>
              {showing && <div className="guided-hints">
                <span className="tag"><Sparkles size={13}/> {hintType}</span>
                {working && <p role="status">正在根据你目前的内容准备建议…</p>}
                {!working && !options.length && <p className="muted">{part.goal}</p>}
                {options.map((option, index) => <article key={index} className="guided-option">
                  <strong>{option.title}</strong><p>{option.why}</p><blockquote lang="en">{option.sentence}</blockquote>
                  <button className="button secondary" onClick={() => insert(part, option.sentence)}><Plus size={15}/> 补到我的作文</button>
                </article>)}
                {!!notice && <p className="muted" role="status">{notice}</p>}
                {!model && <button className="text-button" onClick={onSettings}>去启用自有模型</button>}
              </div>}
            </section>
          })}
          <div className="guided-footer">
            {active > 0 && <button className="button secondary" onClick={() => goTo(active - 1, true)}><ArrowLeft size={16}/> 上一段</button>}
            {active + 1 < structure.sections.length && <button className="button primary" onClick={() => goTo(active + 1, true)}>下一段 <ArrowRight size={16}/></button>}
          </div>
        </Panel>
      </div>
      <Panel title="全文预览" className="guided-preview">
        <div className="guided-preview-meta"><span className="tag">{tasks[draft.task]}</span><strong>{count} / {MINIMUM[draft.task]} 词</strong></div>
        {essay ? <p className="pre guided-text" lang="en">{essay}</p> : <p className="muted">填写模块后，段落会按顺序拼成全文。</p>}
        <div className="guided-footer"><small role="status" className="muted">{status}</small>
          <button className="button secondary" disabled={!count} onClick={download}><ArrowDownToLine size={16}/> 导出文本</button></div>
      </Panel>
    </div>
  </div>
}
