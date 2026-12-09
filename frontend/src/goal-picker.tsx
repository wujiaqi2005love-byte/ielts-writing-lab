import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Target, X } from 'lucide-react'

const bands = Array.from({ length: 19 }, (_, i) => i / 2)
export function GoalPicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const current = useRef<HTMLButtonElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) {
      dialog.current.showModal()
      current.current?.focus()
    }
  }, [open])
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  return <>
    <button className="goal-trigger" aria-label={'目标分数 ' + value.toFixed(1)} aria-haspopup="dialog" aria-expanded={open}
      ref={trigger} onClick={() => setOpen(true)}>
      <strong>{value.toFixed(1)}</strong><ChevronDown size={17}/>
    </button>
    {open && <dialog ref={dialog} className="goal-dialog" aria-label="选择目标分数" onClose={close}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close() }}>
      <div className="goal-dialog-inner">
        <div className="goal-dialog-header"><span className="metric-icon blue"><Target size={23}/></span>
          <div><h2>雅思写作目标</h2><p>当前目标 {value.toFixed(1)} · 选择后自动保存</p></div>
          <button className="icon-button" aria-label="关闭目标分数" onClick={() => dialog.current?.close()}><X size={20}/></button>
        </div>
        <div className="goal-band-grid">
          {bands.map(band => <button key={band} ref={band === value ? current : undefined}
            aria-pressed={band === value} onClick={() => { onChange(band); dialog.current?.close() }}>
            {band.toFixed(1)}{band === value && <Check size={14}/>}
          </button>)}
        </div>
      </div>
    </dialog>}
  </>
}
