import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, Lightbulb, PenLine } from 'lucide-react'
import { tasks, type LessonRecord, type Term } from './model'
import { ExerciseCard, Expand, List, Panel } from './reports'

const sections = ['审题与立场', '段落与逐句', '词汇与练习', '全文与复盘']
function Terms({ items }: { items: Term[] }) {
  return <div className="terms">{items.map((item, i) => <div key={i}><strong lang="en">{item.term}</strong><p>{item.meaning}</p><small lang="en">{item.example}</small></div>)}</div>
}

export function LessonView({ record, onWrite }: { record: LessonRecord; onWrite: () => void }) {
  const [section, setSection] = useState(0)
  const [revised, setRevised] = useState(false)
  const sectionTop = useRef<HTMLHeadingElement>(null)
  const { report: r, source } = record
  const sourceParagraphs = source.reference.split(/\n\s*\n/).map(text => text.trim()).filter(Boolean)
  const paragraphMatch = sourceParagraphs.length > 1 && sourceParagraphs.length === r.paragraphs.length
  const numbered = r.sentences.map((sentence, sentenceIndex) => {
    const matches = paragraphMatch
      ? sourceParagraphs.flatMap((text, index) => text.includes(sentence.original) ? [index] : [])
      : []
    return { ...sentence, sentenceIndex, paragraphIndex: matches.length === 1 ? matches[0] : -1 }
  })
  const sentenceGroups = r.paragraphs.map((paragraph, index) => ({
    paragraph, sentences: numbered.filter(item => item.paragraphIndex === index),
  }))
  const remaining = numbered.filter(item => item.paragraphIndex === -1)

  function select(index: number, scroll = false) {
    setSection(index)
    if (scroll) requestAnimationFrame(() => {
      sectionTop.current?.focus({ preventScroll: true })
      sectionTop.current?.scrollIntoView({ block: 'start' })
    })
  }

  function sentences(rows: typeof remaining) {
    return rows.map(s => <Expand key={s.sentenceIndex} title={<span lang="en">{s.original}</span>}>
      <p>{s.translation}</p><p><strong>{s.function}</strong> · {s.grammar}</p>
      <div className="hint"><Lightbulb size={17}/><span lang="en">{s.transfer}</span></div>
    </Expand>)
  }

  return <div className="lesson-reader">
    <div className="report-lead">
      <div><span className="tag">{record.demo ? '示例精讲' : tasks[source.task]}</span><h2>{r.question_type}</h2>
        <p lang="en">{source.question}</p></div>
      <span className="tag">目标 {source.target.toFixed(1)}</span>
    </div>
    <div className="lesson-reader-layout">
      <aside className="lesson-contents"><h3><BookOpen size={17}/> 精讲目录</h3>
        {sections.map((label, index) => <button key={label} aria-current={section === index ? 'step' : undefined}
          onClick={() => select(index)}><span>{label}</span><ChevronRight size={16}/></button>)}
      </aside>
      <section className="lesson-chapter" aria-labelledby="chapter-heading">
        <h2 tabIndex={-1} ref={sectionTop} id="chapter-heading">{sections[section]}</h2>
        {section === 0 && <>
          <Panel title="读懂题目"><p>{r.translation}</p><Terms items={r.keywords}/></Panel>
          <Panel title="可选立场与跑题风险">
            {r.positions.map((position, i) => <div key={i} className="inset"><strong>{position.title}</strong><p>{position.advice}</p></div>)}
            <List items={r.risks}/>
          </Panel>
        </>}
        {section === 1 && <>
          <Panel title="行文逻辑图">
            <ol className="paragraph-map">{sentenceGroups.map(({ paragraph: p, sentences: rows }, i) => <li key={i}>
              <h3>{p.title}</h3><p className="muted">{p.purpose}</p>
              <div className="chain">{p.chain.map((item, j) => <span key={j}>{j > 0 && <ArrowRight size={15}/>} {item}</span>)}</div>
              {p.evidence && !rows.some(row => row.original.includes(p.evidence)) && <blockquote lang="en">{p.evidence}</blockquote>}
              {sentences(rows)}
            </li>)}</ol>
          </Panel>
          {!!remaining.length && <Panel title="范文逐句解析">{sentences(remaining)}</Panel>}
        </>}
        {section === 2 && <>
          <Panel title="常用词汇与搭配"><Terms items={r.vocabulary}/></Panel>
          <Panel title="专项练习">{r.exercises.map((exercise, i) => <ExerciseCard key={i} exercise={exercise}/>)}</Panel>
        </>}
        {section === 3 && <>
          <Panel title="全文对读">
            <div className="tabs" aria-label="范文版本">
              <button className={!revised ? 'selected' : ''} aria-pressed={!revised} onClick={() => setRevised(false)}>原始范文</button>
              <button className={revised ? 'selected' : ''} aria-pressed={revised} onClick={() => setRevised(true)}>改进范文</button>
            </div>
            <p className="pre essay-reading" lang="en">{revised ? r.revised_reference : source.reference}</p>
          </Panel>
          <Panel title="复盘与练习计划">
            <h3>范文优点</h3><List items={r.strengths}/>
            <h3>可改进之处</h3><List items={r.improvements}/>
            <h3>下一次练习</h3><List items={r.plan}/>
          </Panel>
        </>}
        <div className="chapter-actions">
          {section > 0 && <button className="button secondary" onClick={() => select(section - 1, true)}><ArrowLeft size={16}/> 上一节</button>}
          {section < sections.length - 1
            ? <button className="button primary" onClick={() => select(section + 1, true)}>下一节 · {sections[section + 1]} <ArrowRight size={16}/></button>
            : <button className="button primary" onClick={onWrite}><PenLine size={17}/> 去独立写作</button>}
        </div>
      </section>
    </div>
  </div>
}
