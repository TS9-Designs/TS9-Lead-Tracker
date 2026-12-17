export interface MailchimpCampaign {
  subject: string
  sentAt: string
  recipients: number
  /** 0 to 1 */
  openRate: number | null
  clickRate: number | null
}

/** One SMS campaign that went out, and how many people it went to. */
export interface TextSend {
  sentAt: string
  texts: number
}

export type MailchimpSummary =
  | { configured: false }
  | {
      configured: true
      contacts: number
      emailSubscribers: number
      campaigns: MailchimpCampaign[]
      /** SMS campaigns from the last few months, newest first. Null when the account's texts can't be read. */
      texts?: TextSend[] | null
    }
