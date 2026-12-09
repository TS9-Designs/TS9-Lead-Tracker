import { STAGES, type Stage } from '../lib/leads'

const STEPS: readonly Stage[] = STAGES.filter((s) => s !== 'Lost')

/** Six segments, filled up to the lead's stage on one green scale, from pale to deep. */
export function StageBar({ stage, label = false }: { stage: Stage; label?: boolean }) {
  const at = STEPS.indexOf(stage) + 1
  if (at === 0) return null
  return (
    <div className="mt-1.5" role="img" aria-label={`Stage ${at} of ${STEPS.length}: ${stage}`}>
      <div className="flex gap-[3px]" aria-hidden>
        {STEPS.map((s, i) => (
          <span
            key={s}
            className="h-1.5 flex-1 rounded-[3px]"
            style={{ background: i < at ? `var(--step-${i + 1})` : 'var(--step-empty)' }}
          />
        ))}
      </div>
      {label && <div className="mt-1 text-[11px] font-semibold">{stage}</div>}
    </div>
  )
}
