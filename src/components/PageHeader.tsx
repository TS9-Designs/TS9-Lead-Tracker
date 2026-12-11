import type { ReactNode } from 'react'

interface Props {
  /** The page's name, as it reads in the sidebar. */
  title: string
  /** Anything that belongs right beside the title, such as the month switcher on Leads. */
  children?: ReactNode
  /** Buttons and search, kept at the right on a computer and on their own line on a phone. */
  actions?: ReactNode
}

/** The top of every page: one title style, one spacing below it. */
export function PageHeader({ title, children, actions }: Props) {
  return (
    <header className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3">
      <h1 className="m-0 text-title font-semibold tracking-tight">{title}</h1>
      {children}
      {actions && <div className="flex w-full items-center gap-3 md:ml-auto md:w-auto">{actions}</div>}
    </header>
  )
}
