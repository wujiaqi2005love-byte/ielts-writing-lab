import { useState } from 'react'
import { ArrowUpRight, BookOpen, Library, Repeat2 } from 'lucide-react'
import type { Correction } from './model'
import { Expand, Panel } from './reports'

interface Topic {
  id: string
  title: string
  practice: string
  examples: { report_id: number; created_at: string; correction: Correction }[]
  occurrences: number
  latest_at: string
  essay_count: number
}
export interface MemoryProfile {
  essays: number
  recurring: number
  occurrences: number
  topics: Topic[]
}
const date = (value: string) => new Date(value).toLocaleDateString('zh-CN')

export function MemoryView({ profile, onOpenReport }: { profile: MemoryProfile; onOpenReport: (id: number) => void }) {
  const [recurringOnly, setRecurringOnly] = useState(false)
  const topics = profile.topics.filter(topic => !recurringOnly || topic.essay_count >= 2)
  return <>
    <div className="metrics">
      <div><span className="metric-icon blue"><BookOpen size={20}/></span><span>已分析作文<strong>{profile.essays}</strong></span></div>
      <div><span className="metric-icon gold"><Repeat2 size={20}/></span><span>反复出现的问题<strong>{profile.recurring}</strong></span></div>
      <div><span className="metric-icon mint"><Library size={20}/></span><span>原文错误记录<strong>{profile.occurrences}</strong></span></div>
    </div>
    <Panel title="问题画像">
      <div className="tabs" aria-label="学习记忆筛选">
        <button className={!recurringOnly ? 'selected' : ''} aria-pressed={!recurringOnly} onClick={() => setRecurringOnly(false)}>全部问题</button>
        <button className={recurringOnly ? 'selected' : ''} aria-pressed={recurringOnly} onClick={() => setRecurringOnly(true)}>反复出现</button>
      </div>
      <p className="muted memory-note">同一问题在至少两篇不同作文中出现时会标记为反复。同一篇作文重复批改按最新报告统计。</p>
      {topics.length === 0 && <div className="empty"><Library size={25}/><p>{recurringOnly
        ? '目前还没有跨作文反复出现的问题。'
        : '真实作文批改中的错误会累积到这里。你可以从写作工作台提交作文。'}</p></div>}
      {topics.map(topic => <Expand key={topic.id} title={<span className="memory-topic">
        <strong>{topic.title}</strong>{topic.essay_count >= 2 && <span className="tag suggestion">反复出现</span>}
        <small>{topic.essay_count} 篇作文 · {topic.occurrences} 处 · 最近 {date(topic.latest_at)}</small>
      </span>}>
        <div className="hint"><BookOpen size={17}/><span>{topic.practice}</span></div>
        {topic.examples.map(({ report_id, created_at, correction }) => <article key={report_id} className="memory-example">
          <blockquote lang="en">{correction.original}</blockquote>
          <p className="revised" lang="en">{correction.corrected}</p><p>{correction.explanation}</p>
          <p className="muted" lang="en">{correction.transfer}</p>
          <button className="text-button" onClick={() => onOpenReport(report_id)}>查看 {date(created_at)} 的报告 <ArrowUpRight size={15}/></button>
        </article>)}
      </Expand>)}
    </Panel>
  </>
}
