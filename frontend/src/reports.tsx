import { useState, type ReactNode } from 'react'
import { ChevronDown, Lightbulb } from 'lucide-react'
import { tasks, type Exercise, type GradeRecord } from './model'

export function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return <section className={'panel ' + className}><h2>{title}</h2>{children}</section>
}

export function Expand({ title, children }: { title: ReactNode; children: ReactNode }) {
  return <details className="expand"><summary>{title}<ChevronDown size={16} /></summary><div>{children}</div></details>
}

export function List({ items }: { items: string[] }) {
  return items.length ? <ul className="points">{items.map((item, i) => <li key={i}>{item}</li>)}</ul> : <p className="muted">暂无条目</p>
}

export function ExerciseCard({ exercise }: { exercise: Exercise }) {
  const [answer, setAnswer] = useState('')
  const [revealed, reveal] = useState(false)
  return <article className="exercise">
    <span className="tag">{exercise.kind}</span><p>{exercise.prompt}</p>
    <label className="field">你的答案<textarea rows={2} value={answer} onChange={e => setAnswer(e.target.value)} /></label>
    <button className="button secondary" onClick={() => reveal(!revealed)}>{revealed ? '收起答案' : '对照参考答案'}</button>
    {revealed && <div className="inset"><p lang="en">{exercise.answer}</p><p>{exercise.explanation}</p></div>}
  </article>
}

const severities = { error: '错误', suggestion: '建议', upgrade: '表达升级' }
export function CorrectionList({ corrections }: { corrections: GradeRecord['report']['corrections'] }) {
  if (!corrections.length) return <p className="muted">本报告暂无可定位的逐句修改。</p>
  return <>{corrections.map((c, i) => <Expand key={i} title={<span><span className={'tag ' + c.severity}>{severities[c.severity]}</span> {c.category} · <span lang="en">{c.original}</span></span>}>
    <blockquote lang="en">{c.original}</blockquote><p className="revised" lang="en">{c.corrected}</p>
    <p>{c.explanation}</p><div className="hint"><Lightbulb size={17}/><span lang="en">{c.transfer}</span></div>
  </Expand>)}</>
}

export function GradeView({ record }: { record: GradeRecord }) {
  const { report: r, source } = record
  const labels = {
    task: source.task === 'task2' ? '任务回应' : '任务完成',
    coherence: '连贯与衔接', lexical: '词汇资源', grammar: '语法多样性与准确性',
  }
  return <>
    <div className="report-lead"><div><span className="tag">{record.demo ? '示例估分区间' : '单篇作文估分区间'}</span>
      <h2 className="score">{r.lower.toFixed(1)}–{r.upper.toFixed(1)}</h2><p>{r.summary}</p>
      <small>估分仅供训练参考。目标 {source.target.toFixed(1)} · {tasks[source.task]}</small></div></div>
    <div className="criteria">{(Object.keys(labels) as (keyof typeof labels)[]).map(key => {
      const criterion = r.criteria[key]
      return <Panel title={labels[key]} key={key}><div className="criterion-score">{criterion.score.toFixed(1)}</div>
        <p>{criterion.comment}</p>{criterion.evidence.map((q, i) => <blockquote key={i} lang="en">{q}</blockquote>)}</Panel>
    })}</div>
    <Panel title="逐句批改"><CorrectionList corrections={r.corrections}/></Panel>
    <div className="split"><Panel title="写作亮点"><List items={r.strengths} /></Panel><Panel title="下一步练习"><List items={r.improvements} /></Panel></div>
    <div className="split"><Panel title="提交原文"><p className="pre" lang="en">{source.essay}</p></Panel>
      <Panel title="修改参考"><p className="pre" lang="en">{r.revised_essay}</p></Panel></div>
  </>
}
