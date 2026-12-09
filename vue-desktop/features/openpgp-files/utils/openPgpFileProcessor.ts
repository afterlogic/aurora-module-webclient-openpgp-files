import { showError } from '@/commons/composables/useReportPanel'
import { t } from '@/commons/i18n/i18n'
import { resolveWebclientActionUrl } from '@/commons/utils/resolveWebclientActionUrl'
import { openPgpStorage } from '@/commons/utils/storages/storages'
import { useOpenPgp } from '@/features/openpgp/composables/useOpenPgp'
import { findOpenPgpKeysByEmails } from '@/features/openpgp/utils/findOpenPgpKeysByEmails'
import type { OpenPgpOperationResult } from '@/features/openpgp/types/openPgp'
import { hexStringToArray } from '@/features/paranoid-encryption/utils/hex'
import { jscryptoKey } from '@/features/paranoid-encryption/utils/jscryptoKey'

import { EncryptionBasedOn } from '../config/enums'
import type { EncryptionBasedOnValue } from '../config/enums'

async function readDecryptedData(
  data: string | ReadableStream<Uint8Array>,
): Promise<string> {
  if (typeof data === 'string') {
    return data
  }

  const openpgp = await import('openpgp')

  return openpgp.stream.readToEnd(data)
}

export function showOpenPgpFilesDecryptError(
  result: OpenPgpOperationResult,
  fallbackKey = 'OPENPGPFILESWEBCLIENT/ERROR_DECRYPT',
): void {
  if (result.userCanceled) {
    return
  }

  if (result.errorMessage) {
    showError(result.errorMessage)
    return
  }

  showError(t(fallbackKey))
}

export async function decryptPublicArmoredData(options: {
  data: string
  password: string
  encryptionMode: EncryptionBasedOnValue
  recipientEmail: string
}): Promise<OpenPgpOperationResult> {
  const openpgp = await import('openpgp')
  const { getEncryptionKeyFromArmoredMessage, decryptAndVerifyMessage } = useOpenPgp()
  const isPasswordBased = options.encryptionMode === EncryptionBasedOn.Password

  try {
    const message = await openpgp.message.readArmored(options.data)
    const decryptOptions: Record<string, unknown> = {
      message,
    }

    if (isPasswordBased) {
      decryptOptions.passwords = [options.password]
    } else {
      const keys = await openPgpStorage.getLocalKeys()
      const privateKeys = findOpenPgpKeysByEmails(keys, [options.recipientEmail], false)

      if (privateKeys.length === 0) {
        return { result: null, errorMessage: t('OPENPGPFILESWEBCLIENT/ERROR_NO_PRIVATE_KEY_FOUND_FOR_DECRYPT') }
      }

      const encryptionKey = await getEncryptionKeyFromArmoredMessage(options.data)

      if (!encryptionKey) {
        return { result: null, errorMessage: t('OPENPGPFILESWEBCLIENT/ERROR_DECRYPT') }
      }

      const { decryptAndVerifyMessage } = useOpenPgp()

      return decryptAndVerifyMessage({
        data: options.data,
        encryptionKey,
        fromEmail: options.recipientEmail,
        passphrase: options.password,
      })
    }

    const decryptedMessage = await openpgp.decrypt(decryptOptions)
    const result = await readDecryptedData(decryptedMessage.data)

    return { result }
  } catch {
    return {
      result: null,
      errorMessage: isPasswordBased
        ? t('OPENPGPFILESWEBCLIENT/ERROR_PASSWORD_DECRYPT')
        : t('OPENPGPFILESWEBCLIENT/ERROR_DECRYPT'),
    }
  }
}

async function decryptParanoidKey(options: {
  paranoidKeyPublic: string
  password: string
  encryptionMode: EncryptionBasedOnValue
  recipientEmail: string
}): Promise<OpenPgpOperationResult> {
  return decryptPublicArmoredData({
    data: options.paranoidKeyPublic,
    password: options.password,
    encryptionMode: options.encryptionMode,
    recipientEmail: options.recipientEmail,
  })
}

async function decryptAsSingleChunk(
  blob: Blob,
  keyData: string,
  initializationVector: string,
): Promise<Uint8Array | null> {
  const key = await jscryptoKey.getKeyFromString(keyData)

  if (!key) {
    return null
  }

  const encryptedData = await new Response(blob).arrayBuffer()
  const decryptedBuffer = await crypto.subtle.decrypt(
    {
      name: 'AES-CBC',
      iv: new Uint8Array(hexStringToArray(initializationVector)),
    },
    key,
    encryptedData,
  )

  return new Uint8Array(decryptedBuffer)
}

async function getFileContentByUrl(downloadUrl: string): Promise<Blob | false> {
  const response = await fetch(resolveWebclientActionUrl(downloadUrl))

  if (!response.ok) {
    return false
  }

  return response.blob()
}

function saveBlob(blob: Blob, fileName: string): void {
  const navigatorWithMsSave = window.navigator as Navigator & {
    msSaveOrOpenBlob?: (blob: Blob, fileName: string) => void
  }

  if (navigatorWithMsSave.msSaveOrOpenBlob) {
    navigatorWithMsSave.msSaveOrOpenBlob(blob, fileName)
    return
  }

  const blobUrl = window.URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = blobUrl
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  window.URL.revokeObjectURL(blobUrl)
  link.remove()
}

export async function decryptPublicEncryptedFile(options: {
  fileName: string
  downloadUrl: string
  recipientEmail: string
  password: string
  encryptionMode: EncryptionBasedOnValue
  paranoidKeyPublic: string
  initializationVector: string
}): Promise<boolean> {
  const blob = await getFileContentByUrl(options.downloadUrl)

  if (!(blob instanceof Blob)) {
    showError(t('OPENPGPFILESWEBCLIENT/ERROR_ON_DOWNLOAD'))
    return false
  }

  const keyResult = await decryptParanoidKey({
    paranoidKeyPublic: options.paranoidKeyPublic,
    password: options.password,
    encryptionMode: options.encryptionMode,
    recipientEmail: options.recipientEmail,
  })

  if (!keyResult.result || typeof keyResult.result !== 'string') {
    showOpenPgpFilesDecryptError(keyResult)
    return false
  }

  if (keyResult.hasVerifyError) {
    showError(t('OPENPGPFILESWEBCLIENT/ERROR_SIGNATURE_NOT_VERIFIED'))
  } else if (keyResult.notSigned) {
    // Legacy shows report on valid foreign signatures; skip for public flow.
  }

  const decryptedData = await decryptAsSingleChunk(
    blob,
    keyResult.result,
    options.initializationVector,
  )

  if (!decryptedData) {
    showError(t('OPENPGPFILESWEBCLIENT/ERROR_ON_DOWNLOAD'))
    return false
  }

  saveBlob(
    new Blob([decryptedData.slice().buffer], {
      type: 'application/octet-stream',
    }),
    options.fileName,
  )

  return true
}

export async function processPublicFileDecryption(options: {
  fileName: string
  downloadUrl: string
  recipientEmail: string
  password: string
  encryptionMode: EncryptionBasedOnValue
  paranoidKeyPublic: string
  initializationVector: string
}): Promise<void> {
  await decryptPublicEncryptedFile(options)
}

export function formatPublicExpireDateMessage(expireDate: number | null): string | null {
  if (expireDate == null || expireDate <= 0) {
    return null
  }

  const formatted = new Date(expireDate * 1000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ')

  return t('OPENPGPFILESWEBCLIENT/HINT_MESSAGE_LIFETIME', { DATETIME: formatted })
}
