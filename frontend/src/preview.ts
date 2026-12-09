import type { Correction, Draft, Grade, GradeRecord, HistoryItem, Lesson, LessonRecord, Report, Task, Transcription } from './model'
import type { MemoryProfile } from './memory'

export const RELEASE_URL = 'https://github.com/wujiaqi2005love-byte/ielts-writing-lab/releases/latest'
export const REPO_URL = 'https://github.com/wujiaqi2005love-byte/ielts-writing-lab'
export const previewStorageKey = 'ielts.web-preview.v1'

export function isPreviewMode(): boolean {
  if (import.meta.env.VITE_PREVIEW === 'true') return true
  if (typeof window !== 'undefined') {
    try { return new URLSearchParams(window.location.search).get('preview') === '1' } catch { return false }
  }
  return false
}

export const DEMO_QUESTION = 'Some people argue that narrowing the income gap is the most effective way to make society happier. To what extent do you agree or disagree?'
export const DEMO_REFERENCE = [
  'A smaller income gap can improve social well-being, but its impact depends on how the gap is reduced. I partly agree with the claim because access to essential services matters as much as income distribution.',
  'Raising the income of the lowest-paid workers can ease financial stress. When families can afford rent and food without borrowing, they are better able to plan for the future. For instance, a targeted wage subsidy could help low-paid parents cover childcare costs and remain in work. This stability can improve life satisfaction even if the highest salaries remain unchanged.',
  'However, a narrow income gap tells us little about the quality of local services. A community may have a relatively even distribution of wages and still lack reliable clinics. Residents with untreated illnesses are unlikely to report high levels of well-being simply because their neighbours earn similar amounts. Investing in primary healthcare would address the cause of their distress more directly than a policy focused solely on pay.',
  'In short, raising the incomes of those in financial hardship is worth pursuing, but it should form part of a broader strategy. Public services and secure employment also determine whether people can live healthy, satisfying lives.',
].join('\n\n')

export const DEMO_ESSAY = [
  'Many people think a smaller income gap make everyone happier. I partly agree with this view.',
  'Firstly, poor families will have more money and their life will be easy. For example, they can pay for food and rent. This is good for society.',
  'However, public services are also important. If a town has no hospital, people may not get treatment even if their incomes are similar.',
  'In conclusion, governments should reduce big income differences and improve public services.',
].join('\n\n')

const TRANSPORT_QUESTION = 'Some people think governments should invest more in public transport than in building new roads. To what extent do you agree or disagree?'
const TRANSPORT_ESSAY = [
  'Public transport play a vital role in modern cities, so I largely agree that rail and bus networks deserve priority over road expansion.',
  'Reliable metro and bus routes reduce daily congestion because single-occupancy car take far more street space per commuter. When commuters switch to affordable transit, travel times become more predictable and urban air quality improves.',
  'Admittedly, rural regions still need well-maintained roads where train lines are impractical. Even so, in densely populated cities, expanding highways often encourages extra car journeys within a few years.',
  'In conclusion, while basic road maintenance remains necessary, prioritizing public transport offers broader social and environmental returns.',
].join('\n\n')

const DEMO_SENTENCES: [string, string, string, string][] = [
  ['缩小收入差距可以提高社会福祉，但效果取决于如何缩小差距。', '改写题意', 'but 连接两个并列分句，how 引导宾语从句。', 'Its success depends on how the policy is implemented.'],
  ['我部分同意，因为基本服务的可及性与收入分配同样重要。', '明确立场', 'as much as 表示程度相当。', 'Affordable housing matters as much as job creation.'],
  ['提高最低薪工人的收入可以缓解经济压力。', '提出论点', 'Raising 引导动名词短语作主语。', 'Improving public transport can ease congestion.'],
  ['家庭无需借钱即可负担房租和食物时，更有能力为未来做计划。', '解释机制', 'When 从句交代条件，be able to 后接动词原形。', 'When students receive feedback, they are better able to revise.'],
  ['例如，定向工资补贴可以帮助低薪父母承担托育费用并继续工作。', '举例', 'help somebody do，cover 与 remain 并列。', 'Scholarships help students cover fees and stay in education.'],
  ['即使最高薪资不变，这种稳定性也可以提高生活满意度。', '回扣题目', 'even if 引出让步条件。', 'The scheme helps even if funding remains limited.'],
  ['然而，较小的收入差距几乎无法说明本地服务的质量。', '引出反论点', 'tell us little about 表示提供的信息很少。', 'Test scores tell us little about creativity.'],
  ['社区的工资可能较为平均，但仍缺少可靠的诊所。', '构造反例', 'may have 和 lack 共享情态动词。', 'A city may grow quickly and still lack affordable homes.'],
  ['仅因邻居收入相近，未获得治疗的居民也不太可能报告较高幸福感。', '解释反例', 'be unlikely to do 表示可能性低。', 'Businesses are unlikely to expand without stable demand.'],
  ['投资初级医疗比只关注工资的政策更直接地解决这些人的困扰。', '提出替代方案', 'more directly than 比较解决问题的直接程度。', 'Bus lanes tackle delays more directly than fare cuts.'],
  ['简言之，提高经济困难者的收入值得做，但应成为更广泛策略的一部分。', '重申立场', 'be worth doing 后面接动名词。', 'The programme is worth extending.'],
  ['公共服务和稳定就业也决定了人们能否过上健康而充实的生活。', '综合判断', 'whether 引导宾语从句。', 'Housing costs determine whether workers can save.'],
]

export function demoLesson(): Lesson {
  const chains: [string, string, string[]][] = [
    ['引言', '限定立场', ['回应最有效的主张', '表态部分同意']],
    ['主体一', '发展支持论点', ['提高低收入', '缓解支出压力', '稳定生活', '提高幸福感']],
    ['主体二', '比较替代方案', ['收入相近', '医疗不足', '困难持续', '投资公共服务']],
    ['结论', '权衡后总结', ['提高低收入', '结合公共服务与就业']],
  ]
  const paras = DEMO_REFERENCE.split('\n\n')
  const rawSentences = DEMO_REFERENCE.split(/(?<=\.)\s+/)
  return {
    translation: '有人认为缩小收入差距是提高社会幸福感最有效的方式。你在多大程度上同意或不同意？',
    question_type: '观点类议论文 · 同意程度',
    keywords: [{ term: 'the most effective way', meaning: '需要比较措施的效果', example: 'A clear position should address the claim about effectiveness.' }],
    risks: ['只列举缩小差距的好处会遗漏关于最有效措施的比较。'],
    positions: [
      { title: '部分同意', advice: '先写提高低收入的机制，再比较公共服务。' },
      { title: '倾向不同意', advice: '可以承认收入的作用，同时论证其他措施更直接。' },
    ],
    paragraphs: chains.map(([title, purpose, chain], i) => ({
      title, purpose, chain, evidence: paras[i].split('. ')[0] + '.',
    })),
    sentences: rawSentences.map((original, i) => {
      const [translation, fn, grammar, transfer] = DEMO_SENTENCES[i]
      return { original, translation, function: fn, grammar, transfer }
    }),
    vocabulary: [
      { term: 'ease financial stress', meaning: '缓解经济压力', example: 'Stable wages can ease financial stress.' },
      { term: 'address the cause of', meaning: '着手解决……的起因', example: 'Prevention can address the cause of rising costs.' },
    ],
    exercises: [
      { kind: '中译英', prompt: '稳定的收入有助于缓解经济压力。', answer: 'A stable income can help ease financial stress.', explanation: 'can help 后可用动词原形。' },
      { kind: '语法改错', prompt: 'A smaller income gap make life easier.', answer: 'A smaller income gap makes life easier.', explanation: '单数主语 gap 搭配 makes。' },
      { kind: '句式改写', prompt: '用 even if 合并这两句。 Wages are similar. Residents still need good healthcare.', answer: 'Residents still need good healthcare even if their wages are similar.', explanation: 'even if 从句提出让步条件。' },
    ],
    strengths: ['两段分别说明收入政策的机制和公共服务的独立作用。'],
    improvements: ['在引言直接说明衡量何为最有效的标准。'],
    plan: ['用 5 分钟写出两段的因果链。', '独立练写，再核对每段是否回答了题目。'],
    revised_reference: DEMO_REFERENCE.replace(
      'I partly agree with the claim because access to essential services matters as much as income distribution.',
      'I partly agree: narrowing the gap can relieve financial hardship, yet the most effective policy is the one that directly removes the conditions making people unhappy.',
    ),
  }
}

