/** The pages, each with its own address. An open lead sits on top of any page as ?lead=<id>. */
export type Route =
  | { page: 'home' }
  | { page: 'leads'; month: string | null }
  | { page: 'months' }
  | { page: 'activity' }
  | { page: 'bonus' }
  | { page: 'replies' }
  | { page: 'website' }
  | { page: 'competitors' }
  | { page: 'profile' }
  | { page: 'settings' }

export type Page = Route['page']

const MONTH = /^\d{4}-\d{2}$/

export function parse(pathname: string): Route {
  const [, first = '', second = ''] = pathname.split('/')
  switch (first) {
    case 'leads':
      return { page: 'leads', month: MONTH.test(second) ? second : null }
    case 'months':
    case 'activity':
    case 'bonus':
    case 'replies':
    case 'website':
    case 'competitors':
    case 'profile':
    case 'settings':
      return { page: first }
    default:
      return { page: 'home' }
  }
}

export const pathFor = (page: Page, month?: string) =>
  page === 'home' ? '/' : page === 'leads' && month ? `/leads/${month}` : `/${page}`
