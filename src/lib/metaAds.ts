export interface AdPeriod {
  spend: number
  leads: number
  reach: number
}

export type MetaAdsSummary =
  | { configured: false }
  | { configured: true; month: AdPeriod; allTime: AdPeriod }
