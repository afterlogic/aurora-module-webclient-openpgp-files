import { showError } from '@/commons/composables/useReportPanel'
import { t } from '@/commons/i18n/i18n'
import { getUserPublicId } from '@/commons/utils/user'
import { useOpenPgp } from '@/features/openpgp/composables/useOpenPgp'
import { generateOpenPgpPassword } from '@/features/openpgp/utils/generateOpenPgpPassword'
import type { FileFileItem } from '@/features/files/types/fileListItem'
import { getFileItemApiName } from '@/features/files/utils/getFileItemApiName'
import { postFilesMethod } from '@/features/files/utils/filesApi'

import { getAjax } from '@/api/ajax'
import { isFailedApiResult, shouldDisplayApiError } from '@/api/processApiResponse'
import { showErrorByCode } from '@/commons/utils/apiErrors'

import { EncryptionBasedOn, type EncryptionBasedOnValue } from '../config/enums'

export interface ProcessFileEncryptionResult {
  result: boolean
  link: string
  password: string
  passphrase?: string
}

async function updateParanoidKeyPublic(
  file: FileFileItem,
  paranoidKeyPublic: string,
): Promise<boolean> {
  const updated = await postFilesMethod('UpdateExtendedProps', {
    Type: file.storageType,
    Path: file.path,
    Name: getFileItemApiName(file),
    ExtendedProps: {
      ParanoidKeyPublic: paranoidKeyPublic,
    },
  })

  return updated === true || updated === 1
}

export async function processFileEncryption(options: {
  file: FileFileItem
  recipientEmail: string
  contactUuid: string
  isPasswordMode: boolean
  sign: boolean
  lifetimeHrs: number
  passphrase?: string
}): Promise<ProcessFileEncryptionResult> {
  const encryptedParanoidKey = options.file.paranoidKey

  if (encryptedParanoidKey === '') {
    showError(t('OPENPGPFILESWEBCLIENT/ERROR_READING_KEY'))
    return { result: false, link: '', password: '' }
  }

  const {
    decryptAndVerifyMessage,
    getEncryptionKeyFromArmoredMessage,
    encryptSign,
  } = useOpenPgp()

  const encryptionKey = await getEncryptionKeyFromArmoredMessage(encryptedParanoidKey)

  if (!encryptionKey) {
    showError(t('OPENPGPFILESWEBCLIENT/ERROR_DECRYPT'))
    return { result: false, link: '', password: '' }
  }

  const keyDecryptResult = await decryptAndVerifyMessage({
    data: encryptedParanoidKey,
    encryptionKey,
    fromEmail: getUserPublicId(),
    passphrase: options.passphrase,
  })

  if (keyDecryptResult.userCanceled) {
    return { result: false, link: '', password: '' }
  }

  if (typeof keyDecryptResult.result !== 'string' || keyDecryptResult.result === '') {
    showError(
      keyDecryptResult.errorMessage ?? t('OPENPGPFILESWEBCLIENT/ERROR_DECRYPT'),
    )
    return { result: false, link: '', password: '' }
  }

  const resolvedPassphrase = keyDecryptResult.passphrase ?? options.passphrase
  const encryptionMode: EncryptionBasedOnValue = options.isPasswordMode
    ? EncryptionBasedOn.Password
    : EncryptionBasedOn.Key

  let encryptedKeyArmored = ''
  let linkPassword = ''

  if (options.isPasswordMode) {
    const password = generateOpenPgpPassword()
    const openpgp = await import('openpgp')
    const encrypted = await openpgp.encrypt({
      message: openpgp.message.fromText(keyDecryptResult.result),
      passwords: [password],
    })

    encryptedKeyArmored = encrypted.data as string
    linkPassword = password
  } else {
    const encryptResult = await encryptSign({
      encrypt: true,
      sign: options.sign,
      data: keyDecryptResult.result,
      fromEmail: getUserPublicId(),
      principalEmails: [options.recipientEmail],
      contactUuids: options.contactUuid !== '' ? [options.contactUuid] : [],
      passphrase: resolvedPassphrase,
    })

    if (
      !encryptResult.result ||
      typeof encryptResult.result !== 'string' ||
      encryptResult.errorMessage
    ) {
      showError(encryptResult.errorMessage ?? t('OPENPGPFILESWEBCLIENT/ERROR_DECRYPT'))
      return { result: false, link: '', password: '' }
    }

    encryptedKeyArmored = encryptResult.result
    linkPassword = generateOpenPgpPassword()
  }

  const updated = await updateParanoidKeyPublic(options.file, encryptedKeyArmored)

  if (!updated) {
    showError(t('OPENPGPFILESWEBCLIENT/ERROR_UPDATING_KEY'))
    return { result: false, link: '', password: '' }
  }

  const requestParams: Record<string, unknown> = {
    Type: options.file.storageType,
    Path: options.file.path,
    Name: getFileItemApiName(options.file),
    Size: options.file.size,
    IsFolder: false,
    RecipientEmail: options.recipientEmail,
    PgpEncryptionMode: encryptionMode,
    LifetimeHrs: options.lifetimeHrs,
  }

  if (encryptionMode === EncryptionBasedOn.Password) {
    requestParams.Password = linkPassword
  }

  const response = await getAjax().post({
    module: 'OpenPgpFilesWebclient',
    method: 'CreatePublicLink',
    parameters: requestParams,
  })

  if (isFailedApiResult(response.Result)) {
    if (shouldDisplayApiError(response.ErrorCode)) {
      showErrorByCode(response)
    }

    showError(t('OPENPGPFILESWEBCLIENT/ERROR_CREATE_PUBLIC_LINK'))
    return { result: false, link: '', password: '' }
  }

  const linkRecord =
    response.Result && typeof response.Result === 'object'
      ? (response.Result as Record<string, unknown>)
      : null
  const link = typeof linkRecord?.link === 'string' ? linkRecord.link : ''

  if (link === '') {
    showError(t('OPENPGPFILESWEBCLIENT/ERROR_CREATE_PUBLIC_LINK'))
    return { result: false, link: '', password: '' }
  }

  const apiPassword =
    typeof linkRecord?.password === 'string' ? linkRecord.password : ''
  const password =
    encryptionMode === EncryptionBasedOn.Password ? linkPassword : apiPassword

  return {
    result: true,
    link,
    password,
    passphrase: resolvedPassphrase,
  }
}

export async function isEncryptFileSigningAvailable(): Promise<boolean> {
  return useOpenPgp().hasPrivateKey(getUserPublicId())
}