export function demoGrade(): Grade {
  return {
    lower: 4.5, upper: 5.5,
    summary: '固定示例报告。立场清楚，但字数明显不足，第一主体段的因果机制没有展开。',
    criteria: {
      task: { score: 4.5, comment: '有清晰立场，但需要充分解释为何两类政策都重要。', evidence: ['I partly agree with this view.'] },
      coherence: { score: 5.5, comment: '分段清楚，第二段最后一句的指代较笼统。', evidence: ['This is good for society.'] },
      lexical: { score: 5.0, comment: '能表达基本意思，形容词可以更具体。', evidence: ['their life will be easy'] },
      grammar: { score: 5.0, comment: '尝试了条件句，但需要检查主谓一致。', evidence: ['a smaller income gap make everyone happier'] },
    },
    strengths: ['全文立场一致。', '诊所的反例与题目相关。'],
    improvements: ['补足篇幅并解释可支配收入如何影响生活安全感。', '检查单数主语后的一般现在时。'],
    corrections: [
      { original: 'Many people think a smaller income gap make everyone happier.', corrected: 'Many people think a smaller income gap makes society happier.', category: '主谓一致', severity: 'error', explanation: 'gap 是第三人称单数，谓语用 makes。', transfer: 'A stable income helps families plan ahead.' },
      { original: 'Firstly, poor families will have more money and their life will be easy.', corrected: 'First, raising the earnings of low-income families can ease financial pressure.', category: '用词与搭配', severity: 'error', explanation: '用可解释的经济压力代替笼统口语化的 life will be easy。', transfer: 'Reliable housing can ease pressure on families.' },
      { original: 'This is good for society.', corrected: 'Greater financial security can improve life satisfaction.', category: '因果衔接', severity: 'upgrade', explanation: '明确带来幸福感的具体机制。', transfer: 'Access to care can improve long-term well-being.' },
    ],
    revised_essay: DEMO_REFERENCE,
  }
}

function transportGrade(): Grade {
  return {
    lower: 6.0, upper: 6.5,
    summary: '预览示例批改。论点推进清晰，兼顾了城市与偏远地区的差异；主要失分点在两处主谓一致与单数可数名词限定词缺失。',
    criteria: {
      task: { score: 6.5, comment: '明确回应了优先投资公共交通的立场，并用城郊差异做了合理限定。', evidence: ['I largely agree that rail and bus networks deserve priority over road expansion.'] },
      coherence: { score: 6.5, comment: '让步段与核心论点衔接自然，因果推进连贯。', evidence: ['Admittedly, rural regions still need well-maintained roads where train lines are impractical.'] },
      lexical: { score: 6.5, comment: '使用了 single-occupancy、predictable、densely populated 等贴切表达。', evidence: ['travel times become more predictable and urban air quality improves.'] },
      grammar: { score: 5.5, comment: '复合句结构成熟，但存在主谓一致与单复数疏漏。', evidence: ['Public transport play a vital role in modern cities', 'single-occupancy car take far more street space'] },
    },
    strengths: ['第二段从道路空间效率切入，解释机制具体。', '第三段先让步再拉回高密度城市语境，论证平衡。'],
    improvements: ['写完后专门通读一遍不可数名词（如 transport）和单复数主语的谓语形式。', '可补充具体通勤场景让第二段更有画面感。'],
    corrections: [
      { original: 'Public transport play a vital role in modern cities, so I largely agree that rail and bus networks deserve priority over road expansion.', corrected: 'Public transport plays a vital role in modern cities, so I largely agree that rail and bus networks deserve priority over road expansion.', category: '主谓一致', severity: 'error', explanation: 'transport 作不可数名词作主语时，一般现在时谓语动词用 plays。', transfer: 'Reliable public infrastructure plays a key role in regional growth.' },
      { original: 'Reliable metro and bus routes reduce daily congestion because single-occupancy car take far more street space per commuter.', corrected: 'Reliable metro and bus routes reduce daily congestion because single-occupancy cars take far more street space per commuter.', category: '冠词与限定词', severity: 'error', explanation: '可数名词 car 泛指一类事物且搭配复数谓语 take 时，应使用复数 cars。', transfer: 'Electric buses produce fewer local emissions than private cars.' },
      { original: 'Even so, in densely populated cities, expanding highways often encourages extra car journeys within a few years.', corrected: 'Even so, in densely populated cities, widening highways tends to induce additional car journeys within a few years.', category: '词汇升级', severity: 'upgrade', explanation: '用 widen highways 和 tend to induce 更准确表达交通经济学中的诱发需求。', transfer: 'Subsidizing rail passes tends to encourage off-peak travel.' },
    ],
    revised_essay: TRANSPORT_ESSAY
      .replace('Public transport play', 'Public transport plays')
      .replace('single-occupancy car take', 'single-occupancy cars take'),
  }
}

export function sampleTranscription(): Transcription {
  return {
    question: DEMO_QUESTION,
    reference: DEMO_REFERENCE,
    chart: '',
    notes: [
      '在线预览模拟识别：已按页序合并题目与 4 段参考范文。',
      '正式桌面版接入视觉模型后，可上传最多 6 张教材或试卷截图自动提取文字。',
    ],
  }
}

