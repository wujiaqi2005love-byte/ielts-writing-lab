import { useState } from 'react'
import { ArrowDownToLine, ArrowLeft, ChevronRight, CircleHelp, Globe2, Layers3, Plug, Search, Server, SlidersHorizontal } from 'lucide-react'
import { api, type Settings } from './model'
import { Panel } from './reports'
import openaiLogo from './brands/openai.svg'
import deepseekLogo from './brands/deepseek-color.svg'
import kimiLogo from './brands/kimi-color.svg'
import routerLogo from './brands/openrouter-color.svg'
import ollamaLogo from './brands/ollama.svg'
import lmStudioLogo from './brands/lmstudio.svg'
import mimoLogo from './brands/xiaomimimo.svg'

type Group = '模型厂商' | '聚合平台' | '本地' | '自定义'
interface Provider { name: string; url: string; group: Group; models?: string[]; logo?: string; tone?: string; speech?: [string, string] }
interface Model { id: string; name: string; vision: boolean | null }
const providers: Provider[] = [
  { name: 'OpenAI', logo: openaiLogo, tone: 'green', url: 'https://api.openai.com/v1', group: '模型厂商', models: ['gpt-4.1-mini', 'gpt-4o-mini'] },
  { name: 'DeepSeek', logo: deepseekLogo, tone: 'blue', url: 'https://api.deepseek.com', group: '模型厂商', models: ['deepseek-flash', 'deepseek-v4-pro'] },
  { name: 'Kimi', logo: kimiLogo, tone: 'violet', url: 'https://api.moonshot.cn/v1', group: '模型厂商' },
  { name: '小米 MiMo', logo: mimoLogo, tone: 'orange', speech: ['mimo-v2.5-tts', 'Mia'], url: 'https://api.xiaomimimo.com/v1', group: '模型厂商', models: ['mimo-v2.6-flash', 'mimo-v2.6-pro'] },
  { name: 'OpenRouter', logo: routerLogo, tone: 'violet', url: 'https://openrouter.ai/api/v1', group: '聚合平台' },
  { name: 'Ollama', logo: ollamaLogo, url: 'http://localhost:11434/v1', group: '本地' },
  { name: 'LM Studio', logo: lmStudioLogo, tone: 'violet', url: 'http://localhost:1234/v1', group: '本地' },
  { name: '自定义接口', url: '', group: '自定义' },
]
const icons = { 模型厂商: Globe2, 聚合平台: Layers3, 本地: Server, 自定义: SlidersHorizontal }
const groups = ['全部', '模型厂商', '聚合平台', '本地', '自定义'] as const
const empty: Settings = { base_url: '', key: '', text_model: '', vision_model: '' }

function sameEndpoint(left: string, right: string) {
  const normalize = (url: string) => url.trim().replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '')
    .replace(/^https:\/\/api\.deepseek\.com\/v1$/, 'https://api.deepseek.com')
  return normalize(left) === normalize(right)
}

function validate(config: Settings, needsModel = false) {
  let url: URL
  try { url = new URL(config.base_url.trim()) }
  catch { throw new Error('请填写有效的 Base URL。') }
  const local = ['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'].includes(url.hostname)
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.search || url.hash) {
    throw new Error('请填写 HTTPS Base URL 或本地 HTTP 地址，地址中不要包含密钥、查询参数或片段。')
  }
  if (needsModel && !config.text_model.trim()) throw new Error('请先选择或填写文本模型。')
}

