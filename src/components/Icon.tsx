const PATHS = {
  home: 'M4 11l8-7 8 7v9H4z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l4 2',
  money: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  ad: 'M4 10v4l12 5V5L4 10zM8 15v5h3',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  sms: 'M4 5h16v11H10l-5 4v-4H4z',
  share: 'M9.7 10.7l4.6-3.4M9.7 13.3l4.6 3.4M7 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
} as const

export type IconName = keyof typeof PATHS

/** Each platform's own color, so people can tell at a glance where something comes from. */
export const BRAND = {
  ts9: { background: '#d5a80f', color: '#0f172a' },
  mailchimp: { background: '#ffe01b', color: '#241c15' },
  meta: { background: '#0866ff', color: '#ffffff' },
  social: { background: 'linear-gradient(45deg, #f58529, #dd2a7b 55%, #8134af)', color: '#ffffff' },
  cal: { background: '#111111', color: '#ffffff' },
} as const

export type Brand = keyof typeof BRAND

export function Badge({ name, brand, size = 'sm' }: { name: IconName; brand: Brand; size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'lg' ? 'size-12 rounded-[14px]' : size === 'md' ? 'size-8 rounded-lg' : 'size-6 rounded-md'
  return (
    <span className={`grid shrink-0 place-items-center ${box}`} style={BRAND[brand]}>
      <Icon name={name} size={size === 'lg' ? 22 : size === 'md' ? 16 : 14} />
    </span>
  )
}

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
