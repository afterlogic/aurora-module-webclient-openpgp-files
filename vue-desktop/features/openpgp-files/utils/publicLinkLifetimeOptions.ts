import { t } from '@/commons/i18n/i18n'

export interface PublicLinkLifetimeOption {
  label: string
  value: number
}

export function getPublicLinkLifetimeOptions(): PublicLinkLifetimeOption[] {
  return [
    {
      label: t('OPENPGPFILESWEBCLIENT/OPTION_LIFE_TIME_ETERNAL'),
      value: 0,
    },
    {
      label: `24 ${t('OPENPGPFILESWEBCLIENT/OPTION_LIFE_TIME_HOURS')}`,
      value: 24,
    },
    {
      label: `72 ${t('OPENPGPFILESWEBCLIENT/OPTION_LIFE_TIME_HOURS')}`,
      value: 72,
    },
    {
      label: `7 ${t('OPENPGPFILESWEBCLIENT/OPTION_LIFE_TIME_DAYS')}`,
      value: 7 * 24,
    },
  ]
}
