import { faMailchimp, faMeta } from '@fortawesome/free-brands-svg-icons'
import { faArrowRightFromBracket, faCalendar, faScaleBalanced, faChartLine, faClockRotateLeft, faCommentSms, faGear, faHouse, faMagnifyingGlass, faSackDollar, faUser, faUsers } from '@fortawesome/free-solid-svg-icons'
import { Svg } from './Svg'

const ICONS = {
  home: faHouse,
  leads: faUsers,
  calendar: faCalendar,
  bonus: faSackDollar,
  activity: faClockRotateLeft,
  chart: faChartLine,
  compare: faScaleBalanced,
  sms: faCommentSms,
  settings: faGear,
  profile: faUser,
  search: faMagnifyingGlass,
  signOut: faArrowRightFromBracket,
  meta: faMeta,
  mailchimp: faMailchimp,
} as const

export type IconName = keyof typeof ICONS

export function Icon({ name }: { name: IconName }) {
  const icon = <Svg icon={ICONS[name]} className="w-4 shrink-0" />
  // Platforms keep their own colors. Mailchimp's mark is dark on yellow, so it stays readable on white.
  if (name === 'meta') return <span className="grid w-5 shrink-0 place-items-center text-[#0866ff]">{icon}</span>
  if (name === 'mailchimp') return <span className="grid size-5 shrink-0 place-items-center rounded bg-[#ffe01b] text-[#241c15]">{icon}</span>
  return <span className="grid w-5 shrink-0 place-items-center">{icon}</span>
}
