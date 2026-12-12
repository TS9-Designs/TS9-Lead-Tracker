export interface AdPeriod {
  spend: number
  leads: number
  reach: number
}

export type MetaAdsSummary =
  | { configured: false }
  // previous: the same days of last month, to compare this month with.
  // week: the last 7 full days; lastWeek: the 7 days before those.
  | { configured: true; month: AdPeriod; previous: AdPeriod; allTime: AdPeriod; week: AdPeriod; lastWeek: AdPeriod }
