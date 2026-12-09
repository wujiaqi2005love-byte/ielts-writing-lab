import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Bookmark, BookOpen, FolderOpen, Layers3, Library, Newspaper, Search, Sparkles, Tag } from 'lucide-react'
import { api, tasks, type Settings, type Task } from './model'
import { isPreviewMode } from './preview'
import { Expand, Panel } from './reports'

const categories = {
  education: '教育', technology: '科技', environment: '环境', health: '健康',
  society: '社会', economy: '经济与就业', cities: '城市与交通', culture: '文化',
  government: '政府与公共服务', other: '其他',
}
type Category = keyof typeof categories
export type MaterialsTab = 'find' | 'library'
const viewpointLabels = {
  support: '支持观点', counter: '反方观点', condition: '条件与折中', description: '图表表达', letter: '书信用途',
}

interface Plan { category: Category; topic: string; question_type: string; queries: string[] }
interface Article { id: string; title: string; source: string; url: string; published: string; snippet: string }
interface Card {
  task: Task; question: string; plan: Plan; article: Article | null; basis: 'article' | 'feed' | 'excerpt' | 'demo'; source_note?: string
  notes: {
    title: string; context: string; lines: { en: string; zh: string }[]
    expressions: { line: number; highlight: string; explanation: string; adaptation: string; source_quote?: string }[]
    viewpoints: { role: keyof typeof viewpointLabels; point: string; reasoning: string; use: string; caveat: string }[]
  }
}
interface Filing { category: Category; tags: string[]; personal_note: string }
interface Saved { id: number; created_at: string; card: Card; filing: Filing }
interface Results { task: Task; question: string; plan: Plan; articles: Article[] }
type Run = (label: string, action: () => Promise<void>) => Promise<void>

const day = (time: string) => new Date(time).toLocaleDateString('zh-CN')
const basisLabels = { article: '已读取公开正文', feed: '基于标题与摘要的学习稿', excerpt: '按所粘贴的原文讲解', demo: '自编示例' }

function ArticleSource({ article }: { article: Article }) {
  return <div className="material-article-meta">
    <span>{article.source}</span><time dateTime={article.published}>{day(article.published)}</time>
    <a className="text-button" href={article.url} target="_blank" rel="noreferrer">阅读媒体原文 <ArrowUpRight size={15}/></a>
  </div>
}

function StudyCard({ card, onSave }: { card: Card; onSave?: () => void }) {
  return <article className="material-study">
    <header className="material-study-head">
      <div className="material-tags"><span className="tag">{card.plan.topic}</span><span className="tag">{card.plan.question_type}</span><span className="tag">{basisLabels[card.basis]}</span></div>
      <h2>{card.notes.title}</h2>
      <p lang="en">{card.question}</p>
      {card.article && <ArticleSource article={card.article}/>}
      {card.source_note && <p className="source-status">{card.source_note}</p>}
      <p className="muted">{card.notes.context}</p>
      {onSave && <button className="button primary" onClick={onSave}><Bookmark size={17}/> 收藏到素材库</button>}
    </header>
    <Panel title="双语学习稿"><ol className="material-lines">{card.notes.lines.map((line, i) => <li key={i}>
      <p lang="en">{line.en}</p><p>{line.zh}</p>
    </li>)}</ol></Panel>
    <Panel title="好句为什么好">{card.notes.expressions.map((expression, i) => <Expand key={i} title={<strong lang="en">{expression.highlight}</strong>}>
      <blockquote lang="en">{card.notes.lines[expression.line - 1]?.en}</blockquote>
      {expression.source_quote && <div className="material-source-phrase"><strong>原文短语</strong> <span lang="en">{expression.source_quote}</span></div>}
      <p>{expression.explanation}</p>
      <p className="material-label">迁移例句</p><p lang="en">{expression.adaptation}</p>
    </Expand>)}</Panel>
    <Panel title={card.task === 'task2' ? '可用于作文的观点' : '可用于写作的表达思路'}>
      <div className="material-perspectives">{card.notes.viewpoints.map((view, i) => <article key={i}>
        <span className={'tag ' + (view.role === 'counter' ? 'suggestion' : 'upgrade')}>{viewpointLabels[view.role]}</span>
        <h3>{view.point}</h3><p>{view.reasoning}</p>
        <p><strong>写作应用</strong> {view.use}</p><p className="muted"><strong>使用边界</strong> {view.caveat}</p>
      </article>)}</div>
    </Panel>
  </article>
}