type Category = 'education' | 'technology' | 'environment' | 'health' | 'society' | 'economy' | 'cities' | 'culture' | 'government' | 'other'
interface Plan { category: Category; topic: string; question_type: string; queries: string[] }
interface Article { id: string; title: string; source: string; url: string; published: string; snippet: string }
interface MaterialCard {
  task: Task; question: string; plan: Plan; article: Article | null; basis: 'article' | 'feed' | 'excerpt' | 'demo'; source_note?: string
  notes: {
    title: string; context: string; lines: { en: string; zh: string }[]
    expressions: { line: number; highlight: string; explanation: string; adaptation: string; source_quote?: string }[]
    viewpoints: { role: 'support' | 'counter' | 'condition' | 'description' | 'letter'; point: string; reasoning: string; use: string; caveat: string }[]
  }
}
interface Filing { category: Category; tags: string[]; personal_note: string }
interface SavedMaterial { id: number; created_at: string; card: MaterialCard; filing: Filing }

interface PreviewState {
  nextId: number
  nextMaterialId: number
  draft: Draft | null
  history: Report[]
  materials: SavedMaterial[]
}

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600_000).toISOString()
}

export function demoMaterialCard(): MaterialCard {
  return {
    task: 'task2',
    question: DEMO_QUESTION,
    article: null,
    basis: 'demo',
    plan: { category: 'economy', topic: '收入差距与社会福祉', question_type: '同意或不同意', queries: ['income inequality'] },
    notes: {
      title: '提高收入怎样影响家庭的生活质量？',
      context: '这是用于练习论证与表达的自编示例。它提供了可以迁移的机制和反方视角。',
      lines: [
        { en: 'Higher wages can ease financial pressure, particularly for households that struggle to cover basic expenses.', zh: '较高的工资能缓解财务压力，对难以负担基本开支的家庭尤为如此。' },
        { en: 'The effect, however, depends on whether gains in pay are offset by rising housing costs.', zh: '然而，效果取决于工资增长是否被住房成本上升抵消。' },
        { en: 'Affordable public services can complement higher wages by reducing the amount families have to spend on essentials.', zh: '可负担的公共服务能减少家庭的基本开支，与提高工资形成互补。' },
      ],
      expressions: [
        { line: 1, highlight: 'particularly for households that struggle to', explanation: '用 particularly for 加定语从句把宽泛的观点限定在受影响较大的群体。', adaptation: 'Better public transport can widen access to jobs, particularly for residents who live far from city centres.' },
        { line: 2, highlight: 'are offset by', explanation: '用被动结构 are offset by 描述两种效果互相抵消。', adaptation: 'Savings on tuition fees may be offset by rising accommodation costs.' },
      ],
      viewpoints: [
        { role: 'support', point: '提高低收入家庭的收入可以缓解生活压力。', reasoning: '较高的可支配收入可用于支付房租、食物等必要开支。', use: '用作支持缩小收入差距的主体段论点，加入一个具体开支作为例子。', caveat: '以条件性机制表述，勿写成任何涨薪都必然提高幸福感。' },
        { role: 'counter', point: '住房等必要开支的涨幅会限制加薪效果。', reasoning: '如果基本开支同步上涨，实际购买力可能改善有限。', use: '用作让步段，解释为什么提高收入未必是唯一或最佳方案。', caveat: '这是一种可能的机制，示例没有提供统计或因果证据。' },
        { role: 'condition', point: '公共服务和工资改善可以配合。', reasoning: '低价公共服务直接减少开支，提高收入使家庭有更多选择。', use: '比较两类政策的作用，可用于结论提出组合方案。', caveat: '明确点名服务或成本，避免提出过于笼统的政策。' },
      ],
    },
  }
}

const TRANSIT_ARTICLE: Article = {
  id: 'a1b2c3d4e5f60718293a4b5c',
  title: 'European cities expand reliable bus corridors to cut commuting delays and emissions',
  source: 'The Guardian',
  url: 'https://www.theguardian.com/cities',
  published: isoHoursAgo(18),
  snippet: 'Dedicated bus lanes and integrated fares have shortened peak commuting times while giving outer-suburb residents steadier access to jobs.',
}

function transitMaterialCard(): MaterialCard {
  return {
    task: 'task2',
    question: TRANSPORT_QUESTION,
    article: TRANSIT_ARTICLE,
    basis: 'article',
    source_note: '预览示例素材卡：展示软件读取公开报道后提炼的双语例句、短语迁移与正反方观点。',
    plan: { category: 'cities', topic: '城市公共交通投资', question_type: '同意程度', queries: ['public transport', 'bus corridors'] },
    notes: {
      title: '专用公交走廊如何兼顾通勤效率与减排？',
      context: '围绕城市公交路权与票制整合的近期报道提炼，适合用于交通投资、城市规划及环境保护类 Task 2 议论文。',
      lines: [
        { en: 'Dedicated transit lanes move far more commuters per hour than congested urban highways.', zh: '专用公交车道每小时运送的通勤者远多于拥堵的城市高速公路。' },
        { en: 'Integrated ticketing also lowers the financial barrier for outer-suburb workers who rely on multi-leg journeys.', zh: '一体化票制也降低了依赖多段换乘的远郊工作者的经济门槛。' },
        { en: 'Nevertheless, outlying rural communities still depend on well-maintained road links where fixed rail is uneconomical.', zh: '尽管如此，在铺设固定轨道不经济的偏远乡村社区，居民仍依赖维护良好的公路连接。' },
      ],
      expressions: [
        { line: 2, highlight: 'lowers the financial barrier for', source_quote: 'integrated fares', explanation: '用 lower the financial barrier for 具体表达降低某群体的费用门槛，比 make it cheaper 更地道。', adaptation: 'Subsidized childcare lowers the financial barrier for parents returning to full-time work.' },
        { line: 3, highlight: 'where fixed rail is uneconomical', explanation: '用 where 引导地点/情境状语从句，精准限定反方观点成立的边界条件。', adaptation: 'Online courses offer a practical alternative where specialist teachers are scarce.' },
      ],
      viewpoints: [
        { role: 'support', point: '大容量公交走廊能更高效利用有限的城市道路空间。', reasoning: '相比单人驾驶私家车，公交与轨道在高峰时段能稳定疏解通勤流量并减少尾气。', use: '用于支持优先投资公共交通的主体段核心机制。', caveat: '限定在人口密集城区，避免一刀切否定所有公路建设。' },
        { role: 'condition', point: '城郊与农村地区仍需要基础公路维护作为补充。', reasoning: '低密度地区客流分散，高频轨道交通建设成本过高。', use: '作为让步段体现论证严密性，说明优先公交不等于忽视道路养护。', caveat: '紧扣预算分配优先级，不要偏离题目主线。' },
      ],
    },
  }
}

