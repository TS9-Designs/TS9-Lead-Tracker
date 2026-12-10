import type { IconName } from './Icon'

// These open the platform itself; their numbers are on the dashboard.
export const MARKETING: { label: string; icon: IconName; href: string }[] = [
  { label: 'Meta ads', icon: 'meta', href: 'https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=1338333016882673' },
  { label: 'Email', icon: 'mailchimp', href: 'https://us22.admin.mailchimp.com/campaigns/' },
  { label: 'Texts', icon: 'sms', href: 'https://us22.admin.mailchimp.com/sms/' },
]