function FilingForm({ entry, onSave }: { entry: Saved; onSave: (filing: Filing) => void }) {
  const [category, setCategory] = useState(entry.filing.category)
  const [tags, setTags] = useState(entry.filing.tags.join('，'))
  const [note, setNote] = useState(entry.filing.personal_note)
  return <Panel title="我的归档">
    <div className="split compact fields">
      <label className="field">分类<select aria-label="素材归档分类" value={category} onChange={e => setCategory(e.target.value as Category)}>
        {Object.entries(categories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      <label className="field">个人标签<input value={tags} maxLength={200} placeholder="例如 公共交通，反方" onChange={e => setTags(e.target.value)}/></label>
    </div>
    <label className="field">写进我的素材库<textarea value={note} maxLength={2000} rows={3} placeholder="记录我想保留的观点、句式或适用题目"
      onChange={e => setNote(e.target.value)}/></label>
    <div className="actions">
      <button className="button primary" onClick={() => onSave({ category, personal_note: note,
        tags: Array.from(new Set(tags.split(/[,，、\n]/).map(tag => tag.trim().slice(0, 28)).filter(Boolean))).slice(0, 8) })}>
        <Tag size={16}/> 保存分类和笔记</button>
    </div>
  </Panel>
}

export function Materials({ initialTab, task, question, settings, demo, run, onSettings }: {
  initialTab: MaterialsTab; task: Task; question: string; settings: Settings; demo: boolean; run: Run; onSettings: () => void
}) {
  const [tab, setTab] = useState(initialTab)
  const [taskType, setTaskType] = useState(task)
  const [prompt, setPrompt] = useState(question)
  const [keywords, setKeywords] = useState('')
  const [results, setResults] = useState<Results | null>(null)
  const [selected, select] = useState<Article | null>(null)
  const [card, setCard] = useState<Card | null>(null)
  const [readingId, setReadingId] = useState<string | null>(null)
  const [saved, setSaved] = useState<Saved[]>([])
  const [ready, setReady] = useState(false)
  const [libraryError, setLibraryError] = useState('')
  const [openId, setOpenId] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const articleEditor = useRef<HTMLDivElement>(null)
  const cardReader = useRef<HTMLDivElement>(null)
  const [taskFilter, setTaskFilter] = useState<Task | ''>('')
  const [categoryFilter, setCategoryFilter] = useState<Category | ''>('')
  const model = !demo && settings.base_url.trim() && settings.text_model.trim() ? settings : null

  function readSaved() {
    setReady(false); setLibraryError('')
    return api<{ items: Saved[] }>('/materials').then(
      result => {setSaved(result.items); setReady(true)},
      error => {setLibraryError(error.message); setReady(true)},
    )
  }
  useEffect(() => {void readSaved()}, [])
  useEffect(() => {if (selected) articleEditor.current?.scrollIntoView({ block: 'start' })}, [selected])
  useEffect(() => {if (card) cardReader.current?.scrollIntoView({ block: 'start' })}, [card])

  async function findArticles() {
    if (!prompt.trim()) throw new Error('请先填写一段作文题目。')
    const data = await api<{ plan: Plan; articles: Article[] }>('/materials/discover', 'POST', {
      task: taskType, question: prompt.trim(), keywords, config: model,
    })
    setResults({ ...data, task: taskType, question: prompt.trim() })
    select(null); setCard(null)
  }

  function useArticle(article: Article) {
    select(article)
    setCard(null)
    if (!results || (!model && !isPreviewMode())) return
    setReadingId(article.id)
    void run('正在读取媒体原文并提炼素材', async () => {
      setCard(await api<Card>('/materials/analyze', 'POST', {
        task: results.task, question: results.question, plan: results.plan, article, config: model,
      }))
    }).finally(() => setReadingId(null))
  }

  function remember(entry: Saved) {
    setSaved(entries => [entry, ...entries.filter(item => item.id !== entry.id)])
    setTaskFilter(''); setCategoryFilter(''); setQuery('')
    setOpenId(entry.id); setTab('library')
    window.scrollTo(0, 0)
  }

  const filtered = saved.filter(({ card, filing }) => (!taskFilter || card.task === taskFilter)
    && (!categoryFilter || filing.category === categoryFilter)
    && [card.notes.title, card.plan.topic, card.plan.question_type, card.question, card.article?.title,
      filing.personal_note, ...filing.tags, ...card.notes.viewpoints.map(item => item.point), ...card.notes.expressions.map(item => item.highlight)]
      .join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const opened = saved.find(entry => entry.id === openId)

  return <section className="materials-workspace">
    <header className="page-title"><div><h1>写作素材库</h1><p>从英文报道提炼好句和观点，整理成自己的写作材料。</p></div></header>
    <div className="tabs model-settings-tabs" aria-label="素材库导航">
      <button aria-pressed={tab === 'find'} className={tab === 'find' ? 'selected' : ''} onClick={() => setTab('find')}>找新闻素材</button>
      <button aria-pressed={tab === 'library'} className={tab === 'library' ? 'selected' : ''} onClick={() => setTab('library')}>我的收藏 · {saved.length}</button>
    </div>
    {tab === 'find' && <>
      <Panel title="按写作题目找报道">
        <div className="fields">
          <div className="split compact"><label className="field">题型<select aria-label="检索题型" value={taskType} onChange={e => setTaskType(e.target.value as Task)}>
            {Object.entries(tasks).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label><label className="field">补充英文关键词（可选）<input value={keywords} maxLength={100} onChange={e => setKeywords(e.target.value)} placeholder="例如 public transport"/></label></div>
          <label className="field">作文题目<textarea lang="en" rows={3} maxLength={30000} value={prompt} onChange={e => setPrompt(e.target.value)}/></label>
        </div>
        <div className="actions"><button className="button primary" onClick={() => run('正在分析题目并检索新闻', findArticles)}><Search size={17}/> 查找相关新闻</button>
          <button className="button secondary" onClick={() => run('正在载入示例素材', async () => {
            setCard(await api<Card>('/materials/demo')); setResults(null); select(null)
          })}><BookOpen size={17}/> 体验示例素材</button>
        </div>
        <p className="muted material-note">{model ? '使用当前模型提取检索词，再从主流媒体查询近 30 天的报道。'
          : '可用英文关键词搜索新闻。分析报道需要自有模型，也可以先体验内置示例。'}</p>
      </Panel>
      {results && <Panel title="相关英文新闻">
        <div className="material-tags"><span className="tag">{categories[results.plan.category]}</span><span className="tag">{results.plan.question_type}</span>
          {results.plan.queries.map(value => <span className="tag" key={value} lang="en">{value}</span>)}</div>
        {results.articles.length ? <div className="material-stories">{results.articles.map(article => <article key={article.id} className={article.id === selected?.id ? 'selected' : ''}>
          <strong lang="en">{article.title}</strong><ArticleSource article={article}/>
          <button className="button secondary" aria-pressed={article.id === selected?.id} onClick={() => useArticle(article)}>
            <Newspaper size={16}/> {readingId === article.id ? '正在读取并分析…' : article.id === selected?.id && card ? '重新分析这篇' : '用这篇做素材'}
          </button>
        </article>)}</div> : <p className="empty">近 30 天没有找到相关报道，可以换一组英文关键词。</p>}
      </Panel>}
      {selected && !card && <div className="material-anchor" ref={articleEditor}><Panel title="所选报道">
        <p lang="en">{selected.title}</p>
        <ArticleSource article={selected}/>
        {readingId ? <p className="muted" role="status">正在尝试读取公开正文，随后会生成好句讲解和观点。</p>
          : <div className="actions">{model
            ? <button className="button primary" onClick={() => useArticle(selected)}><Sparkles size={17}/> 重试读取与分析</button>
            : <button className="button secondary" onClick={onSettings}>去启用自有模型</button>}</div>}
      </Panel></div>}
      {card && <div className="material-anchor" ref={cardReader}><StudyCard card={card} onSave={() => run('正在收藏素材', async () => {
        remember(await api<Saved>('/materials', 'POST', card))
      })}/></div>}
    </>}
    {tab === 'library' && <>
      <Panel title="按分类查素材">
        <div className="material-filters">
          <label className="search-box"><Search size={17}/><input aria-label="搜索已收藏素材" placeholder="搜观点、表达、标签或题目" value={query} onChange={e => setQuery(e.target.value)}/></label>
          <label className="field">题型<select aria-label="筛选题型" value={taskFilter} onChange={e => setTaskFilter(e.target.value as Task | '')}>
            <option value="">全部题型</option>{Object.entries(tasks).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          <label className="field">主题分类<select aria-label="主题分类" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value as Category | '')}>
            <option value="">全部分类</option>{Object.entries(categories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
        </div>
        {!ready && <p className="muted" role="status">正在读取本机素材库…</p>}
        {libraryError && <div className="notice failure" role="alert">{libraryError}<button className="button secondary" onClick={() => void readSaved()}>重试</button></div>}
        {ready && !libraryError && !filtered.length && <div className="empty">
          <Library size={26}/><p>{saved.length ? '没有符合筛选条件的素材。' : '还没有收藏。找一篇与作文相关的报道，生成并保存第一张素材卡。'}</p>
          {!saved.length && <button className="button primary" onClick={() => setTab('find')}>开始找素材</button>}
        </div>}
        {Object.entries(categories).map(([id, label]) => {
          const group = filtered.filter(entry => entry.filing.category === id)
          if (!group.length) return null
          return <section className="material-shelf" key={id}><h3><FolderOpen size={17}/> {label}<small>{group.length} 条</small></h3>
            <div className="material-saved-grid">{group.map(entry => <button key={entry.id} className="material-saved" aria-pressed={openId === entry.id}
              onClick={() => setOpenId(openId === entry.id ? null : entry.id)}>
              <Layers3 size={20}/><span><strong>{entry.card.notes.title}</strong><small>{entry.card.plan.topic} · {entry.card.plan.question_type} · {day(entry.created_at)}</small>
                {!!entry.filing.tags.length && <small>{entry.filing.tags.join(' · ')}</small>}</span>
            </button>)}</div>
          </section>
        })}
      </Panel>
      {opened && filtered.some(entry => entry.id === opened.id) && <>
        <FilingForm key={opened.id} entry={opened} onSave={filing => run('正在保存分类和笔记', async () => {
          const updated = await api<Saved>('/materials/' + opened.id, 'PUT', filing)
          setSaved(items => items.map(item => item.id === updated.id ? updated : item))
          setCategoryFilter('')
        })}/>
        <StudyCard card={opened.card}/>
      </>}
    </>}
  </section>
}
