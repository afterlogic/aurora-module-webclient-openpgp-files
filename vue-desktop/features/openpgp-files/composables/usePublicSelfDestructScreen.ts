import { computed, onMounted, reactive, ref, watch, type Ref } from 'vue'

import { showError } from '@/commons/composables/useReportPanel'
import { t } from '@/commons/i18n/i18n'
import { getStringSetting } from '@/commons/utils/settings'
import { openPgpStorage } from '@/commons/utils/storages/storages'
import { findOpenPgpKeysByEmails } from '@/features/openpgp/utils/findOpenPgpKeysByEmails'

import { EncryptionBasedOn } from '../config/enums'
import type { PublicFileData } from '../types/publicFileData'
import {
  decryptPublicArmoredData,
  formatPublicExpireDateMessage,
  showOpenPgpFilesDecryptError,
} from '../utils/openPgpFileProcessor'

export function usePublicSelfDestructScreen(publicFileData: Ref<PublicFileData | null | undefined>) {
  const enteredPassword = ref('')
  const isDecryptionAvailable = ref(false)
  const isDecrypting = ref(false)
  const isDecryptedSuccessfully = ref(false)
  const isShowNoKeyErrorMessage = ref(false)
  const message = ref('')

  const fileData = computed(() => publicFileData.value ?? null)
  const subject = computed(() => fileData.value?.subject ?? '')
  const encryptionMode = computed(() => fileData.value?.encryptionMode ?? '')
  const recipientEmail = computed(() => fileData.value?.recipientEmail ?? '')
  const encryptedData = computed(() => fileData.value?.data ?? '')
  const expireDateMessage = computed(() => {
    const formatted = formatPublicExpireDateMessage(fileData.value?.expireDate ?? null)

    return formatted ?? ''
  })
  const errorNoKeyMessage = computed(() =>
    t('OPENPGPFILESWEBCLIENT/ERROR_NO_KEY', {
      SYSNAME: getStringSetting('Core.ProductName', ''),
    }),
  )

  const passwordLabel = computed(() => {
    if (encryptionMode.value === EncryptionBasedOn.Key) {
      return t('OPENPGPFILESWEBCLIENT/LABEL_ENTER_PASSPHRASE', { KEY: recipientEmail.value })
    }

    if (encryptionMode.value === EncryptionBasedOn.Password) {
      return t('OPENPGPFILESWEBCLIENT/LABEL_ENTER_PASSWORD')
    }

    return ''
  })

  async function refreshDecryptionAvailability(): Promise<void> {
    const data = fileData.value

    if (!data || data.encryptionMode === '') {
      isDecryptionAvailable.value = false
      isShowNoKeyErrorMessage.value = false
      return
    }

    isDecryptionAvailable.value = true

    if (data.encryptionMode === EncryptionBasedOn.Key) {
      const keys = await openPgpStorage.getLocalKeys()
      const hasKey = findOpenPgpKeysByEmails(keys, [data.recipientEmail], false).length > 0

      isDecryptionAvailable.value = hasKey
      isShowNoKeyErrorMessage.value = !hasKey
    } else {
      isShowNoKeyErrorMessage.value = false
    }
  }

  async function onDecryptMessageClick(): Promise<void> {
    const data = fileData.value

    if (!data || isDecrypting.value) {
      return
    }

    if (data.encryptionMode === EncryptionBasedOn.Password && enteredPassword.value.trim() === '') {
      showError(t('OPENPGPFILESWEBCLIENT/ERROR_EMPTY_PASSWORD'))
      return
    }

    if (data.encryptionMode === '') {
      showError(t('OPENPGPFILESWEBCLIENT/ERROR_DECRYPT'))
      return
    }

    isDecrypting.value = true

    try {
      const result = await decryptPublicArmoredData({
        data: data.data,
        password: enteredPassword.value,
        encryptionMode: data.encryptionMode,
        recipientEmail: data.recipientEmail,
      })

      if (!result.result || result.userCanceled) {
        if (!result.userCanceled) {
          showOpenPgpFilesDecryptError(result)
        }

        return
      }

      if (result.hasVerifyError || result.notSigned) {
        showOpenPgpFilesDecryptError(result)
      }

      message.value = result.result
      isDecryptedSuccessfully.value = true
    } finally {
      isDecrypting.value = false
    }
  }

  watch(
    fileData,
    () => {
      enteredPassword.value = ''
      message.value = ''
      isDecryptedSuccessfully.value = false
      void refreshDecryptionAvailability()
    },
    { immediate: true },
  )

  onMounted(() => {
    document.title = t('OPENPGPFILESWEBCLIENT/HEADING_BROWSER_TAB')
  })

  return reactive({
    enteredPassword,
    isDecryptionAvailable,
    isDecrypting,
    isDecryptedSuccessfully,
    isShowNoKeyErrorMessage,
    message,
    subject,
    expireDateMessage,
    errorNoKeyMessage,
    passwordLabel,
    onDecryptMessageClick,
  })
}
