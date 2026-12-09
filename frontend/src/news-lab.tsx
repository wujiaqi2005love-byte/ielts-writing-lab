import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, AudioLines, Globe2, MapPin, Newspaper, RefreshCw, Search, Sparkles, Volume2, X } from 'lucide-react'
import { api, type Settings } from './model'
import { isPreviewMode } from './preview'
import { Globe, regions, type Country } from './globe'

interface Story {
  id: string
  title: string
  source: string
  url: string
  published: string
  snippet: string
}
interface Pair { en: string; zh: string }
interface Reading { title_zh?: string; sentences: Pair[] }
const nations = regions.flatMap(region => region.country ? [region.country] : [])
  .sort((a, b) => a.label.localeCompare(b.label, 'zh-Hans'))
const defaultCountry = nations.find(country => country.code === 'GB') ?? nations[0]
const formatTime = (time: string) => new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(time))

function RegionPicker({ onSelect }: { onSelect: (country: Country) => void }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const options = query.trim() ? nations.filter(country => [country.code, country.name, country.label]
    .some(value => value.toLowerCase().includes(query.trim().toLowerCase()))).slice(0, 9) : []
  return <div className="region-search" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <label className="search-box"><Search size={18}/>
      <input placeholder="搜索国家或地区" aria-label="搜索国家或地区" aria-expanded={open && !!options.length}
        value={query} onFocus={() => setOpen(true)} onChange={event => {setQuery(event.target.value); setOpen(true)}}
        onKeyDown={event => {
          if (event.key === 'Escape') setOpen(false)
          if (event.key === 'Enter' && options[0]) {
            onSelect(options[0]); setQuery(''); setOpen(false)
          }
        }}/>
    </label>
    {open && !!options.length && <div className="region-options">
      {options.map(country => <button key={country.code} onClick={() => {
        onSelect(country); setQuery(''); setOpen(false)
      }}>{country.label}<small>{country.name}</small></button>)}
    </div>}
  </div>
}

export default function NewsLab({ settings, onSettings }: { settings: Settings; onSettings: () => void }) {
  const [country, setCountry] = useState<Country>(defaultCountry)
  const [recenter, setRecenter] = useState(0)
  const [refresh, setRefresh] = useState(0)
  const [result, setResult] = useState<{ country: string; stories: Story[]; error?: string } | null>(null)
  const [article, setArticle] = useState<Story | null>(null)
  const [ranking, setRanking] = useState(false)
  const [rankError, setRankError] = useState('')
  const requestRef = useRef<symbol | null>(null)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ code: country.code, name: country.name })
    if (refresh) params.set('fresh', 'true')
    api<{ stories: Story[] }>('/news?' + params).then(
      data => { if (active) setResult({ country: country.code, stories: data.stories }) },
      error => { if (active) setResult({ country: country.code, stories: [], error: error.message }) },
    )
    return () => { active = false }
  }, [country, refresh])

  function select(next: Country, center: boolean) {
    if (center) setRecenter(n => n + 1)
    if (next.code !== country.code) {
      requestRef.current = null
      setRanking(false)
      setRankError('')
      setResult(null)
      setRefresh(0)
      setCountry(next)
    }
  }

  async function rankStories() {
    if (!result?.stories.length) return
    const request = Symbol()
    requestRef.current = request
    setRanking(true); setRankError('')
    try {
      const ordered = await api<{ ids: string[] }>('/news/rank', 'POST', {
        country: country.name, config: settings, headlines: result.stories.map(({ id, title, source, published }) => ({ id, title, source, published })),
      })
      if (requestRef.current !== request) return
      const order = new Map(ordered.ids.map((id, i) => [id, i]))
      const stories = [...result.stories].sort((a, b) => (order.get(a.id) ?? 100) - (order.get(b.id) ?? 100))
      setResult({ ...result, stories })
    } catch (err) {
      if (requestRef.current === request) setRankError(err instanceof Error ? err.message : '筛选失败。')
    } finally { if (requestRef.current === request) setRanking(false) }
  }

  return <div className="news-lab">
    <header className="news-heading">
      <div><p className="news-eyebrow"><Globe2 size={16}/> 英语实验室</p><h1>环游世界新闻</h1><p>转动地球，选择一个国家，从近期报道开始练习英语。</p></div>
      <RegionPicker onSelect={next => select(next, true)}/>
    </header>
    <div className="news-atlas">
      <section className="orb-stage" aria-label="世界地图">
        <div className="orbit-grid" aria-hidden="true"/>
        <Globe selected={country} onSelect={next => select(next, false)} recenter={recenter}/>
        <p className="orb-help">拖动旋转 · 点击国家 · 使用 + / − 缩放</p>
      </section>
      <section className="news-feed" aria-label={country.label + '的近期新闻'}>
        <div className="feed-heading"><div><span><MapPin size={15}/> 近 7 天</span><h2>{country.label}</h2><p lang="en">{country.name}</p></div>
          <button className="icon-button" aria-label="刷新新闻" disabled={result === null || ranking} onClick={() => { setResult(null); setRefresh(n => n + 1) }}><RefreshCw size={18}/></button></div>
        {result === null && <p className="feed-state" role="status"><span className="spinner"/> 正在查找近期英文报道…</p>}
        {result?.error && <p className="feed-state" role="alert">{result.error}</p>}
        {result && !result.error && !result.stories.length && <p className="feed-state">这一地区近期没有找到符合条件的报道。可刷新或选择其他国家。</p>}
        {!!result?.stories.length && settings.text_model && <button className="feed-rank" disabled={ranking} onClick={rankStories}><Sparkles size={15}/> {ranking ? '正在按相关度筛选' : '按相关度 AI 筛选'}</button>}
        {rankError && <p className="feed-state" role="alert">{rankError}</p>}
        <div className="feed-stories">{result?.stories.map(story => <button className="story-tile" key={story.id} onClick={() => setArticle(story)}>
          <span className="story-meta"><strong>{story.source}</strong><time dateTime={story.published}>{formatTime(story.published)}</time></span>
          <strong lang="en" className="story-title">{story.title}</strong><span className="story-open">进入学习 <ArrowUpRight size={15}/></span>
        </button>)}</div>
      </section>
    </div>
    {article && <NewsReader key={article.id} story={article} settings={settings} onClose={() => setArticle(null)} onSettings={onSettings}/>}
  </div>
}