interface Props {
  settings: Settings
  demo: boolean
  onMode: (demo: boolean) => void
  onApply: (settings: Settings) => void
  onClear: () => void
  run: (label: string, action: () => Promise<void>) => Promise<void>
}
export function ProviderSettings({ settings, demo, onMode, onApply, onClear, run }: Props) {
  const [group, setGroup] = useState<typeof groups[number]>('全部')
  const [query, setQuery] = useState('')
  const [current, setCurrent] = useState<Provider | null>(null)
  const [draft, setDraft] = useState(settings)
  const [loaded, setLoaded] = useState<Model[] | null>(null)
  const [filter, setFilter] = useState('')
  const [feedback, setFeedback] = useState('')
  const active = providers.find(p => p.url && sameEndpoint(p.url, settings.base_url))
  const visible = providers.filter(p => (group === '全部' || p.group === group)
    && (p.name + ' ' + p.url).toLowerCase().includes(query.trim().toLowerCase()))
  const matchingModels = (loaded ?? []).filter(model => (model.id + ' ' + model.name).toLowerCase().includes(filter.trim().toLowerCase()))

  function open(provider: Provider, useActive = false) {
    setCurrent(provider)
    setDraft(useActive || (provider.url && sameEndpoint(provider.url, settings.base_url)) ? settings : { ...empty, base_url: provider.url, speech_model: provider.speech?.[0], speech_voice: provider.speech?.[1] })
    setLoaded(null)
    setFeedback('')
    setFilter('')
  }

  function update(values: Partial<Settings>) {
    setDraft({ ...draft, ...values })
    setFeedback('')
    if ('base_url' in values || 'key' in values) setLoaded(null)
  }

  function loadModels() {
    void run('正在向供应商获取模型列表', async () => {
      setFeedback('')
      validate(draft)
      const result = await api<{ models: Model[] }>('/models', 'POST', { base_url: draft.base_url.trim(), key: draft.key })
      setLoaded(result.models)
      setFilter('')
    })
  }

  function test(kind: 'text' | 'vision') {
    void run(kind === 'text' ? '正在测试文本连接' : '正在测试视觉输入', async () => {
      setFeedback('')
      validate(draft, true)
      await api('/connect?kind=' + kind, 'POST', draft)
      setFeedback(kind === 'text' ? '文本连接通过。' : '接口接受了图像请求。可用实际截图检查识别效果。')
    })
  }

  if (current) return <>
    <button className="button secondary catalog-back" onClick={() => setCurrent(null)}><ArrowLeft size={16}/> 返回供应商目录</button>
    <Panel title={current.name + ' · 模型配置'}>
      <div className="fields">
        <label className="field">Base URL<input type="url" value={draft.base_url} maxLength={512} placeholder="https://api.example.com/v1"
          onChange={e => update({ base_url: e.target.value, key: '' })}/></label>
        <label className="field">API Key<input type="password" autoComplete="off" maxLength={4096} value={draft.key}
          onChange={e => update({ key: e.target.value })} placeholder="本地免密接口可留空"/></label>
        <div className="split compact">
          <label className="field">文本模型<input maxLength={200} value={draft.text_model} placeholder="选择或手动输入模型 ID"
            onChange={e => update({ text_model: e.target.value })}/></label>
          <label className="field">视觉模型（可选）<input maxLength={200} value={draft.vision_model} placeholder="留空时使用文本模型"
            onChange={e => update({ vision_model: e.target.value })}/></label>
        </div>
        <details className="voice-settings"><summary>语音朗读设置</summary>
          <div className="split compact fields">
            <label className="field">朗读模型（可选）<input maxLength={200} value={draft.speech_model ?? ''}
              placeholder="填写语音模型 ID" onChange={e => update({ speech_model: e.target.value })}/></label>
            <label className="field">朗读音色<input maxLength={80} value={draft.speech_voice ?? 'alloy'}
              placeholder="例如 alloy" onChange={e => update({ speech_voice: e.target.value })}/></label>
          </div>
          <p className="muted">语音使用同一 Base URL 和 API Key。支持 OpenAI 兼容语音接口和 MiMo 预设音色。</p>
        </details>
      </div>
      <div className="actions">
        <button className="button primary" onClick={loadModels}><ArrowDownToLine size={17}/> 获取模型列表</button>
        <button className="button secondary" onClick={() => test('text')}><Plug size={16}/> 测试文本连接</button>
        <button className="button secondary" onClick={() => test('vision')}>测试视觉输入</button>
      </div>
      {feedback && <p className="provider-feedback" role="status">{feedback}</p>}
      <div className="hint"><CircleHelp size={18}/><span>获取列表只向此地址发送认证信息。使用模型时，相关写作内容或图片会发送给该地址。API Key 在刷新页面后清空。</span></div>
    </Panel>
    {!!current.models?.length && <Panel title="预设模型"><p className="muted">可先填入模型 ID，再测试当前 API Key 的权限。</p>
      <div className="actions">{current.models.map(id => <button className="button secondary" key={id}
        aria-pressed={id === draft.text_model} onClick={() => update({ text_model: id })}>{id}</button>)}</div>
    </Panel>}
    {loaded && <Panel title={'供应商返回的模型 · ' + loaded.length}>
      {loaded.length > 0 ? <>
        <label className="search-box"><Search size={17}/><input aria-label="搜索模型" placeholder="按名称或模型 ID 搜索"
          value={filter} onChange={e => setFilter(e.target.value)}/></label>
        <p className="muted model-tip">供应商列表可能包含非对话模型。请选定后测试文本或视觉能力。</p>
        <div className="model-results">
          {matchingModels.length === 0 && <p className="empty">没有匹配的模型。</p>}
          {matchingModels.map(model => <div className="model-row" key={model.id}>
            <span><strong>{model.name}</strong>{model.name !== model.id && <small>{model.id}</small>}
              {model.vision === true && <small>供应商标注支持图像输入</small>}</span>
            <div className="actions"><button className="button secondary" aria-pressed={draft.text_model === model.id}
              onClick={() => update({ text_model: model.id })}>{draft.text_model === model.id ? '已选为文本' : '设为文本'}</button>
              <button className="button secondary" aria-pressed={draft.vision_model === model.id}
                onClick={() => update({ vision_model: model.id })}>{draft.vision_model === model.id ? '已选为视觉' : '设为视觉'}</button></div>
          </div>)}
        </div>
      </> : <p className="empty">接口没有返回可选模型。可以检查账号权限、启动本地模型，或手动输入模型 ID。</p>}
    </Panel>}
    <div className="actions"><button className="button primary" onClick={() => run('正在应用模型配置', async () => {
      validate(draft, true)
      onApply({ ...draft, base_url: draft.base_url.trim(), text_model: draft.text_model.trim(), vision_model: draft.vision_model.trim() })
      setCurrent(null)
    })}>应用并使用模型</button><button className="button secondary" onClick={() => setCurrent(null)}>取消</button></div>
  </>

  return <>
    <Panel title="当前配置">
      <div className="provider-current"><div><strong>{settings.text_model ? (active?.name ?? '自定义接口') : '未选择文本模型'}</strong>
        <p className="muted">{settings.text_model ? '文本 · ' + settings.text_model + (settings.vision_model ? ' ／ 视觉 · ' + settings.vision_model : '') : '从目录选择供应商，然后填写连接信息。'}</p></div>
        <div className="actions"><button className="button secondary" onClick={() => open(active ?? providers.at(-1)!, true)}>编辑当前配置</button>
          {settings.key && <button className="text-button" onClick={onClear}>清除密钥</button>}</div></div>
      <div className="tabs provider-mode" aria-label="学习模式"><button aria-pressed={demo} className={demo ? 'selected' : ''} onClick={() => onMode(true)}>示例模式</button>
        <button aria-pressed={!demo} className={!demo ? 'selected' : ''} onClick={() => onMode(false)}>自有模型</button></div>
    </Panel>
    <Panel title="供应商目录">
      <label className="search-box"><Search size={19}/><input aria-label="搜索供应商" placeholder="搜索名称或地址，例如 Kimi、OpenRouter"
        value={query} onChange={e => setQuery(e.target.value)}/></label>
      <div className="catalog">
        <div className="catalog-groups" aria-label="供应商分类">
          {groups.map(item => <button key={item} aria-pressed={group === item} onClick={() => setGroup(item)}>
            {item}<small>{item === '全部' ? providers.length : providers.filter(p => p.group === item).length}</small></button>)}
        </div>
        <div className="catalog-results">
          {visible.length === 0 && <p className="empty">没有找到匹配的供应商。</p>}
          {groups.slice(1).map(item => {
            const entries = visible.filter(p => p.group === item)
            if (!entries.length) return null
            const Icon = icons[item as Group]
            return <section className="catalog-section" key={item}><h3>{item}</h3><div className="provider-grid">
              {entries.map(provider => <button className="provider-card" key={provider.name} onClick={() => open(provider)}>
                <span className={'provider-icon ' + (provider.tone ?? '')}>{provider.logo
                  ? <img src={provider.logo} alt="" width={24} height={24}/>
                  : <Icon size={21}/>}</span>
                <span className="provider-text"><strong>{provider.name}</strong><small>{provider.url || '填写兼容接口和密钥'}</small></span>
                <ChevronRight size={17}/>
              </button>)}
            </div></section>
          })}
        </div>
      </div>
    </Panel>
  </>
}
