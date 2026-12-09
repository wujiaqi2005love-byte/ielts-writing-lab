import { useEffect, useState } from 'react'
import { CalendarDays, CircleDollarSign, RefreshCw, Wallet } from 'lucide-react'
import { api, readLocal, type Settings } from './model'
import { Panel } from './reports'

interface Usage {
  host: string; model: string; requests: number; input_tokens: number; output_tokens: number; characters: number
  reported_usd: number; reported_requests: number; unpriced_input: number; unpriced_output: number; missing_usage: number
}
interface Balance {
  kind: 'wallet' | 'key_limit' | 'credits' | 'unsupported'; amounts: { currency: string; value: number }[]
  remaining?: number | null
  usage_daily?: number | null
  credits?: number | null
  daily_date?: string | null
  daily_amounts?: { currency: string; value: number }[] | null
}
interface Rate { currency: string; input: string; output: string; speech: string }
const blank: Rate = { currency: 'USD', input: '', output: '', speech: '' }
const ratesKey = 'ielts.model-rates.v1'
const dateForInput = (now: Date) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(x => String(x).padStart(2, '0')).join('-')
const money = (value: number, currency: string) => new Intl.NumberFormat('zh-CN', {
  style: 'currency', currency, maximumFractionDigits: 6, minimumFractionDigits: 2,
}).format(value)

function dayBounds(day: string) {
  const [year, month, date] = day.split('-').map(Number)
  return { start: new Date(year, month - 1, date).toISOString(), end: new Date(year, month - 1, date + 1).toISOString() }
}

function estimate(row: Usage, rates: Rate) {
  const parts = [[row.unpriced_input, rates.input, 1e6], [row.unpriced_output, rates.output, 1e6], [row.characters, rates.speech, 1e3]] as const
  const calculated = parts.filter(([count, rate]) => count && rate !== '' && Number.isFinite(Number(rate)) && Number(rate) >= 0)
  const subtotal = calculated.reduce((cost, [count, rate, unit]) => cost + count * Number(rate) / unit, 0)
  const unpriced = parts.some(([count, rate]) => count && (rate === '' || !Number.isFinite(Number(rate)) || Number(rate) < 0))
  return { subtotal, includesEstimate: calculated.length > 0, partial: unpriced || row.missing_usage > 0 }
}