function NewsReader({ story, settings, onClose, onSettings }: {
  story: Story; settings: Settings; onClose: () => void; onSettings: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const player = useRef<HTMLAudioElement>(null)
  const [reading, setReading] = useState<Reading | null>(null)
  const [kind, setKind] = useState<'brief' | 'original'>('brief')
  const [pasted, setPasted] = useState('')
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const [audio, setAudio] = useState<string | null>(null)
  const [speaking, setSpeaking] = useState(false)
  const mounted = useRef(true)
  const speech = typeof window.speechSynthesis?.speak === 'function'
  const en = reading?.sentences.map(pair => pair.en).join(' ') ?? story.title

  useEffect(() => {
    mounted.current = true
    dialog.current?.showModal()
    return () => {
      mounted.current = false
      window.speechSynthesis?.cancel()
    }
  }, [])
  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio) }, [audio])
  useEffect(() => { if (audio) void player.current?.play().catch(() => {}) }, [audio])

  async function work(label: string, action: () => Promise<void>) {
    setPending(label); setError('')
    try { await action() }
    catch (error) { if (mounted.current) setError(error instanceof Error ? error.message : '请求失败，请重试。') }
    finally { if (mounted.current) setPending('') }
  }
  function config() {
    if (isPreviewMode() && (!settings.base_url || !settings.text_model.trim())) return null
    if (!settings.base_url || !settings.text_model.trim()) throw new Error('请先在模型设置应用文本模型。')
    return settings
  }

  async function brief() {
    const data = await api<Reading>('/news/reading', 'POST', { title: story.title, source: story.source, snippet: story.snippet, config: config() })
    setReading(data); setKind('brief'); setAudio(null)
  }

  async function original() {
    const sentences = Array.from(new Intl.Segmenter('en', { granularity: 'sentence' }).segment(pasted.trim()), item => item.segment.trim()).filter(Boolean)
    if (!sentences.length || sentences.length > 60) throw new Error('请粘贴英文原文，每次最多 60 句。')
    const data = await api<Reading>('/news/translate', 'POST', { sentences, config: config() })
    setReading(data); setKind('original'); setAudio(null)
  }

  function speak(text: string) {
    if (!speech) return
    setError('')
    window.speechSynthesis.cancel()
    player.current?.pause()
    const item = new SpeechSynthesisUtterance(text)
    item.lang = 'en-US'
    item.rate = .9
    const voice = window.speechSynthesis.getVoices().find(voice => /^en[-_]/i.test(voice.lang))
    if (voice) item.voice = voice
    item.onend = () => setSpeaking(false)
    item.onerror = event => {
      setSpeaking(false)
      if (event.error !== 'canceled' && event.error !== 'interrupted') setError('浏览器语音不可用，可尝试模型朗读。')
    }
    window.speechSynthesis.speak(item)
    setSpeaking(true)
  }

  async function synthesize() {
    if (isPreviewMode()) throw new Error('网页预览环境暂不连接云端语音模型，可点击「浏览器朗读」直接试听英语发音，或下载桌面版配置语音接口。')
    if (!settings.speech_model?.trim()) throw new Error('请先在模型设置填写朗读模型。')
    if (en.length > 4000) throw new Error('模型朗读每次最多 4000 字符，可使用浏览器朗读或分段学习。')
    window.speechSynthesis?.cancel(); setSpeaking(false)
    const response = await fetch('/api/news/speech', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: { base_url: settings.base_url, key: settings.key }, text: en, model: settings.speech_model, voice: settings.speech_voice || 'alloy' }),
    })
    if (!response.ok) {
      const info = await response.json().catch(() => null)
      throw new Error(info?.detail || '语音生成失败。')
    }
    const blob = await response.blob()
    if (mounted.current) setAudio(URL.createObjectURL(blob))
  }

  return <dialog className="reader-dialog" ref={dialog} onClose={onClose} aria-labelledby="story-title">
    <div className="reader-shell">
      <header className="reader-head">
        <div className="reader-meta"><Newspaper size={17}/><span>{story.source}</span><time dateTime={story.published}>{formatTime(story.published)}</time></div>
        <button className="icon-button" aria-label="关闭新闻" autoFocus onClick={() => dialog.current?.close()}><X size={22}/></button>
        <h2 id="story-title" lang="en">{story.title}</h2>
        {reading?.title_zh && <p>{reading.title_zh}</p>}
        <a className="button glass reader-link" href={story.url} target="_blank" rel="noreferrer">阅读媒体原文 <ArrowUpRight size={16}/></a>
      </header>
      <main className="reader-body">
        {story.snippet && <p className="news-snippet" lang="en">{story.snippet}</p>}
        <div className="actions reading-actions">
          <button className="button primary" disabled={!!pending} onClick={() => work('正在生成双语学习稿', brief)}><Sparkles size={17}/> 生成双语学习稿</button>
          {speech && <button className="button secondary" onClick={() => {
            if (speaking) {window.speechSynthesis.cancel(); setSpeaking(false)} else speak(en)
          }}><Volume2 size={17}/> {speaking ? '停止朗读' : '浏览器朗读'}</button>}
          <button className="button secondary" disabled={!!pending} onClick={() => work('正在生成模型语音', synthesize)}><AudioLines size={17}/> 模型朗读</button>
        </div>
        {!settings.text_model && <button className="text-button" onClick={onSettings}>去配置模型</button>}
        {pending && <p className="notice working" role="status"><span className="spinner"/>{pending}</p>}
        {error && <p className="notice failure" role="alert">{error}</p>}
        {audio && <audio controls ref={player} src={audio} aria-label="模型生成的英语朗读"/>}
        {reading && <section className="reader-sentences" aria-label="逐句对照译文">
          <div className="reader-section-title"><h3>逐句学习</h3><span>{kind === 'brief' ? 'AI 学习短稿 · 查看原文可核对细节' : '用户提供的原文 · 模型逐句翻译'}</span></div>
          <ol>{reading.sentences.map((pair, i) => <li key={i}>
            <div><p lang="en">{pair.en}</p><p lang="zh-CN">{pair.zh}</p></div>
            {speech && <button className="icon-button" aria-label={'朗读第 ' + (i + 1) + ' 句'} onClick={() => speak(pair.en)}><Volume2 size={17}/></button>}
          </li>)}</ol>
        </section>}
        <details className="paste-article"><summary>粘贴原文逐句翻译</summary>
          <p className="muted">从媒体页面打开原文后，可以粘贴你要练习的段落。</p>
          <label className="field">英语原文<textarea value={pasted} rows={5} maxLength={14000} onChange={event => setPasted(event.target.value)}/></label>
          <button className="button primary" disabled={!pasted.trim() || !!pending} onClick={() => work('正在逐句翻译', original)}>翻译所粘贴的句子</button>
        </details>
      </main>
    </div>
  </dialog>
}
