import { computed, onMounted, reactive, ref, watch } from 'vue'

import { useModalInstance } from '@/commons/composables/useModalInstance'
import { useSettingsStore } from '@/commons/store'
import { t } from '@/commons/i18n/i18n'
import { showError } from '@/commons/composables/useReportPanel'
import { resolvePublicAppUrl } from '@/commons/utils/resolvePublicAppUrl'
import type { ContactSuggestionItem } from '@/commons/utils/contactSuggestions'
import { useComposeRecipientSuggestions } from '@/features/mail-compose/composables/useComposeRecipientSuggestions'
import { parseMailAccounts } from '@/features/mail/utils/parseMailAccounts'
import type { FileFileItem } from '@/features/files/types/fileListItem'

import { EncryptionBasedOn } from '../config/enums'
import {
  isEncryptFileSigningAvailable,
  processFileEncryption,
} from '../utils/processFileEncryption'
import { getPublicLinkLifetimeOptions } from '../utils/publicLinkLifetimeOptions'
import { useOpenPgpShareEmail } from './useOpenPgpShareEmail'

export function useEncryptFilePopup(file: () => FileFileItem) {
  const { reject, resolve } = useModalInstance()
  const settingsStore = useSettingsStore()

  const recipientAutocomplete = ref('')
  const recipientAutocompleteItem = ref<ContactSuggestionItem | null>(null)
  const encryptionBasedMode = ref<string>(EncryptionBasedOn.Password)
  const keyBasedEncryptionDisabled = ref(true)
  const isEncrypting = ref(false)
  const isSuccessfullyEncrypted = ref(false)
  const encryptedFileLink = ref('')
  const encryptedFilePassword = ref('')
  const sign = ref(false)
  const isSigningAvailable = ref(false)
  const selectedLifetimeHrs = ref(0)
  const storedPassphrase = ref('')

  const allowLifetime = computed(
    () => settingsStore.openPgpFilesModuleSettings.enablePublicLinkLifetime,
  )
  const lifetimeOptions = computed(() => getPublicLinkLifetimeOptions())

  const mailAccounts = computed(() =>
    parseMailAccounts(settingsStore.get('Mail.Accounts') as unknown),
  )

  const recipientHintText = computed(() => {
    if (recipientAutocompleteItem.value?.hasKey) {
      return t('OPENPGPFILESWEBCLIENT/HINT_KEY_RECIPIENT')
    }

    if (recipientAutocomplete.value.trim() !== '') {
      return t('OPENPGPFILESWEBCLIENT/HINT_NO_KEY_RECIPIENT')
    }

    return t('OPENPGPFILESWEBCLIENT/HINT_ONLY_PASSWORD_BASED')
  })

  const encryptionModeHintText = computed(() => {
    if (encryptionBasedMode.value === EncryptionBasedOn.Password) {
      return t('OPENPGPFILESWEBCLIENT/HINT_PASSWORD_BASED_ENCRYPTION')
    }

    if (encryptionBasedMode.value === EncryptionBasedOn.Key) {
      return t('OPENPGPFILESWEBCLIENT/HINT_KEY_BASED_ENCRYPTION')
    }

    return ''
  })

  const signFileHintText = computed(() => {
    if (sign.value) {
      return t('OPENPGPFILESWEBCLIENT/HINT_SIGN_FILE')
    }

    if (encryptionBasedMode.value !== EncryptionBasedOn.Key) {
      return t('OPENPGPFILESWEBCLIENT/HINT_NOT_SIGN_FILE_REQUIRES_KEYBASED_ENCRYPTION')
    }

    if (!isSigningAvailable.value) {
      return t('OPENPGPFILESWEBCLIENT/HINT_NOT_SIGN_FILE_REQUIRES_PRIVATE_KEY')
    }

    return t('OPENPGPFILESWEBCLIENT/HINT_NOT_SIGN_FILE')
  })

  const cancelButtonLabel = computed(() =>
    isSuccessfullyEncrypted.value
      ? t('COREWEBCLIENT/ACTION_CLOSE')
      : t('COREWEBCLIENT/ACTION_CANCEL'),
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
      exceptEmails: file().ownerName !== '' ? [file().ownerName] : [],
    }),
  })

  const shareEmail = useOpenPgpShareEmail({
    item: file,
    publicLink: () => encryptedFileLink.value,
    password: () => encryptedFilePassword.value,
    onSent: () => {
      resolve()
    },
  })

  watch(recipientAutocompleteItem, (recipient) => {
    if (!recipient) {
      keyBasedEncryptionDisabled.value = true
      encryptionBasedMode.value = EncryptionBasedOn.Password
      sign.value = false
      return
    }

    if (recipient.hasKey) {
      keyBasedEncryptionDisabled.value = false
      return
    }

    keyBasedEncryptionDisabled.value = true
    encryptionBasedMode.value = EncryptionBasedOn.Password
    sign.value = false
  })

  watch(encryptionBasedMode, (mode) => {
    if (mode === EncryptionBasedOn.Key && isSigningAvailable.value) {
      sign.value = true
      return
    }

    sign.value = false
  })

  function onRecipientInput(): void {
    recipientAutocompleteItem.value = null
    scheduleSearch()
  }

  function selectRecipient(item: ContactSuggestionItem): void {
    recipientAutocompleteItem.value = item
    recipientAutocomplete.value = item.value
    closeSuggestions()
  }

  function close(): void {
    reject()
  }

  async function encrypt(): Promise<void> {
    if (isEncrypting.value) {
      return
    }

    isEncrypting.value = true

    try {
      const result = await processFileEncryption({
        file: file(),
        recipientEmail: recipientAutocompleteItem.value?.email ?? '',
        contactUuid: recipientAutocompleteItem.value?.uuid ?? '',
        isPasswordMode: encryptionBasedMode.value === EncryptionBasedOn.Password,
        sign: sign.value,
        lifetimeHrs: selectedLifetimeHrs.value,
        passphrase: storedPassphrase.value || undefined,
      })

      if (!result.result) {
        return
      }

      if (result.passphrase) {
        storedPassphrase.value = result.passphrase
      }

      encryptedFileLink.value = resolvePublicAppUrl(result.link)
      encryptedFilePassword.value = result.password
      isSuccessfullyEncrypted.value = true
    } catch {
      showError(t('OPENPGPFILESWEBCLIENT/ERROR_CREATE_PUBLIC_LINK'))
    } finally {
      isEncrypting.value = false
    }
  }

  onMounted(async () => {
    isSigningAvailable.value = await isEncryptFileSigningAvailable()
  })

  return reactive({
    recipientAutocomplete,
    recipientAutocompleteItem,
    encryptionBasedMode,
    keyBasedEncryptionDisabled,
    isEncrypting,
    isSuccessfullyEncrypted,
    encryptedFileLink,
    encryptedFilePassword,
    sign,
    isSigningAvailable,
    allowLifetime,
    lifetimeOptions,
    selectedLifetimeHrs,
    recipientHintText,
    encryptionModeHintText,
    signFileHintText,
    cancelButtonLabel,
    suggestions,
    isSuggestionsOpen,
    onRecipientInput,
    openIfNeeded,
    closeSuggestions,
    selectRecipient,
    encrypt,
    close,
    allowSendMessage: shareEmail.allowSendMessage,
    isSending: shareEmail.isSending,
    sendEmail: shareEmail.sendEmail,
    sendButtonText: computed(() =>
      recipientAutocompleteItem.value?.hasKey
        ? t('OPENPGPFILESWEBCLIENT/ACTION_SEND_ENCRYPTED_EMAIL')
        : t('OPENPGPFILESWEBCLIENT/ACTION_SEND_EMAIL'),
    ),
    hintUnderEncryptionInfo: computed(() => {
      if (!isSuccessfullyEncrypted.value) {
        return ''
      }

      if (recipientAutocompleteItem.value?.hasKey) {
        if (encryptionBasedMode.value === EncryptionBasedOn.Password) {
          return t('OPENPGPFILESWEBCLIENT/HINT_STORE_PASSWORD')
        }

        const userName =
          recipientAutocompleteItem.value.name || recipientAutocompleteItem.value.email

        return sign.value
          ? t('OPENPGPFILESWEBCLIENT/HINT_ENCRYPTED_SIGNED_EMAIL', { USER: userName })
          : t('OPENPGPFILESWEBCLIENT/HINT_ENCRYPTED_EMAIL', { USER: userName })
      }

      return t('OPENPGPFILESWEBCLIENT/HINT_EMAIL')
    }),
  })
}
