import type { Draft, GuidedDraft, GuidedLayout, Task } from './model'

export interface Field {
  id: string
  title: string
  goal: string
  starters: string[]
}
export interface Section {
  id: string
  title: string
  purpose: string
  fields: Field[]
  joiner?: string
}
interface Structure {
  task: Task
  name: string
  outline: string
  sections: Section[]
}
const field = (id: string, title: string, goal: string, starters: string[] = []): Field => ({ id, title, goal, starters })
const section = (id: string, title: string, purpose: string, fields: Field[], joiner?: string): Section => ({ id, title, purpose, fields, joiner })

const task2Opening = [
  'It is often argued that',
  'In recent years, there has been growing concern about',
  'There is considerable debate over whether',
  'Opinions differ on whether',
]
const development = ['This is because', 'One reason is that', 'This can lead to']
const illustration = ['For example,', 'For instance,', 'Consider a situation in which']
const normalPosition = ['In my view,', 'I largely agree that', 'While I accept that']
const closing = ['In conclusion,', 'Overall, I believe that', 'On balance,']

function introduction(goal: string, labels = normalPosition) {
  return section('intro', '开头', '改写题目，明确文章会回答什么。', [
    field('intro_context', '改写题目', '保留题目的核心争议或限定条件，用自己的话重新表达。', task2Opening),
    field('intro_position', '我的观点', goal, labels),
  ])
}
function body(id: 'body_a' | 'body_b', title: string, goal: string, starters: string[]) {
  return section(id, title, goal, [
    field(id + '_point', '论点句', goal, starters),
    field(id + '_reason', '解释原因或机制', '用一两句解释论点为什么成立，以及它怎样导向你的结论。', development),
    field(id + '_example', '例证与回扣', '用一个现实或假设的例子说明机制，并与段落论点连接。', illustration),
  ])
}
function conclusion(goal: string) {
  return section('summary', '结尾', '回应题目并收束全文。', [field('summary_position', '总结结论', goal, closing)])
}

export const structures: Record<GuidedLayout, Structure> = {
  opinion: {
    task: 'task2', name: '同意或不同意', outline: '改写与立场 → 主要理由 → 第二个理由或让步 → 重申立场',
    sections: [
      introduction('直接回答你同意到什么程度，并明确主要判断。'),
      body('body_a', '主体段一', '提出最有说服力的理由，直接支撑你的立场。', ['The strongest reason is that', 'One reason to support this view is that']),
      body('body_b', '主体段二', '补充另一个理由，或承认限制并解释你的立场为何仍成立。', ['Another important factor is that', 'Admittedly,', 'However,']),
      conclusion('概括关键理由并重申同意程度，避免新增一个未论证的观点。'),
    ],
  },
  discussion: {
    task: 'task2', name: '讨论双方观点', outline: '介绍分歧 → 讨论观点一 → 讨论观点二并比较 → 表明个人判断',
    sections: [
      introduction('概括两方分歧，并提前说明你的个人判断。', ['While both views have merit,', 'I find the latter argument more convincing because']),
      body('body_a', '主体段一 · 第一种观点', '公平解释第一方主张及背后的理由。', ['Supporters of this view argue that', 'On the one hand,']),
      body('body_b', '主体段二 · 另一种观点', '解释第二方主张，并用同一比较标准说明你更认同哪一方。', ['On the other hand,', 'Those who disagree contend that']),
      conclusion('用一两句总结双方的差异，并明确自己的判断。'),
    ],
  },
  tradeoffs: {
    task: 'task2', name: '利弊与权衡', outline: '引出变化 → 分析收益 → 分析代价 → 按题意权衡',
    sections: [
      introduction('如果题目问利大于弊，开头就给出你的权衡。', ['I believe the benefits outweigh the drawbacks because', 'This development has both benefits and drawbacks.']),
      body('body_a', '主体段一 · 优势', '说明最重要的收益和它影响的人群。', ['One major advantage is that', 'The principal benefit is that']),
      body('body_b', '主体段二 · 劣势', '说明实际代价或实施限制，按影响程度与优势比较。', ['A significant drawback is that', 'Despite these benefits,']),
      conclusion('以影响范围、程度或持续时间总结你的权衡。'),
    ],
  },
  solutions: {
    task: 'task2', name: '原因、问题与对策', outline: '界定问题 → 解释题目要求的原因或影响 → 提出对策 → 总结',
    sections: [
      introduction('界定问题，并说明你会讨论的原因、影响或对策，紧扣题目措辞。', ['This essay considers why', 'This problem can be addressed by']),
      body('body_a', '主体段一 · 原因或影响', '选出题目要求分析的一项核心原因或影响，区分原因和后果。', ['A major cause is that', 'One immediate consequence is that']),
      body('body_b', '主体段二 · 对策', '针对前段提到的原因设计措施，说明谁做、怎样做和预期作用。', ['One practical response would be to', 'Governments could address this by']),
      conclusion('概括根因和最可行的对策。'),
    ],
  },
  two_part: {
    task: 'task2', name: '双问题', outline: '识别两问 → 单独回答第一问 → 单独回答第二问 → 合并总结',
    sections: [
      introduction('用一句立场或文章路线回应题目的两个问题。', ['I will argue that', 'The main reasons are related to']),
      body('body_a', '主体段一 · 第一问', '写出对第一个问题的直接答案，再解释原因。', ['The main reason is that', 'A key factor is']),
      body('body_b', '主体段二 · 第二问', '回答第二个问题，避免重复第一段。', ['With regard to the second question,', 'A related issue is that']),
      conclusion('分别概括两个问题的答案或明确它们之间的联系。'),
    ],
  },
  chart: {
    task: 'academic1', name: 'Academic Task 1 · 图表与流程', outline: '改写图表介绍 → 总览 → 第一组细节 → 第二组细节',
    sections: [
      section('intro', '介绍', '说明图表展示了什么。', [field('chart_intro', '改写图表介绍', '交代对象、时间和单位，保持中性。', ['The chart illustrates', 'The diagrams show'])]),
      section('overview', '总览', '先写最明显趋势或阶段。', [field('chart_overview', '整体趋势', '概括最大的变化、反差或关键阶段，避免逐个报数。', ['Overall,', 'The most noticeable feature is that'])]),
      section('body_a', '第一组细节', '用数据或阶段支持比较。', [field('chart_details_a', '第一组事实', '用图表里真实存在的数据说明趋势或差异。', ['In contrast,', 'At the beginning of the period,', 'The process begins with'])]),
      section('body_b', '第二组细节', '补充次要变化或对照组。', [field('chart_details_b', '第二组事实', '用可核对的数据或阶段写出另一组比较。', ['By comparison,', 'By the end of the period,', 'The next stage involves'])]),
    ],
  },
  letter: {
    task: 'general1', name: 'General Training Task 1 · 书信', outline: '称呼与目的 → 覆盖要点 → 提出行动或请求 → 礼貌结束',
    sections: [
      section('intro', '称呼与目的', '选择适合收信人的语气。', [
        field('letter_greeting', '称呼', '根据收信人是否熟悉来选择称呼。', ['Dear Sir or Madam,', 'Dear Ms Smith,', 'Dear Alex,']),
        field('letter_purpose', '写信目的', '用一句话说明来信目的。', ['I am writing to', 'I am writing regarding', 'I wanted to let you know that']),
      ], '\n\n'),
      section('body_a', '背景与第一项任务', '交代必要的背景和细节。', [field('letter_details_a', '背景与说明', '结合题目场景说明发生了什么和相关细节。', ['To give you some background,', 'The reason for this is that'])]),
      section('body_b', '剩余要点与行动', '对应题目要点，写清下一步。', [field('letter_details_b', '行动与剩余信息', '覆盖其余要点，并说明希望对方做什么或自己将如何处理。', ['I would appreciate it if', 'Could you please', 'I would be happy to'])]),
      section('summary', '结束语', '与开头语气保持一致。', [
        field('letter_ending', '结束语', '说明期待回复、表达感谢或提出下一步。', ['Thank you for your time.', 'I look forward to hearing from you.']),
        field('letter_signoff', '署名', '根据关系选择落款。', ['Yours faithfully,', 'Yours sincerely,', 'Best wishes,']),
      ], '\n\n'),
    ],
  },
}

