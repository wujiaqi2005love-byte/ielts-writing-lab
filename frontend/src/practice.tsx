import { useEffect, useRef, useState } from 'react'
import { BookPlus, Check, Headphones, Volume2 } from 'lucide-react'
import { api, type Settings } from './model'
import { isPreviewMode } from './preview'
import { Panel } from './reports'

type Level = 'A2' | 'B1' | 'B2' | 'C1'
type Topic = 'education' | 'technology' | 'environment' | 'society'
type Passage = { title: string; sentences: { en: string; zh: string }[]; source?: string; url?: string; published?: string }
type Mode = 'dictation' | 'translation'
export type SaveWord = (word: string, context?: string) => Promise<void>
const samples: Record<Level, [string, string][]> = {
  A2: [
    ['Our town has a new garden.', '我们镇上有了一个新花园。'],
    ['People grow flowers and vegetables there.', '人们在那里种花和蔬菜。'],
    ['Children can help after school.', '孩子们放学后可以来帮忙。'],
    ['On Saturdays, neighbors work together and share what they grow.', '星期六，邻居们一起干活，分享自己种的东西。'],
  ],
  B1: [
    ['A public garden has opened on a piece of land that was empty for years.', '一座公共花园在一块闲置多年的土地上开放了。'],
    ['People can grow vegetables or learn how to take care of plants.', '人们可以种蔬菜，也可以学习如何养护植物。'],
    ['Volunteers take turns watering the garden during hot weather.', '天气炎热时，志愿者轮流给花园浇水。'],
    ['They hope the project will give neighbors more chances to meet one another.', '他们希望这个项目能让邻居们有更多见面的机会。'],
  ],
  B2: [
    ['When a neighborhood turns unused land into a public garden, the benefits can reach far beyond the plants themselves.', '当一个社区把闲置土地变成公共花园时，收益可以远超花草本身。'],
    ['Residents who rarely meet in everyday life can share tools, exchange advice and work towards a common goal.', '日常生活中很少见面的居民可以共享工具、交流经验，并为一个共同目标努力。'],
    ['However, the project can only last if volunteers agree on how to divide work and maintain access for everyone.', '不过，只有志愿者就如何分工和保证所有人都能使用花园达成共识，项目才能长期维持。'],
    ['Without a clear plan, even a popular garden may struggle to find enough people to look after it.', '如果缺乏明确计划，即便是很受欢迎的花园，也可能难以找到足够的人来照料。'],
  ],
  C1: [
    ['Transforming neglected urban land into a community garden can strengthen social ties, particularly in districts where few shared public spaces are available.', '将废弃的城市土地改建为社区花园能加强社会联系，尤其在共享公共空间不足的地区。'],
    ['While initial enthusiasm may attract plenty of volunteers, sustaining their involvement requires clear responsibilities and decision-making that is accessible to new members.', '虽然起初的热情可能吸引许多志愿者，但要让他们持续参与，就需要明确职责，并确保新成员也能参与决策。'],
    ['Projects that depend on a handful of regulars risk excluding residents whose working hours or family commitments prevent them from attending scheduled meetings.', '如果项目只依赖少数固定参与者，那些因工作时间或家庭责任无法参加定期会议的居民就可能被排斥在外。'],
    ['Flexible arrangements and transparent rules can help ensure that the garden remains a genuinely shared resource as the neighborhood changes.', '灵活的安排和透明的规则有助于确保，即便社区发生变化，花园仍然是真正共享的资源。'],
  ],
}
function sample(level: Level): Passage {
  return { title: '社区花园', sentences: samples[level].map(([en, zh]) => ({ en, zh })) }
}
function tokens(text: string) {
  return text.toLowerCase().replace(/’/g, "'").match(/[a-z0-9]+(?:'[a-z]+)*/g) ?? []
}
export function similarity(answer: string, reference: string) {
  const input = tokens(answer)
  const expected = tokens(reference)
  const row = Array.from({ length: expected.length + 1 }, (_, index) => index)
  input.forEach((word, index) => {
    let previous = row[0]
    row[0] = index + 1
    expected.forEach((target, j) => {
      const above = row[j + 1]
      row[j + 1] = Math.min(above + 1, row[j] + 1, previous + Number(word !== target))
      previous = above
    })
  })
  return Math.round((1 - row[expected.length] / Math.max(input.length, expected.length, 1)) * 100)
}

export function ListeningPractice({ target, settings, save }: { target: number; settings: Settings; save: SaveWord }) {
  const [level, setLevel] = useState<Level>(target >= 7.5 ? 'C1' : target >= 6.5 ? 'B2' : target >= 5 ? 'B1' : 'A2')
  const [topic, setTopic] = useState<Topic>('education')
  const [mode, setMode] = useState<Mode>('dictation')
  const [passage, setPassage] = useState<Passage>(() => sample(level))
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [index, setIndex] = useState(0)
  const [done, setDone] = useState(false)
  const [slow, setSlow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const activeAudio = useRef<{ audio: HTMLAudioElement; url: string } | null>(null)
  const speechRequest = useRef<AbortController | null>(null)
  const sentence = passage.sentences[index]

  function stop() {
    speechRequest.current?.abort()
    speechRequest.current = null
    if (activeAudio.current) {
      activeAudio.current.audio.pause()
      URL.revokeObjectURL(activeAudio.current.url)
      activeAudio.current = null
    }
    window.speechSynthesis?.cancel()
  }
  useEffect(() => stop, [])

  function reset(value: Passage) {
    stop(); setPlaying(false); setPassage(value); setDone(false); setAnswers({}); setIndex(0); setError('')
  }

  async function loadNews() {
    if (!settings.base_url || !settings.text_model) { setError('请先在「模型设置」应用文本模型，或先练习同等级示例。'); return }
    setLoading(true); setError('')
    try {
      reset(await api<Passage>('/practice/passage', 'POST', { topic, level, previous_url: passage.url ?? '', config: settings }))
    } catch (e) { setError((e as Error).message) }
    finally { setLoading(false) }
  }

  async function play(text: string) {
    stop(); setPlaying(true); setError('')
    const controller = new AbortController()
    speechRequest.current = controller
    try {
      const cloud = Boolean(settings.speech_model && settings.base_url)
      if (!cloud) {
        const voice = window.speechSynthesis?.getVoices().find(item => item.lang.startsWith('en'))
        if (voice) {
          const utterance = new SpeechSynthesisUtterance(text)
          utterance.voice = voice; utterance.lang = voice.lang; utterance.rate = slow ? 0.78 : 0.95
          utterance.onend = () => setPlaying(false)
          utterance.onerror = () => { if (!controller.signal.aborted) { setPlaying(false); setError('英语语音暂时无法播放。') } }
          window.speechSynthesis.speak(utterance)
          return
        }
      }
      if (isPreviewMode()) throw new Error('当前网页预览未检测到英语语音。桌面版可使用本机语音。')
      const response = await fetch(cloud ? '/api/news/speech' : '/api/practice/speech', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify(cloud ? { text, config: { base_url: settings.base_url, key: settings.key },
          model: settings.speech_model, voice: settings.speech_voice || 'alloy' } : { text, slow }),
      })
      if (!response.ok) throw new Error((await response.json()).detail ?? '无法播放。')
      const blob = await response.blob()
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      if (cloud && slow) audio.playbackRate = 0.78
      activeAudio.current = { audio, url }
      audio.onended = () => { stop(); setPlaying(false) }
      await audio.play()
    } catch (e) { if (!controller.signal.aborted) { stop(); setPlaying(false); setError((e as Error).message) } }
  }

  function navigate(next: number) { stop(); setPlaying(false); setIndex(next) }

  return <section className="practice-page">
    <header className="page-title"><div><h1>听写与中译英</h1><p>逐句练习，完成后对照整段。难度已按你的目标分数预选。</p></div></header>
    <div className="practice-layout">
      <Panel title="选择练习">
        <label className="field">听力等级<select value={level} disabled={loading} onChange={e => {
          const choice = e.target.value as Level; setLevel(choice); reset(sample(choice))
        }}><option value="A2">A2 · 基础</option><option value="B1">B1 · 进阶</option><option value="B2">B2 · 中高级</option><option value="C1">C1 · 高级</option></select></label>
        <label className="field">新闻主题<select value={topic} disabled={loading} onChange={e => setTopic(e.target.value as Topic)}>
          <option value="education">教育</option><option value="technology">科技</option><option value="environment">环境</option><option value="society">社会</option>
        </select></label>
        <div className="practice-actions">
          <button className="button primary" disabled={loading || isPreviewMode()} onClick={() => void loadNews()}>{loading ? '正在查找并改编…' : '找一篇新闻练习'}</button>
          <button className="button secondary" disabled={loading} onClick={() => reset(sample(level))}>使用等级示例</button>
        </div>
        <p className="muted">{isPreviewMode() ? '网页预览提供分级示例。' : '实时新闻由文本模型改编。音频朗读的是练习稿。'}</p>
      </Panel>
      <Panel title={passage.title}>
        <div className="practice-tabs" aria-label="练习模式">
          <button aria-pressed={mode === 'dictation'} onClick={() => { if (mode !== 'dictation') { setMode('dictation'); reset(passage) } }}>英语听写</button>
          <button aria-pressed={mode === 'translation'} onClick={() => { if (mode !== 'translation') { setMode('translation'); reset(passage) } }}>中译英</button>
        </div>
        <p className="muted">{level} · {passage.url ? <a href={passage.url} target="_blank" rel="noreferrer">{passage.source} 原文</a> : '内置示例'}
          {passage.published && ' · ' + new Date(passage.published).toLocaleDateString()}</p>
        {error && <p role="alert" className="notice error">{error}</p>}
        {done ? <>
          <div className="practice-actions"><button className="button secondary" onClick={() => playing ? (stop(), setPlaying(false)) : void play(passage.sentences.map(line => line.en).join(' '))}><Volume2 size={17}/>{playing ? '停止朗读' : '听完整段'}</button>
            <button className="button secondary" onClick={() => reset(passage)}>重练这段</button></div>
          {passage.sentences.map((line, i) => <article className="practice-result" key={i}>
            <h3>第 {i + 1} 句 {mode === 'dictation' && <span className="tag">{similarity(answers[i] ?? '', line.en)}% 词准确度</span>}</h3>
            <p className="muted" lang="en">你的答案 · {answers[i] || '未填写'}</p>
            <p lang="en">{line.en.split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/).map((part, wordIndex) => /^[A-Za-z]/.test(part)
              ? <button className="practice-word" key={wordIndex} title={'收藏 ' + part} onClick={() => void save(part, line.en)}>{part}</button> : part)}</p>
            <p>{line.zh}</p>
          </article>)}
          {mode === 'translation' && <p className="muted">可对照参考表达检查意思、语法与搭配。意思一致的翻译可以有多种写法。</p>}
        </> : <>
          <div className="practice-sequence" aria-label="练习进度">{passage.sentences.map((_, i) => <button key={i}
            aria-label={'第 ' + (i + 1) + ' 句'} aria-current={i === index ? 'step' : undefined} className={answers[i]?.trim() ? 'answered' : ''}
            onClick={() => navigate(i)}>{answers[i]?.trim() && i !== index ? <Check size={14}/> : i + 1}</button>)}</div>
          {mode === 'dictation' ? <div className="practice-actions">
            <button className="button primary" onClick={() => playing ? (stop(), setPlaying(false)) : void play(sentence.en)}><Headphones size={17}/>{playing ? '停止播放' : '播放本句'}</button>
            <label className="practice-slow"><input type="checkbox" checked={slow} onChange={e => setSlow(e.target.checked)}/> 慢速</label>
          </div> : <p className="practice-cue">{sentence.zh}</p>}
          <label className="field">输入英文<textarea lang="en" value={answers[index] ?? ''} rows={4} maxLength={1400}
            placeholder={mode === 'dictation' ? '把你听到的英文打出来' : '用自己的英文表达这句话'} onChange={e => setAnswers({ ...answers, [index]: e.target.value })}/></label>
          <div className="practice-actions">
            {index > 0 && <button className="button secondary" onClick={() => navigate(index - 1)}>上一句</button>}
            {index + 1 < passage.sentences.length && <button className="button primary" onClick={() => navigate(index + 1)}>下一句</button>}
            <button className="button secondary" disabled={!passage.sentences.every((_, i) => answers[i]?.trim())}
              onClick={() => { stop(); setPlaying(false); setDone(true) }}>交卷并对照全文</button>
          </div>
        </>}
      </Panel>
    </div>
  </section>
}