function initialState(): PreviewState {
  const lessonRec: LessonRecord = {
    id: 1, kind: 'lesson', demo: 0, question: DEMO_QUESTION, created_at: isoHoursAgo(30),
    source: { task: 'task2', question: DEMO_QUESTION, chart: '', target: 6.5, reference: DEMO_REFERENCE },
    report: demoLesson(),
  }
  const gradeRec1: GradeRecord = {
    id: 2, kind: 'grade', demo: 0, question: DEMO_QUESTION, created_at: isoHoursAgo(24),
    source: { task: 'task2', question: DEMO_QUESTION, chart: '', target: 6.5, essay: DEMO_ESSAY },
    report: demoGrade(),
  }
  const gradeRec2: GradeRecord = {
    id: 3, kind: 'grade', demo: 0, question: TRANSPORT_QUESTION, created_at: isoHoursAgo(5),
    source: { task: 'task2', question: TRANSPORT_QUESTION, chart: '', target: 7.0, essay: TRANSPORT_ESSAY },
    report: transportGrade(),
  }
  return {
    nextId: 4,
    nextMaterialId: 3,
    draft: null,
    history: [gradeRec2, gradeRec1, lessonRec],
    materials: [
      { id: 2, created_at: isoHoursAgo(6), card: transitMaterialCard(), filing: { category: 'cities', tags: ['公共交通', '城市规划', '让步论证'], personal_note: '可用于交通投资与环保题：先讲道路空间效率，再用农村低密度场景做让步边界。' } },
      { id: 1, created_at: isoHoursAgo(26), card: demoMaterialCard(), filing: { category: 'economy', tags: ['收入差距', '公共服务'], personal_note: 'are offset by 句型很适合写「单一政策被生活成本抵消」。' } },
    ],
  }
}

let memoryFallback: PreviewState | null = null

function loadState(): PreviewState {
  try {
    const raw = localStorage.getItem(previewStorageKey)
    if (raw) {
      const parsed = JSON.parse(raw) as PreviewState
      if (Array.isArray(parsed.history) && Array.isArray(parsed.materials)) return parsed
    }
  } catch { /* Fallback to in-memory state when storage is unavailable. */ }
  if (!memoryFallback) memoryFallback = initialState()
  return memoryFallback
}

function saveState(state: PreviewState) {
  memoryFallback = state
  try { localStorage.setItem(previewStorageKey, JSON.stringify(state)) } catch { /* Ignore quota/privacy errors. */ }
}

export function resetPreviewData() {
  const fresh = initialState()
  saveState(fresh)
  try { localStorage.removeItem('ielts.pending-draft.v1') } catch { /* Optional storage. */ }
}

