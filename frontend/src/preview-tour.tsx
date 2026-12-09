import { useEffect, useRef } from 'react'
import { ArrowRight, BookOpen, ChartNoAxesColumn, Compass, Download, Globe2, Layers3, Library, PenLine, RotateCcw, X } from 'lucide-react'
import { RELEASE_URL, REPO_URL } from './preview'

export type TourStep = 'lesson' | 'guided' | 'writing' | 'grade' | 'memory' | 'materials' | 'lab'

const steps: { id: TourStep; title: string; badge: string; description: string; action: string; icon: typeof BookOpen }[] = [
  {
    id: 'lesson',
    title: '范文精讲 · 四章逐句拆解',
    badge: '读懂范文',
    description: '查看结构化审题、段落论证链、12 句原文逐句语法拆解，以及带参考答案的专项改错与中译英练习。',
    action: '打开示例精讲报告',
    icon: BookOpen,
  },
  {
    id: 'guided',
    title: '结构写作 · 七类模板引导',
    badge: '搭好骨架',
    description: '针对议论文、图表与书信提供分步模块。先挑起手句型再写观点，可查看写作提示并实时拼成全文。',
    action: '体验结构写作',
    icon: Layers3,
  },
  {
    id: 'writing',
    title: '写作工作台 · 三种训练模式',
    badge: '实战练写',
    description: '切换学习、练习与考试倒计时视图，实时统计词数、自动保存草稿，并可一键提交生成批改报告。',
    action: '载入草稿并试写',
    icon: PenLine,
  },
  {
    id: 'grade',
    title: '批改报告 · 四维估分与证据',
    badge: '定位失分',
    description: '按雅思四项评分维度给出估分区间、逐字匹配的原文证据，以及区分错误、建议与升级的逐句修改。',
    action: '查看批改报告示例',
    icon: ChartNoAxesColumn,
  },
  {
    id: 'memory',
    title: '学习记忆 · 跨篇错题画像',
    badge: '长期追踪',
    description: '自动汇总多篇不同作文中反复出现的语法与用词错误，附带原句对比、复练方法及原报告跳转入口。',
    action: '查看反复错误画像',
    icon: Library,
  },
  {
    id: 'materials',
    title: '新闻素材库 & 3D 世界地球仪',
    badge: '积累语料',
    description: '按题目检索英文报道并提炼双语好句与正反观点；也可进入实验室旋转实时昼夜卫星地球按国家读新闻。',
    action: '浏览素材库',
    icon: Globe2,
  },
]

export function PreviewBanner({ onOpenTour, onReset }: { onOpenTour: () => void; onReset: () => void }) {
  return <section className="preview-banner" aria-label="网页在线预览说明">
    <div className="preview-banner-copy">
      <span className="tag preview-badge">网页在线预览</span>
      <p>无需下载即可直接在浏览器体验全部界面与示例流程（数据仅保存在当前浏览器）。连接自有大模型与本地 SQLite 存档可下载桌面版。</p>
    </div>
    <div className="preview-banner-actions">
      <button className="button secondary" onClick={onOpenTour}><Compass size={16}/> 怎么使用 · 功能导览</button>
      <button className="button secondary" onClick={onReset}><RotateCcw size={15}/> 重置示例</button>
      <a className="button primary" href={RELEASE_URL} target="_blank" rel="noreferrer"><Download size={16}/> 下载桌面版（Win / Mac）</a>
    </div>
  </section>
}

export const tourSeenKey = 'ielts.preview-tour-seen.v1'

export function PreviewTourDialog({ onSelect, onClose }: { onSelect: (step: TourStep) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    try { localStorage.setItem(tourSeenKey, '1') } catch { /* Optional storage. */ }
    dialog.current?.showModal?.()
  }, [])

  return <dialog className="tour-dialog" ref={dialog} onClose={onClose} aria-labelledby="tour-title">
    <div className="dialog-head">
      <div>
        <span className="tag preview-badge">免下载交互导览</span>
        <h2 id="tour-title">3 分钟了解 IELTS Writing Lab 怎么使用</h2>
        <p>点击任意模块即可直接载入对应示例并进入实操界面，也可以在左侧导航栏自由切换全部 10 个页面。</p>
      </div>
      <button className="icon-button" aria-label="关闭功能导览" autoFocus onClick={() => dialog.current?.close()}><X size={22}/></button>
    </div>
    <div className="tour-grid">
      {steps.map(({ id, title, badge, description, action, icon: Icon }) => <article className="tour-card" key={id}>
        <div className="tour-card-top">
          <span className="metric-icon"><Icon size={19}/></span>
          <span className="tag">{badge}</span>
        </div>
        <h3>{title}</h3>
        <p className="muted">{description}</p>
        <button className="button secondary" onClick={() => { dialog.current?.close(); onSelect(id) }}>
          {action} <ArrowRight size={15}/>
        </button>
      </article>)}
    </div>
    <div className="tour-footer">
      <button className="button secondary" onClick={() => { dialog.current?.close(); onSelect('lab') }}>
        <Globe2 size={16}/> 打开 3D 世界新闻实验室
      </button>
      <div className="tour-links">
        <a className="text-button" href={REPO_URL} target="_blank" rel="noreferrer">GitHub 源码与说明</a>
        <a className="button primary" href={RELEASE_URL} target="_blank" rel="noreferrer"><Download size={16}/> 下载完整桌面版</a>
      </div>
    </div>
  </dialog>
}