export function UsagePanel({ settings }: { settings: Settings }) {
  const [day, setDay] = useState(dateForInput(new Date()))
  const [version, setVersion] = useState(0)
  const [rows, setRows] = useState<Usage[] | null>(null)
  const [error, setError] = useState('')
  const [balance, setBalance] = useState<Balance | null>(null)
  const [balanceError, setBalanceError] = useState('')
  const [fetching, setFetching] = useState(false)
  const [rates, setRates] = useState(() => readLocal<Record<string, Rate>>(ratesKey, {}) ?? {})
  const [rateError, setRateError] = useState('')

  useEffect(() => {
    let active = true
    api<{ rows: Usage[] }>('/usage?' + new URLSearchParams(dayBounds(day))).then(
      result => { if (active) setRows(result.rows) },
      err => { if (active) setError(err.message) },
    )
    return () => { active = false }
  }, [day, version])

  async function refreshBalance() {
    setFetching(true); setBalanceError(''); setBalance(null)
    try { setBalance(await api<Balance>('/balance?' + new URLSearchParams({ day }), 'POST', { base_url: settings.base_url, key: settings.key })) }
    catch (err) { setBalanceError(err instanceof Error ? err.message : '暂时无法获取余额。') }
    finally { setFetching(false) }
  }

  function setRate(key: string, rate: Rate) {
    const next = { ...rates, [key]: rate }
    setRates(next)
    try { localStorage.setItem(ratesKey, JSON.stringify(next)); setRateError('') }
    catch { setRateError('单价只在当前页面生效，浏览器未能保存。') }
  }
  const totals = new Map<string, number>()
  let partial = false
  for (const row of rows ?? []) {
    const rate = rates[row.host + '/' + row.model] ?? blank
    const cost = estimate(row, rate)
    if (row.reported_requests) totals.set('USD', (totals.get('USD') ?? 0) + row.reported_usd)
    if (cost.includesEstimate) totals.set(rate.currency, (totals.get(rate.currency) ?? 0) + cost.subtotal)
    partial ||= cost.partial
  }

  return <>
    <Panel title="账户余额与额度">
      <div className="provider-current"><div className="account-label"><Wallet size={20}/><span>{settings.base_url || '还未配置供应商'}</span></div>
        <button className="button secondary" disabled={fetching} onClick={refreshBalance}><RefreshCw size={16}/> {fetching ? '正在获取' : '获取账户数据'}</button></div>
      {!balance && !balanceError && <p className="muted">可查询 DeepSeek、MiMo 账户余额或套餐余量，以及 OpenRouter 当前 Key 的额度与日费用。查询 MiMo 账户时，同时读取下方所选日期的消费。</p>}
      {balanceError && <p className="notice failure" role="alert">{balanceError}</p>}
      {balance?.kind === 'wallet' && <div className="account-amounts">{balance.amounts.length
        ? balance.amounts.map(amount => <strong key={amount.currency}>{money(amount.value, amount.currency)} <small>{amount.currency} 余额</small></strong>)
        : <p className="muted">供应商没有返回可显示的余额。</p>}</div>}
      {balance?.kind === 'credits' && <div className="account-amounts"><strong>{balance.credits == null ? '未返回' : balance.credits.toLocaleString()} <small>MiMo 套餐剩余积分</small></strong></div>}
      {balance?.daily_date && <div className="account-amounts">
        {balance.daily_amounts?.map(amount => <strong key={amount.currency}>{money(amount.value, amount.currency)}
          <small>MiMo 折后消费 · {balance.daily_date} UTC</small></strong>)}
        {!balance.daily_amounts?.length && <p className="muted">{balance.daily_amounts ? '该 UTC 日期暂无 MiMo 消费记录。' : 'MiMo 返回了余额，所选日期的消费暂时无法读取。'}</p>}
      </div>}
      {balance?.kind === 'key_limit' && <div className="account-amounts">
        <strong>{balance.remaining == null ? '无已设置额度' : money(balance.remaining, 'USD')} <small>当前 Key 剩余额度</small></strong>
        <strong>{balance.usage_daily == null ? '未返回' : money(balance.usage_daily, 'USD')} <small>供应商今日费用 · UTC</small></strong>
      </div>}
      {balance?.kind === 'unsupported' && <p className="hint">当前接口没有已适配的余额查询，可以在供应商控制台查看。</p>}
    </Panel>
    <Panel title="每日用量与费用">
      <div className="usage-filter"><label className="field"><span><CalendarDays size={16}/> 本地日期</span><input type="date" value={day} max={dateForInput(new Date())}
        onChange={event => { if (event.target.value) { setDay(event.target.value); setRows(null); setError('') } }}/></label>
        <button className="button secondary" onClick={() => {setRows(null); setError(''); setVersion(n => n + 1)}}><RefreshCw size={16}/> 刷新用量</button></div>
      <p className="muted">统计由本软件发出的成功请求。供应商返回的费用优先显示，其余可以用手填单价估算。不同币种分别汇总。</p>
      {rows === null && !error && <p className="muted" role="status">正在读取用量…</p>}
      {error && <p role="alert" className="notice failure">{error}</p>}
      {rateError && <p role="alert" className="notice failure">{rateError}</p>}
      {!!rows?.length && <div className="usage-summary"><CircleDollarSign size={22}/><span>已计价费用</span>
        <strong>{totals.size ? Array.from(totals, ([currency, total]) => money(total, currency)).join(' / ') : '暂无金额'}</strong>
        {partial && <small>部分请求缺少用量或单价</small>}</div>}
      {rows?.length === 0 && <div className="empty">该日期暂无模型用量记录。</div>}
      {rows?.map(row => {
        const key = row.host + '/' + row.model
        const rate = rates[key] ?? blank
        const cost = estimate(row, rate)
        return <div className="usage-row" key={key}>
          <strong>{row.model}</strong><small>{row.host}</small>
          <p>{row.requests} 次 · 输入 {row.input_tokens.toLocaleString()} token · 输出 {row.output_tokens.toLocaleString()} token
            {row.characters > 0 && ' · 朗读 ' + row.characters.toLocaleString() + ' 字符'}</p>
          {row.reported_requests > 0 && <p>供应商报告 {money(row.reported_usd, 'USD')} · {row.reported_requests} 次</p>}
          {cost.includesEstimate && <p>本地估算 {money(cost.subtotal, rate.currency)}</p>}
          {cost.partial && <small className="muted">费用可能未覆盖全部请求。</small>}
          <details className="usage-rates"><summary>编辑估算单价</summary>
            <div className="usage-rate-grid">
              <label className="field">币种<select value={rate.currency} onChange={event => setRate(key, {...rate, currency: event.target.value})}><option>USD</option><option>CNY</option></select></label>
              {(['input', 'output', 'speech'] as const).map((field, i) => <label className="field" key={field}>
                {['每百万输入 token', '每百万输出 token', '每千朗读字符'][i]}
                <input inputMode="decimal" type="number" min="0" step="any" placeholder="未设置" value={rate[field]}
                  onChange={event => setRate(key, {...rate, [field]: event.target.value})}/></label>)}
            </div>
          </details>
        </div>
      })}
    </Panel>
  </>
}
