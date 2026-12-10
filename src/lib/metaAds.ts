export interface AdPeriod {
  spend: number
  leads: number
  reach: number
}

export type MetaAdsSummary =
  | { configured: false }
  // previous: the same days of last month, to compare this month with.
  | { configured: true; month: AdPeriod; previous: AdPeriod; allTime: AdPeriod }