export function recommendedLayout(task: Task, question: string): GuidedLayout {
  if (task !== 'task2') return task === 'academic1' ? 'chart' : 'letter'
  if (/discuss (both|the two) (views|sides)|both views/i.test(question)) return 'discussion'
  if (/advantages?\b[\s\S]*disadvantages?|disadvantages?\b[\s\S]*advantages?|outweigh/i.test(question)) return 'tradeoffs'
  if (/what (?:are |can )[\s\S]*(?:causes|problems|solutions)|what can (?:be done|governments do)|how can [\s\S]+ (?:solved|addressed)/i.test(question)) return 'solutions'
  if ((question.match(/\?/g)?.length ?? 0) >= 2) return 'two_part'
  return 'opinion'
}

export function fromWorkspace(draft: Pick<Draft, 'task' | 'question' | 'chart'>, slots: GuidedDraft['slots'] = {}): GuidedDraft {
  return { task: draft.task, question: draft.question, chart: draft.chart, layout: recommendedLayout(draft.task, draft.question), slots }
}

export function sectionText(block: Section, slots: GuidedDraft['slots']) {
  return block.fields.map(part => slots[part.id]?.trim()).filter(Boolean).join(block.joiner ?? ' ')
}

export function compose(draft: GuidedDraft) {
  return structures[draft.layout].sections.map(block => sectionText(block, draft.slots)).filter(Boolean).join('\n\n')
}

export function matchedStarter(text: string, starters: string[]) {
  const fragment = text.trimStart().toLowerCase()
  return starters.find(starter => fragment === starter.toLowerCase() || fragment.startsWith(starter.toLowerCase() + ' '))
}

export function applyStarter(text: string, starter: string, starters: string[]) {
  const fragment = text.trimStart()
  const previous = matchedStarter(fragment, starters)
  const remainder = previous ? fragment.slice(previous.length).trimStart() : fragment
  return remainder ? starter + ' ' + remainder : starter + ' '
}

export function insertExample(text: string, sentence: string, starters: string[]) {
  const start = text.trim()
  const end = sentence.trim()
  if (!start || starters.some(starter => starter.toLowerCase() === start.toLowerCase())
      || end.toLowerCase().startsWith(start.toLowerCase() + ' ')) return end
  if (start.endsWith(end)) return start
  return start + (/[.!?]["’”)]?$/.test(start) ? ' ' : '\n') + end
}
