import { useState, type FormEvent } from 'react'
import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { SOURCES, bandOf, todayStr, ym, type Band, type Source } from '../lib/leads'
import { Svg } from './Svg'

interface Props {
  month: string
  startOpen?: boolean
  /** Resolves false when the lead could not be saved; the form then keeps what was typed. */
  onAdd: (d: { name: string; leadDate: string; source: Source; sizeText: string; location: string; band: Band; email: string; phone: string }) => Promise<boolean>
}

export function AddLead({ month, startOpen = false, onAdd }: Props) {
  const startDate = () => (ym(todayStr()) === month ? todayStr() : `${month}-01`)
  const [open, setOpen] = useState(startOpen)
  const [name, setName] = useState('')
  const [date, setDate] = useState(startDate)
  const [source, setSource] = useState<Source>('Meta lead ad')
  const [size, setSize] = useState('')
  const [where, setWhere] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [band, setBand] = useState<'auto' | Band>('auto')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || !date) return
    const saved = await onAdd({
      name: name.trim(),
      leadDate: date,
      source,
      sizeText: size.trim(),
      location: where.trim(),
      band: band === 'auto' ? bandOf(size) : band,
      email: email.trim(),
      phone: phone.trim(),
    })
    if (!saved) return
    setName(''); setSize(''); setWhere(''); setEmail(''); setPhone(''); setBand('auto'); setDate(startDate()); setOpen(false)
  }

  const label = 'grid gap-1 text-caption text-muted'
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="mt-6 rounded-2xl bg-surface px-5 shadow-sm ring-1 ring-line">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 py-4 text-body font-semibold">
        <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-accent-soft text-fg ring-1 ring-gold/40"><Svg icon={faPlus} className="w-[1em] text-caption" /></span>
        Add a lead
      </summary>
      <form onSubmit={submit} className="pb-5">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-5 gap-y-3.5">
          <label className={label}>Name<input className="field text-fg" required placeholder="Name as it appears in Meta" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className={label}>Date<input className="field text-fg" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className={label}>Source
            <select className="field text-fg" value={source} onChange={(e) => setSource(e.target.value as Source)}>
              {SOURCES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className={label}>Size<input className="field text-fg" placeholder="e.g. 6000 sq ft" value={size} onChange={(e) => setSize(e.target.value)} /></label>
          <label className={label}>Where<input className="field text-fg" placeholder="City, state or ZIP" value={where} onChange={(e) => setWhere(e.target.value)} /></label>
          <label className={label}>Phone<input className="field text-fg" type="tel" placeholder="Optional" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <label className={label}>Email<input className="field text-fg" type="email" placeholder="Optional" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className={label}>Band
            <select className="field text-fg" value={band} onChange={(e) => setBand(e.target.value as 'auto' | Band)}>
              <option value="auto">Auto from size</option>
              <option value="big">Big (over 3,000 sq ft)</option>
              <option value="small">Smaller</option>
            </select>
          </label>
        </div>
        <button className="btn btn-primary mt-4" type="submit">Add lead</button>
      </form>
    </details>
  )
}