function splitSentences(text: string): string[] {
  const matches = text.match(/[^.!?\n]+[.!?]+["’”)]?|[^.!?\n]+$/g) ?? []
  return matches.map(s => s.trim()).filter(s => s.length > 3 && text.includes(s))
}

function countWords(text: string): number {
  return text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length ?? 0
}

function buildCustomLesson(source: { task: Task; question: string; chart: string; target: number; reference: string }): Lesson {
  if (source.reference.trim() === DEMO_REFERENCE.trim()) return demoLesson()
  const paragraphs = source.reference.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
  const sentences = splitSentences(source.reference).slice(0, 16)
  const usable = sentences.length ? sentences : [source.reference.trim()]
  const labels = ['引言与立场', '主体展开一', '主体展开二', '总结收束']
  return {
    translation: `【网页预览示例解析】题目核心聚焦：${source.question.slice(0, 120)}${source.question.length > 120 ? '…' : ''}`,
    question_type: source.task === 'academic1' ? 'Academic Task 1 · 图表概述与比较' : source.task === 'general1' ? 'General Training Task 1 · 场景书信' : 'Task 2 · 议论文审题与论证',
    keywords: [
      { term: 'core claim & scope', meaning: '识别题目中的核心判断与限定词，避免泛泛而谈', example: 'Address both parts of the prompt with specific mechanisms.' },
    ],
    risks: ['网页预览版使用规则拆解展示报告版式；下载本地版并配置模型后，可针对任意题目生成深度审题与地道改写。'],
    positions: [
      { title: '主线鲜明 + 条件限定', advice: '先在首段明确核心判断，再在主体段用因果链与具体例证支撑。' },
      { title: '让步对比路径', advice: '承认另一方在特定条件下的合理性，再比较哪一种方案作用更直接。' },
    ],
    paragraphs: (paragraphs.length ? paragraphs : [source.reference.trim()]).map((para, i) => {
      const first = splitSentences(para)[0] ?? para
      return {
        title: labels[Math.min(i, labels.length - 1)] + (i >= 3 && paragraphs.length > 4 ? ` (${i + 1})` : ''),
        purpose: i === 0 ? '引入话题并交代文章主线' : i === paragraphs.length - 1 && paragraphs.length > 1 ? '收束全文并回扣立场' : '展开核心论点、因果机制与例证',
        chain: i === 0 ? ['引入背景', '回应题意'] : ['提出分论点', '解释机制', '回扣段落主旨'],
        evidence: source.reference.includes(first) ? first : '',
      }
    }),
    sentences: usable.map((original, i) => ({
      original,
      translation: `第 ${i + 1} 句预览导读：展示逐句精讲在报告中的排版与对照定位效果（本地版接入模型后将生成精确中文译文）。`,
      function: i === 0 ? '引入话题' : i === usable.length - 1 ? '总结回扣' : '推进论证',
      grammar: '主干与从句衔接结构分析（预览演示）',
      transfer: 'Clear reasoning helps readers follow complex arguments.',
    })),
    vocabulary: [
      { term: 'contribute to', meaning: '促成；有助于', example: 'Reliable infrastructure can contribute to regional economic stability.' },
      { term: 'in the long run', meaning: '从长远来看', example: 'Preventive healthcare reduces public spending in the long run.' },
    ],
    exercises: [
      { kind: '中译英', prompt: '完善的公共服务能从长远来看减轻家庭负担。', answer: 'Well-funded public services can reduce the burden on families in the long run.', explanation: 'reduce the burden on 表示减轻……的负担。' },
      { kind: '句式改写', prompt: '用 while 把两个对比分句合并为让步主从句。', answer: 'While short-term costs may rise, long-term productivity often improves.', explanation: 'While 置于句首引出让步条件。' },
    ],
    strengths: ['段落层次已按输入原文自动对齐，可在左侧切换精讲章节体验交互。'],
    improvements: ['下载桌面版并填入自有 API Key 后，可获取针对本文每一句的语法拆解与升级范文。'],
    plan: ['浏览「段落与逐句」和「词汇与练习」章节了解精讲结构。', '点击右下角「去独立写作」将当前题目带入写作工作台。'],
    revised_reference: source.reference,
  }
}

function buildCustomGrade(source: { task: Task; question: string; chart: string; target: number; essay: string }): Grade {
  if (source.essay.trim() === DEMO_ESSAY.trim()) return demoGrade()
  if (source.essay.trim() === TRANSPORT_ESSAY.trim()) return transportGrade()
  const words = countWords(source.essay)
  const minimum = source.task === 'task2' ? 250 : 150
  const sentences = splitSentences(source.essay)
  const first = sentences[0] ?? source.essay.trim().slice(0, 120)
  const second = sentences[1] ?? first
  const last = sentences[sentences.length - 1] ?? first
  const enoughLength = words >= minimum
  const base = enoughLength ? 6.0 : 5.0
  const corrections: Correction[] = []

  const gapMatch = sentences.find(s => /\b(gap|transport|government|society|technology|education)\s+(make|play|have|are|give)\b/i.test(s))
  if (gapMatch) {
    corrections.push({
      original: gapMatch,
      corrected: gapMatch.replace(/\b(gap|transport|government|society|technology|education)\s+(make|play|have|are|give)\b/i, (_, noun: string, verb: string) => {
        const map: Record<string, string> = { make: 'makes', play: 'plays', have: 'has', are: 'is', give: 'gives' }
        return `${noun} ${map[verb.toLowerCase()] ?? verb + 's'}`
      }),
      category: '主谓一致',
      severity: 'error',
      explanation: '单数或不可数名词作主语时，一般现在时谓语动词需用第三人称单数。',
      transfer: 'Consistent policy support plays an important role in social stability.',
    })
  }
  const vagueMatch = sentences.find(s => /\b(good for|bad for|very easy|a lot of|big)\b/i.test(s))
  if (vagueMatch) {
    corrections.push({
      original: vagueMatch,
      corrected: vagueMatch,
      category: '用词与搭配',
      severity: 'suggestion',
      explanation: '可将口语化宽泛词汇（如 good / big / a lot of）替换为更具体的学术书面表达，明确影响机制。',
      transfer: 'Targeted investment can yield substantial long-term benefits for local communities.',
    })
  }
  if (!corrections.length && first && source.essay.includes(first)) {
    corrections.push({
      original: first,
      corrected: first,
      category: '论证衔接与表达升级',
      severity: 'upgrade',
      explanation: '在线预览演示批改定位：正式本地版连接模型后，会针对你的原句逐条给出语法纠错、搭配建议与高分改写。',
      transfer: 'A balanced strategy addresses immediate pressures while building long-term resilience.',
    })
  }

  return {
    lower: base,
    upper: Math.min(9, base + 0.5),
    summary: `网页在线预览演示报告（当前篇幅 ${words} 词，建议不少于 ${minimum} 词）。已展示四维评分卡、原文证据引用与逐句批改交互；下载本地版并连接模型可获得真实 AI 深度批改。`,
    criteria: {
      task: { score: base, comment: enoughLength ? '篇幅达到任务要求，回应了题目核心议题。' : `当前字数为 ${words} 词，低于 ${minimum} 词要求，需进一步展开因果链与具体例证。`, evidence: source.essay.includes(first) ? [first] : [] },
      coherence: { score: base + 0.5, comment: '段落推进清晰，可进一步检查段尾是否回扣核心论点。', evidence: source.essay.includes(last) ? [last] : [] },
      lexical: { score: base, comment: '能够传达主要观点，建议增加贴合话题的动词搭配与限定表达。', evidence: source.essay.includes(second) ? [second] : [] },
      grammar: { score: gapMatch ? base - 0.5 : base + 0.5, comment: gapMatch ? '检测到主谓一致待修正处，建议完稿后复查主语单复数。' : '句式结构较完整，可适当结合让步从句或条件句提升层次。', evidence: gapMatch ? [gapMatch] : source.essay.includes(first) ? [first] : [] },
    },
    strengths: ['已完成在线工作台草稿撰写与提交流程。', enoughLength ? '字数达标，具备完整的段落展开空间。' : '核心立场表达直接，便于后续扩写因果细节。'],
    improvements: [!enoughLength ? `补充主体段的原因解释与具体例证，将字数扩展至 ${minimum} 词以上。` : '核对每段主题句与例证之间的因果衔接。', '下载 Windows 桌面版并配置自有模型以获取完整逐句精改与升级范文。'],
    corrections,
    revised_essay: source.essay,
  }
}

const MEMORY_TOPICS: [string, string, string, RegExp][] = [
  ['agreement', '主谓一致', '圈出真正的主语和谓语，检查单复数。遇到 of 短语时，先找中心名词。', /主谓|主语.{0,6}谓语|subject.?verb|agreement/i],
  ['tense', '时态与体', '给段落标出时间参照点，再逐句检查一般现在、过去及完成时的使用。', /时态|完成时|过去时|现在时|tense/i],
  ['articles', '冠词与限定词', '找出单数可数名词，检查是否需要 a、an、the 或其他限定词。', /冠词|限定词|article|determiner/i],
  ['number', '名词单复数与可数性', '核对名词的可数性，再选择 much、many、amount 或 number。', /可数|单复数|复数名词|countab|plural|quantifier/i],
  ['prepositions', '介词', '把介词与前面的动词、名词或形容词作为整体记忆，再换一个语境造句。', /介词|preposition/i],
  ['verb_forms', '动词形式', '检查情态动词、to 不定式、动名词及分词前的提示词。', /动词形式|非谓语|不定式|动名词|分词|语态|verb.form|gerund|passive|infinitive/i],
  ['sentence_structure', '句子结构与标点', '检查每个完整分句是否有主谓，再核对并列、从属和句间标点。', /句子结构|病句|标点|并列|从句|逗号|punctuation|fragment|run.?on|sentence.structure|clause/i],
  ['word_choice', '用词与搭配', '把改正后的搭配抄成词组，再用新题目写一个句子。', /用词|搭配|词汇|词义|collocation|word.choice|vocabulary/i],
  ['word_form', '词形与拼写', '先确定空位需要的词性，再检查词缀与拼写。', /拼写|词形|词性|spelling|word.form|part.of.speech/i],
]

function buildMemoryProfile(history: Report[]): MemoryProfile {
  const seen = new Set<string>()
  const groups = new Map<string, {
    id: string; title: string; practice: string
    examples: { report_id: number; created_at: string; correction: Correction }[]
    occurrences: number; latest_at: string; essays: Set<number>
  }>()

  for (const row of history) {
    if (row.kind !== 'grade' || row.demo !== 0) continue
    const essay = row.source.essay
    const fingerprint = essay.trim().replace(/\s+/g, ' ')
    if (!fingerprint || seen.has(fingerprint)) continue
    seen.add(fingerprint)
    const uniqueInEssay = new Set<string>()
    for (const c of row.report.corrections) {
      if (c.severity !== 'error' || !c.original || !essay.includes(c.original)) continue
      const matched = MEMORY_TOPICS.find(([code, , , pattern]) => (c as { memory_category?: string }).memory_category === code || pattern.test(c.category))
      const key = matched ? matched[0] : 'other:' + c.category.trim().toLowerCase().replace(/\s+/g, ' ')
      const dedup = key + '\0' + c.original.trim().replace(/\s+/g, ' ')
      if (uniqueInEssay.has(dedup)) continue
      uniqueInEssay.add(dedup)
      const title = matched ? matched[1] : c.category
      const practice = matched ? matched[2] : '用原句和修改对照复盘，再写一句同类例句。'
      const group = groups.get(key) ?? { id: key, title, practice, examples: [], occurrences: 0, latest_at: row.created_at, essays: new Set<number>() }
      group.occurrences += 1
      group.essays.add(row.id)
      if (group.examples.length < 4 && group.examples.every(ex => ex.report_id !== row.id)) {
        group.examples.push({ report_id: row.id, created_at: row.created_at, correction: c })
      }
      groups.set(key, group)
    }
  }

  const topics = Array.from(groups.values()).map(({ essays, ...rest }) => ({ ...rest, essay_count: essays.size }))
  topics.sort((a, b) => (b.essay_count - a.essay_count) || (b.occurrences - a.occurrences) || b.latest_at.localeCompare(a.latest_at))
  return {
    essays: seen.size,
    recurring: topics.filter(t => t.essay_count >= 2).length,
    occurrences: topics.reduce((sum, t) => sum + t.occurrences, 0),
    topics,
  }
}

const PREVIEW_ARTICLES: (Article & { category: Category; topics: string[] })[] = [
  { ...TRANSIT_ARTICLE, category: 'cities', topics: ['transport', 'traffic', 'road', 'city', 'bus', 'rail', 'commut', 'housing'] },
  {
    id: 'b2c3d4e5f60718293a4b5c6d',
    title: 'Targeted wage floors and childcare subsidies lift household stability, OECD review finds',
    source: 'BBC News',
    url: 'https://www.bbc.com/news/business',
    published: isoHoursAgo(12),
    snippet: 'Researchers note that higher low-end pay reduces household debt most effectively when paired with accessible healthcare and childcare.',
    category: 'economy',
    topics: ['income', 'wage', 'gap', 'inequality', 'money', 'poverty', 'happ', 'employ', 'work', 'econom'],
  },
  {
    id: 'c3d4e5f60718293a4b5c6d7e',
    title: 'Universities blend AI tutoring tools with seminar assessment to protect critical thinking',
    source: 'Reuters',
    url: 'https://www.reuters.com/technology/',
    published: isoHoursAgo(9),
    snippet: 'Educators report that digital tools speed up routine feedback, while guided classroom debate remains essential for independent reasoning.',
    category: 'education',
    topics: ['educat', 'school', 'universit', 'student', 'teacher', 'ai', 'artificial', 'technolog', 'digital', 'online'],
  },
  {
    id: 'd4e5f60718293a4b5c6d7e8f',
    title: 'Grid-scale battery storage helps coastal regions cut reliance on fossil-fuel peaking plants',
    source: 'Associated Press',
    url: 'https://apnews.com/climate-and-environment',
    published: isoHoursAgo(15),
    snippet: 'Falling storage costs are making solar and wind power more dependable during evening peak demand across major metropolitan grids.',
    category: 'environment',
    topics: ['climat', 'environment', 'energy', 'carbon', 'emission', 'plastic', 'green', 'pollut', 'sustainab'],
  },
  {
    id: 'e5f60718293a4b5c6d7e8f90',
    title: 'Community clinics expand preventive screenings to ease pressure on emergency hospitals',
    source: 'BBC News',
    url: 'https://www.bbc.com/news/health',
    published: isoHoursAgo(21),
    snippet: 'Early primary-care consultations helped detect chronic conditions sooner and reduced avoidable hospital admissions.',
    category: 'health',
    topics: ['health', 'hospital', 'doctor', 'care', 'exercis', 'diet', 'mental', 'public service', 'government'],
  },
]

function discoverPreviewMaterials(payload: { task: Task; question: string; keywords?: string }) {
  const haystack = `${payload.question} ${payload.keywords ?? ''}`.toLowerCase()
  const matched = PREVIEW_ARTICLES.filter(item => item.topics.some(t => haystack.includes(t)))
  const chosen = (matched.length ? matched : PREVIEW_ARTICLES).slice(0, 4)
  const primary = chosen[0]
  const manual = (payload.keywords ?? '').trim()
  const queries = manual ? [manual] : primary.category === 'economy' ? ['income inequality', 'public services'] : primary.category === 'cities' ? ['public transport', 'urban mobility'] : [primary.category, 'public policy']
  const plan: Plan = {
    category: primary.category,
    topic: manual || ({ economy: '收入分配与民生保障', cities: '城市交通与基础设施', education: '教育与数字化技术', environment: '清洁能源与环境治理', health: '公共医疗与预防体系' } as Record<string, string>)[primary.category] || '社会公共议题',
    question_type: payload.task === 'academic1' ? '图表描述' : payload.task === 'general1' ? '场景书信' : '议论文素材',
    queries,
  }
  const articles: Article[] = chosen.map(({ id, title, source, url, published, snippet }) => ({ id, title, source, url, published, snippet }))
  return { plan, articles }
}

function analyzePreviewMaterial(payload: { task: Task; question: string; plan: Plan; article: Article }): MaterialCard {
  if (payload.article.id === TRANSIT_ARTICLE.id && payload.task === 'task2') {
    return { ...transitMaterialCard(), question: payload.question, plan: payload.plan }
  }
  const role = payload.task === 'academic1' ? 'description' : payload.task === 'general1' ? 'letter' : 'support'
  const secondRole = payload.task === 'task2' ? 'condition' : role
  const snippet = payload.article.snippet || 'Public investment works best when short-term relief is paired with long-term institutional capacity.'
  return {
    task: payload.task,
    question: payload.question,
    plan: payload.plan,
    article: payload.article,
    basis: 'article',
    source_note: '网页在线预览示例：展示读取新闻报道后自动生成的双语精读、短语拆解与写作迁移观点。',
    notes: {
      title: `从《${payload.article.source}》报道提炼可迁移论据`,
      context: `围绕「${payload.plan.topic}」整理的写作卡片，结合报道背景提供因果机制与适用边界。`,
      lines: [
        { en: payload.article.title.endsWith('.') ? payload.article.title : payload.article.title + '.', zh: `核心报道标题：围绕「${payload.plan.topic}」的最新政策与现实观察。` },
        { en: snippet, zh: '报道摘要指出：单点投入只有在配套公共机制完善时，才能持续转化为实际社会效益。' },
        { en: 'A balanced policy therefore combines targeted financial support with reliable local infrastructure.', zh: '因此，均衡的政策会将定向资金支持与可靠的基础设施结合起来。' },
      ],
      expressions: [
        { line: 3, highlight: 'combines targeted financial support with', explanation: '用 combine A with B 清晰表达组合型对策或双轨论点，适合主体段小结或结论段。', adaptation: 'Effective urban reform combines affordable transit fares with reliable service frequency.' },
      ],
      viewpoints: [
        {
          role,
          point: payload.task === 'academic1' ? '对比整体趋势与关键分组差异。' : payload.task === 'general1' ? '开门见山交代背景并提出具体可执行的建议。' : '通过具体受影响群体的日常成本变化来展开核心论点。',
          reasoning: '把抽象口号转化为可感知的时间、费用或可及性变化，论证更有说服力。',
          use: '可作为主体段的核心因果链，搭配一个现实生活场景展开。',
          caveat: '使用稳健的条件化表达（can / tend to），避免绝对化断言。',
        },
        {
          role: secondRole,
          point: '任何单一措施的效果都受配套公共服务或执行条件制约。',
          reasoning: '指出政策发挥作用的前提条件，能体现雅思 7+ 评分标准看重的论证深度。',
          use: '可用于第二主体段或让步转折段，平衡全文视角。',
          caveat: '让步后需明确拉回自己的主线判断，保持立场一致。',
        },
      ],
    },
  }
}

const COUNTRY_NEWS: Record<string, { title: string; source: string; url: string; snippet: string }[]> = {
  GB: [
    { title: 'UK universities expand academic writing and digital literacy workshops for first-year students', source: 'BBC News', url: 'https://www.bbc.com/news/education', snippet: 'Structured feedback sessions are helping undergraduates adapt to evidence-based essay writing alongside new AI guidelines.' },
    { title: 'London and regional cities trial integrated commuter rail passes to boost off-peak travel', source: 'The Guardian', url: 'https://www.theguardian.com/uk/transport', snippet: 'Transport authorities aim to ease rush-hour crowding while supporting flexible hybrid working patterns.' },
    { title: 'Community health hubs cut waiting times for routine check-ups across England', source: 'BBC News', url: 'https://www.bbc.com/news/health', snippet: 'Local diagnostic centres allow patients to complete tests closer to home without visiting major hospitals.' },
  ],
  US: [
    { title: 'US cities convert underused downtown offices into mixed-income apartments and study spaces', source: 'Associated Press', url: 'https://apnews.com/hub/business', snippet: 'Municipal incentives are speeding up adaptive reuse projects near transit stations to ease housing shortages.' },
    { title: 'Public libraries report record demand for free language classes and career mentoring', source: 'Reuters', url: 'https://www.reuters.com/world/us/', snippet: 'Libraries increasingly serve as civic learning centres offering digital access and quiet study rooms.' },
  ],
  CN: [
    { title: 'High-speed rail and metro extensions shorten intercity commuting across major Chinese clusters', source: 'Reuters', url: 'https://www.reuters.com/world/china/', snippet: 'Integrated station hubs connect regional rail directly with urban bus and metro lines.' },
    { title: 'Urban wetland parks double as flood-resilience buffers and public recreation spaces', source: 'BBC News', url: 'https://www.bbc.com/news/science_and_environment', snippet: 'Sponge-city landscapes absorb heavy rainfall while expanding green corridors for residents.' },
  ],
  AU: [
    { title: 'Australian rooftop solar and neighbourhood batteries reshape afternoon electricity supply', source: 'ABC Australia', url: 'https://www.abc.net.au/news/science', snippet: 'Shared community storage allows suburbs to store midday solar power for evening household demand.' },
    { title: 'Regional campuses partner with local hospitals to train rural healthcare graduates', source: 'ABC Australia', url: 'https://www.abc.net.au/news/health', snippet: 'Hands-on placements encourage medical graduates to build long-term careers outside major capitals.' },
  ],
}

function previewStories(code: string, name: string) {
  const presets = COUNTRY_NEWS[code] ?? [
    { title: `${name}: cities balance public transport investment, clean energy and affordable housing`, source: 'BBC News', url: 'https://www.bbc.com/news/world', snippet: `Policy discussions in ${name} highlight how infrastructure and education shape long-term quality of life.` },
    { title: `Educators and employers across ${name} emphasize clear communication and bilingual literacy`, source: 'Reuters', url: 'https://www.reuters.com/world/', snippet: 'Practical reading and structured writing remain core skills in international study and workplace collaboration.' },
  ]
  return presets.map((item, index) => ({
    id: `${code.toLowerCase()}-preview-story-${index + 1}`,
    title: item.title,
    source: item.source,
    url: item.url,
    published: isoHoursAgo(4 + index * 7),
    snippet: item.snippet,
  }))
}

function previewGuidedHints(payload: { layout?: string; field?: string; starter?: string; question?: string }) {
  const prefix = payload.starter ? payload.starter.trim() + ' ' : ''
  if (payload.layout === 'chart') {
    return [
      { title: '概括核心趋势与对比', why: 'Task 1 总览与细节段应先指出最显著的整体升降，再补充关键分组对比。', sentence: `${prefix || 'Overall, '}public transit usage rose steadily over the period, whereas private car trips levelled off.` },
      { title: '用准确区间引用数据', why: '把时间节点与变化幅度结合起来，避免机械罗列单个数字。', sentence: 'Between 2015 and 2025, rail ridership climbed by nearly a third, overtaking bus travel in the final two years.' },
    ]
  }
  if (payload.layout === 'letter') {
    return [
      { title: '清晰礼貌地说明来信目的', why: 'General Training 书信首段需直接点明事由，语气与称呼保持一致。', sentence: `${prefix || 'I am writing to '}share a few practical suggestions regarding the evening study room schedule at our community library.` },
      { title: '提出具体可执行的下一步请求', why: '结尾前明确说明希望对方采取的行动，使要点完整落地。', sentence: 'Could you please consider extending weekday opening hours until 9 p.m. during the exam season?' },
    ]
  }
  return [
    {
      title: '用「条件 + 因果机制」展开句子',
      why: '把抽象观点落到家庭开支、通勤时间或公共服务可及性上，更容易拿稳任务回应分。',
      sentence: `${prefix || 'One reason is that '}targeted investment in essential public services directly lowers everyday living costs for working families.`,
    },
    {
      title: '加入稳健的学术限定表达',
      why: '适当限定适用条件（例如城市密度或配套措施），让论证更严密可信。',
      sentence: 'For example, when reliable clinics and affordable transport are available locally, households are better able to plan for long-term work and study.',
    },
  ]
}

export async function previewApi<T>(route: string, method = 'GET', data?: unknown): Promise<T> {
  const [pathname, rawQuery = ''] = route.split('?')
  const params = new URLSearchParams(rawQuery)
  const state = loadState()

  if (pathname === '/health') return { status: 'ok', app: 'ielts-writing-lab', preview: true } as T
  if (pathname === '/draft' && method === 'GET') return state.draft as T
  if (pathname === '/draft' && method === 'PUT') {
    state.draft = data as Draft
    saveState(state)
    return { saved: true } as T
  }
  if (pathname === '/demo') {
    return { question: DEMO_QUESTION, reference: DEMO_REFERENCE, essay: DEMO_ESSAY } as T
  }
  if (pathname === '/history' && method === 'GET') {
    const items: HistoryItem[] = state.history.map(({ id, kind, demo, question, created_at }) => ({ id, kind, demo, question, created_at }))
    return items as T
  }
  const historyMatch = pathname.match(/^\/history\/(\d+)$/)
  if (historyMatch && method === 'GET') {
    const found = state.history.find(item => item.id === Number(historyMatch[1]))
    if (!found) throw new Error('该记录不存在。')
    return found as T
  }
  if (pathname === '/memory' && method === 'GET') {
    return buildMemoryProfile(state.history) as T
  }
  if (pathname === '/recognize' && method === 'POST') {
    return sampleTranscription() as T
  }
  if (pathname === '/lesson' && method === 'POST') {
    const input = data as { task: Task; question: string; chart: string; target: number; reference: string; config?: unknown }
    const isExactDemo = input.task === 'task2' && input.question.trim() === DEMO_QUESTION && input.reference.trim() === DEMO_REFERENCE && !input.config
    const record: LessonRecord = {
      id: state.nextId++,
      kind: 'lesson',
      demo: isExactDemo ? 1 : 0,
      question: input.question,
      created_at: new Date().toISOString(),
      source: { task: input.task, question: input.question, chart: input.chart ?? '', target: input.target ?? 6.5, reference: input.reference },
      report: buildCustomLesson(input),
    }
    state.history = [record, ...state.history]
    saveState(state)
    return record as T
  }
  if (pathname === '/grade' && method === 'POST') {
    const input = data as { task: Task; question: string; chart: string; target: number; essay: string; config?: unknown }
    const isExactDemo = input.task === 'task2' && input.question.trim() === DEMO_QUESTION && input.essay.trim() === DEMO_ESSAY && !input.config
    const record: GradeRecord = {
      id: state.nextId++,
      kind: 'grade',
      demo: isExactDemo ? 1 : 0,
      question: input.question,
      created_at: new Date().toISOString(),
      source: { task: input.task, question: input.question, chart: input.chart ?? '', target: input.target ?? 6.5, essay: input.essay },
      report: buildCustomGrade(input),
    }
    state.history = [record, ...state.history]
    saveState(state)
    return record as T
  }
  if (pathname === '/guided/hints' && method === 'POST') {
    return { options: previewGuidedHints((data ?? {}) as { layout?: string; field?: string; starter?: string; question?: string }) } as T
  }
  if (pathname === '/materials' && method === 'GET') {
    return { items: state.materials } as T
  }
  if (pathname === '/materials/demo' && method === 'GET') {
    return demoMaterialCard() as T
  }
  if (pathname === '/materials/discover' && method === 'POST') {
    return discoverPreviewMaterials(data as { task: Task; question: string; keywords?: string }) as T
  }
  if (pathname === '/materials/analyze' && method === 'POST') {
    return analyzePreviewMaterial(data as { task: Task; question: string; plan: Plan; article: Article }) as T
  }
  if (pathname === '/materials' && method === 'POST') {
    const card = data as MaterialCard
    const existing = state.materials.find(item => item.card.notes.title === card.notes.title && item.card.question === card.question)
    if (existing) return existing as T
    const saved: SavedMaterial = {
      id: state.nextMaterialId++,
      created_at: new Date().toISOString(),
      card,
      filing: { category: card.plan.category, tags: [card.plan.topic], personal_note: '' },
    }
    state.materials = [saved, ...state.materials]
    saveState(state)
    return saved as T
  }
  const materialMatch = pathname.match(/^\/materials\/(\d+)$/)
  if (materialMatch && method === 'PUT') {
    const id = Number(materialMatch[1])
    const filing = data as Filing
    const index = state.materials.findIndex(item => item.id === id)
    if (index === -1) throw new Error('这条素材不存在。')
    const updated = { ...state.materials[index], filing }
    state.materials = state.materials.map(item => item.id === id ? updated : item)
    saveState(state)
    return updated as T
  }
  if (pathname === '/news' && method === 'GET') {
    return { stories: previewStories(params.get('code') || 'GB', params.get('name') || 'United Kingdom') } as T
  }
  if (pathname === '/news/rank' && method === 'POST') {
    const payload = data as { headlines: { id: string }[] }
    return { ids: payload.headlines.map(h => h.id) } as T
  }
  if (pathname === '/news/reading' && method === 'POST') {
    const payload = data as { title: string; source: string; snippet?: string }
    return {
      title_zh: `【双语学习预览】${payload.source} 近期英文报道精读`,
      sentences: [
        { en: payload.title.endsWith('.') ? payload.title : payload.title + '.', zh: '报道核心议题：展示世界新闻实验室的逐句双语阅读与语音跟读界面。' },
        { en: payload.snippet || 'Public institutions and local communities are testing practical ways to improve everyday services.', zh: '公共机构与本地社区正在探索切实可行的方式，以改善日常公共服务体验。' },
        { en: 'For IELTS writing, concrete policy mechanisms are far more persuasive than broad generalizations.', zh: '在雅思写作中，具体的政策作用机制远比宽泛的概括更有说服力。' },
      ],
    } as T
  }
  if (pathname === '/news/translate' && method === 'POST') {
    const payload = data as { sentences: string[] }
    return {
      sentences: payload.sentences.map((en, index) => ({
        en,
        zh: `第 ${index + 1} 句预览对照译文（下载桌面版并连接文本模型后，将对粘贴的任意英文段落逐句精准翻译）。`,
      })),
    } as T
  }
  if (pathname === '/models' && method === 'POST') {
    const url = ((data as { base_url?: string })?.base_url ?? '').toLowerCase()
    const models = url.includes('deepseek')
      ? [{ id: 'deepseek-chat', name: 'DeepSeek V3 / Chat（预览列表）', vision: false }, { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner（预览列表）', vision: false }]
      : url.includes('xiaomimimo')
      ? [{ id: 'mimo-v2.6-flash', name: 'MiMo v2.6 Flash（预览列表）', vision: true }, { id: 'mimo-v2.6-pro', name: 'MiMo v2.6 Pro（预览列表）', vision: true }]
      : [{ id: 'gpt-4.1-mini', name: 'GPT-4.1 Mini（预览列表）', vision: true }, { id: 'gpt-4o-mini', name: 'GPT-4o Mini（预览列表）', vision: true }]
    return { models } as T
  }
  if (pathname === '/connect' && method === 'POST') {
    return { connected: true } as T
  }
  if (pathname === '/usage' && method === 'GET') {
    return {
      rows: [
        { host: 'api.deepseek.com', model: 'deepseek-chat · 预览示例', requests: 6, input_tokens: 8420, output_tokens: 4190, characters: 0, reported_usd: 0, reported_requests: 0, unpriced_input: 8420, unpriced_output: 4190, missing_usage: 0 },
        { host: 'openrouter.ai', model: 'openai/gpt-4.1-mini · 预览示例', requests: 3, input_tokens: 4150, output_tokens: 2280, characters: 620, reported_usd: 0.0053, reported_requests: 3, unpriced_input: 0, unpriced_output: 0, missing_usage: 0 },
      ],
    } as T
  }
  if (pathname === '/balance' && method === 'POST') {
    const url = ((data as { base_url?: string })?.base_url ?? '').toLowerCase()
    if (url.includes('openrouter')) return { kind: 'key_limit', amounts: [], remaining: 18.45, usage_daily: 0.12 } as T
    if (url.includes('xiaomimimo')) return { kind: 'credits', amounts: [], credits: 96500, daily_date: params.get('day') ?? null, daily_amounts: [{ currency: 'CNY', value: 0.36 }] } as T
    return { kind: 'wallet', amounts: [{ currency: 'CNY', value: 42.80 }] } as T
  }

  throw new Error('当前网页预览暂未覆盖该接口，请下载桌面版体验完整本地服务。')
}
