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

/** An email or text set to go out later. */
export interface ScheduledSend {
  name: string
  sendAt: string
  /** People it will go to. */
  recipients: number
}

/** When a scheduled send goes out, as "Fri, Dec 20, 9:00 AM". */
export const sendTime = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export type MailchimpSummary =
  | { configured: false }
  | {
      configured: true
      contacts: number
      emailSubscribers: number
      campaigns: MailchimpCampaign[]
      /** SMS campaigns from the last few months, newest first. Null when the account's texts can't be read. */
      texts?: TextSend[] | null
      /** Emails and texts set to go out, soonest first. */
      scheduledEmails?: ScheduledSend[]
      scheduledTexts?: ScheduledSend[]
    }
