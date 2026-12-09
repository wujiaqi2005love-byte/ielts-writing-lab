/// <reference types="vite/client" />
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Check, ImagePlus, X } from 'lucide-react'
import { readLocal } from './model'
import credits from './landmark-credits.txt?raw'

const assets = import.meta.glob<string>('./landmarks/*.jpg', { eager: true, query: '?url', import: 'default' })
const landmarks = [
  { id: 'golden-gate', title: '金门大桥', place: '旧金山', position: 'center 47%' },
  { id: 'niagara', title: '尼亚加拉瀑布', place: '美国／加拿大', position: 'center 50%' },
  { id: 'white-house', title: '白宫', place: '华盛顿', position: 'center 46%' },
  { id: 'apple-park', title: '苹果总部', place: '库比蒂诺', position: 'center 45%' },
  { id: 'buckingham', title: '白金汉宫', place: '伦敦', position: 'center 50%' },
  { id: 'louvre', title: '卢浮宫', place: '巴黎', position: 'center 55%' },
  { id: 'eiffel', title: '巴黎铁塔', place: '巴黎', position: 'center 47%' },
  { id: 'versailles', title: '凡尔赛宫', place: '凡尔赛', position: 'center 46%' },
  { id: 'pisa', title: '比萨斜塔', place: '比萨', position: 'center 45%' },
].map(item => ({ ...item, url: assets['./landmarks/' + item.id + '.jpg'] })).filter(item => item.url)

const key = 'ielts.appearance.v1'
const defaultId = 'golden-gate'
export interface Appearance { id: string; custom?: string }
export function readAppearance() {
  return readLocal<Appearance>(key, { id: defaultId }) ?? { id: defaultId }
}
export function saveAppearance(appearance: Appearance) {
  localStorage.setItem(key, JSON.stringify(appearance))
}
export function getBackground(appearance: Appearance) {
  if (appearance.id === 'none') return null
  if (appearance.id === 'custom' && appearance.custom) {
    return { url: appearance.custom, title: '自定义背景', place: '', position: 'center' }
  }
  return landmarks.find(item => item.id === appearance.id) ?? landmarks[0]
}
export function backgroundStyle(background: ReturnType<typeof getBackground>) {
  if (!background) return undefined
  const resolved = typeof document !== 'undefined' ? new URL(background.url, document.baseURI).href : background.url
  return {
    '--landmark-photo': 'url(' + JSON.stringify(resolved) + ')',
    '--landmark-position': background.position,
  } as CSSProperties
}

async function loadCustom(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
    throw new Error('请选择 20 MB 以内的 JPG、PNG 或 WebP 图片。')
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error()
    context.fillStyle = '#e6ecf2'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const result = canvas.toDataURL('image/webp', 0.82)
    if (result.length > 2_000_000 || result === 'data:,') throw new Error()
    return result
  } catch {
    throw new Error('无法读取或压缩这张图片，请换一张重试。')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function BackgroundPicker({ appearance, onChange, onClose }: {
  appearance: Appearance
  onChange: (appearance: Appearance) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [issue, setIssue] = useState('')
  const [loading, setLoading] = useState(false)
  const [showCredits, setShowCredits] = useState(false)
  const pics = appearance.custom ? [...landmarks, { id: 'custom', title: '我的背景', place: '本机图片', url: appearance.custom }] : landmarks

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  function select(next: Appearance) {
    try {
      saveAppearance(next)
      setIssue('')
      onChange(next)
    } catch {
      setIssue('浏览器无法保存背景。请检查本地存储空间或浏览器设置。')
    }
  }

  async function upload(file: File) {
    setLoading(true)
    setIssue('')
    try {
      select({ id: 'custom', custom: await loadCustom(file) })
    } catch (error) {
      setIssue(error instanceof Error ? error.message : '无法保存图片。')
    } finally {
      setLoading(false)
    }
  }

  return <dialog className="background-dialog" ref={dialog} onClose={onClose} onCancel={e => { if (loading) e.preventDefault() }} aria-labelledby="background-title">
    <div className="dialog-head"><div><h2 id="background-title">学习背景</h2><p>选择地标或上传自己的图片，设置会保存在当前浏览器。</p></div>
      <button className="icon-button" aria-label="关闭背景设置" autoFocus disabled={loading} onClick={() => dialog.current?.close()}><X size={22}/></button></div>
    {issue && <p role="alert" className="notice failure">{issue}</p>}
    <div className="background-gallery">
      {pics.map(pic => <button key={pic.id} type="button" aria-pressed={appearance.id === pic.id} disabled={loading}
        onClick={() => select({ ...appearance, id: pic.id })}>
        <img src={pic.url} alt="" loading="lazy"/><span className="background-caption"><span><strong>{pic.title}</strong><small>{pic.place}</small></span>
          {appearance.id === pic.id && <span className="selected-background" aria-label="当前背景"><Check size={16}/></span>}</span>
      </button>)}
    </div>
    <div className="background-actions">
      <label className="button primary background-upload"><ImagePlus size={17}/>{loading ? '正在处理图片' : '上传自定义背景'}
        <input type="file" aria-label="上传自定义背景" accept="image/png,image/jpeg,image/webp" disabled={loading} onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void upload(file)
        }}/></label>
      <button className="button secondary" aria-pressed={appearance.id === 'none'} disabled={loading}
        onClick={() => select({ ...appearance, id: 'none' })}>纯色背景</button>
      <button className="button secondary" disabled={loading}
        onClick={() => select({ ...appearance, id: defaultId })}>恢复默认</button>
      <button className="text-button" aria-expanded={showCredits} onClick={() => setShowCredits(value => !value)}>图片来源</button>
    </div>
    {showCredits && <p className="inset pre muted">{credits}</p>}
  </dialog>
}
