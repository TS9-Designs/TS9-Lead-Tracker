export interface MailchimpCampaign {
  subject: string
  sentAt: string
  recipients: number
  /** 0 to 1 */
  openRate: number | null
  clickRate: number | null
}

export type MailchimpSummary =
  | { configured: false }
  | { configured: true; contacts: number; emailSubscribers: number; campaigns: MailchimpCampaign[] }
