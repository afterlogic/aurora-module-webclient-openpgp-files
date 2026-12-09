import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { showError } from '@/commons/composables/useReportPanel'
import { t } from '@/commons/i18n/i18n'
import { useSettingsStore } from '@/commons/store'
import type { ContactSuggestionItem } from '@/commons/utils/contactSuggestions'
import { useComposeRecipientSuggestions } from '@/features/mail-compose/composables/useComposeRecipientSuggestions'
import { composeMessageWithData } from '@/features/mail-compose/utils/composePublicApi'
import { parseMailAccounts } from '@/features/mail/utils/parseMailAccounts'
import { useOpenPgp } from '@/features/openpgp/composables/useOpenPgp'
import type { FileFileItem, FileFolderItem } from '@/features/files/types/fileListItem'
import { getFileItemApiName } from '@/features/files/utils/getFileItemApiName'

function replaceBreaks(text: string): string {
  return text.replace(/%BR%/g, '\r\n')
}

export function useOpenPgpShareEmail(options: {
  item: () => FileFileItem | FileFolderItem
  publicLink: () => string
  password: () => string
  onSent: () => void
}) {
  const router = useRouter()
  const settingsStore = useSettingsStore()
  const { encryptMessageForRecipient, hasPrivateKey } = useOpenPgp()

  const recipientAutocomplete = ref('')
  const recipientAutocompleteItem = ref<ContactSuggestionItem | null>(null)
  const sign = ref(false)
  const isSending = ref(false)
  const isPrivateKeyAvailable = ref(false)

  const mailAccounts = computed(() =>
    parseMailAccounts(settingsStore.get('Mail.Accounts') as unknown),
  )

  const allowSendMessage = computed(() => mailAccounts.value.length > 0)

  const currentUserEmail = computed(() => mailAccounts.value[0]?.Email ?? '')

  const isEmailEncryptionAvailable = computed(() => {
    const recipient = recipientAutocompleteItem.value

    return Boolean(recipient?.hasKey && options.password() !== '')
  })

  const isSigningAvailable = computed(
    () =>
      isPrivateKeyAvailable.value &&
      isEmailEncryptionAvailable.value &&
      recipientAutocompleteItem.value != null,
  )

  const sendLinkHintText = computed(() => {
    const recipient = recipientAutocompleteItem.value

    if (!recipient) {
      return '&nbsp;<br>&nbsp;'
    }

    if (recipient.hasKey) {
      if (options.password() !== '') {
        if (isSigningAvailable.value && sign.value) {
          return t('OPENPGPFILESWEBCLIENT/HINT_SEND_LINK_AND_PASSWORD_SIGNED')
        }

        return t('OPENPGPFILESWEBCLIENT/HINT_SEND_LINK_AND_PASSWORD')
      }

      return t('OPENPGPFILESWEBCLIENT/HINT_SEND_LINK')
    }

    if (options.password() !== '') {
      return t('OPENPGPFILESWEBCLIENT/HINT_SEND_DIFFERENT_CHANNEL')
    }

    return t('OPENPGPFILESWEBCLIENT/HINT_SEND_LINK')
  })

  const signEmailHintText = computed(() =>
    sign.value
      ? t('OPENPGPFILESWEBCLIENT/HINT_SIGN_EMAIL')
      : t('OPENPGPFILESWEBCLIENT/HINT_NOT_SIGN_EMAIL'),
  )

  const {
    suggestions,
    isOpen: isSuggestionsOpen,
    scheduleSearch,
    openIfNeeded,
    close: closeSuggestions,
  } = useComposeRecipientSuggestions({
    getSearchTerm: () => recipientAutocomplete.value,
    getParameters: () => ({
      storage: 'all',
      addContactGroups: false,
      addUserGroups: false,
      withoutEmptyEmails: true,
      exceptEmails: options.item().ownerName !== '' ? [options.item().ownerName] : [],
    }),
  })

  watch(recipientAutocompleteItem, (recipient) => {
    if (!recipient) {
      sign.value = false
      return
    }

    if (recipient.hasKey && options.password() !== '' && isPrivateKeyAvailable.value) {
      sign.value = true
      return
    }

    sign.value = false
  })

  onMounted(() => {
    void (async () => {
      const email = currentUserEmail.value

      if (email === '') {
        isPrivateKeyAvailable.value = false
        return
      }

      isPrivateKeyAvailable.value = await hasPrivateKey(email)
    })()
  })

  watch(sign, (isSigned) => {
    if (!recipientAutocompleteItem.value || options.password() === '') {
      return
    }

    if (isSigned) {
      return
    }
  })

  function selectRecipient(item: ContactSuggestionItem): void {
    recipientAutocompleteItem.value = item
    recipientAutocomplete.value = item.value
    closeSuggestions()
  }

  function clearRecipient(): void {
    recipientAutocompleteItem.value = null
  }

  async function sendEmail(): Promise<void> {
    const recipient = recipientAutocompleteItem.value

    if (!recipient || isSending.value) {
      return
    }

    isSending.value = true

    try {
      const subject = t('OPENPGPFILESWEBCLIENT/PUBLIC_LINK_MESSAGE_SUBJECT', {
        FILENAME: getFileItemApiName(options.item()),
      })

      if (recipient.hasKey && isEmailEncryptionAvailable.value) {
        const body = options.password()
          ? replaceBreaks(
              t('OPENPGPFILESWEBCLIENT/ENCRYPTED_LINK_MESSAGE_BODY_WITH_PASSWORD', {
                URL: options.publicLink(),
                BR: '%BR%',
                PASSWORD: options.password(),
              }),
            )
          : replaceBreaks(
              t('OPENPGPFILESWEBCLIENT/ENCRYPTED_LINK_MESSAGE_BODY', {
                URL: options.publicLink(),
                BR: '%BR%',
              }),
            )

        const encryptResult = await encryptMessageForRecipient({
          body,
          recipientEmail: recipient.email,
          contactUuid: recipient.uuid,
          fromEmail: currentUserEmail.value,
          sign: sign.value,
        })

        if (!encryptResult.result) {
          if (!encryptResult.userCanceled) {
            showError(t('OPENPGPFILESWEBCLIENT/ERROR_ENCRYPT'))
          }

          return
        }

        const sent = await composeMessageWithData(router, {
          to: recipient.value,
          subject,
          body: encryptResult.result,
          isHtml: false,
        })

        if (sent) {
          options.onSent()
        }

        return
      }

      const body = t('OPENPGPFILESWEBCLIENT/LINK_MESSAGE_BODY', {
        URL: options.publicLink(),
      })

      const sent = await composeMessageWithData(router, {
        to: recipient.value,
        subject,
        body,
        isHtml: true,
      })

      if (sent) {
        options.onSent()
      }
    } finally {
      isSending.value = false
    }
  }

  return {
    recipientAutocomplete,
    recipientAutocompleteItem,
    sign,
    isSending,
    allowSendMessage,
    isEmailEncryptionAvailable,
    isSigningAvailable,
    sendLinkHintText,
    signEmailHintText,
    suggestions,
    isSuggestionsOpen,
    scheduleSearch,
    openIfNeeded,
    closeSuggestions,
    selectRecipient,
    clearRecipient,
    sendEmail,
  }
}
