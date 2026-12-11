import { faArrowDown, faArrowUp } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

interface Props {
  /** How much it moved. Zero shows as no change. */
  by: number
  text: string
  /** Which direction is good news. Leave out when neither is, such as money spent. */
  good?: 'up' | 'down'
}

/** An arrow and an amount: green when it moved the right way, red when it did not. */
export function Change({ by, text, good }: Props) {
  if (by === 0) return <span className="whitespace-nowrap text-caption text-muted">same</span>
  const up = by > 0
  const tone = !good ? 'text-muted' : up === (good === 'up') ? 'text-good' : 'text-danger'
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-caption tabular-nums ${tone}`}>
      <FontAwesomeIcon icon={up ? faArrowUp : faArrowDown} />
      <span className="sr-only">{up ? 'up' : 'down'}</span>
      {text}
    </span>
  )
}
