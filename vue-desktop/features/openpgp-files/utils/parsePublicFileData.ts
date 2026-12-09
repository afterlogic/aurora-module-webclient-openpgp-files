import { getFileExtension } from '@/features/files/utils/getFileExtension'

import { EncryptionBasedOn } from '../config/enums'
import type { EncryptionBasedOnValue } from '../config/enums'
import type { PublicFileData } from '../types/publicFileData'

function readString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function readBool(value: unknown): boolean {
  return value === true || value === 'true' || value === 'True' || value === 1 || value === '1'
}

function readExpireDate(value: unknown): number | null {
  if (typeof value === 'number' && value > 0) {
    return value
  }

  if (typeof value === 'string' && value !== '') {
    const parsed = Number(value)

    return Number.isNaN(parsed) || parsed <= 0 ? null : parsed
  }

  return null
}

function readEncryptionMode(value: unknown): EncryptionBasedOnValue | '' {
  if (value === EncryptionBasedOn.Password || value === EncryptionBasedOn.Key) {
    return value
  }

  return ''
}

export function parsePublicFileDataFromBootstrap(raw: unknown): PublicFileData | null {
  if (!raw || typeof raw !== 'object') {
    return null
  }

  const record = raw as Record<string, unknown>
  const hash = readString(record.Hash)

  if (hash === '') {
    return null
  }

  const subject = readString(record.Subject)
  const data = readString(record.Data)
  const isSelfDestruct = subject !== '' && data !== ''
  const name = isSelfDestruct ? '' : readString(record.Name)

  return {
    isExpired: false,
    hash,
    url: readString(record.Url),
    name,
    size: readString(record.Size),
    fileType: name !== '' ? getFileExtension(name) : '',
    encryptionMode: readEncryptionMode(record.PgpEncryptionMode),
    recipientEmail: readString(
      isSelfDestruct ? record.RecipientEmail : record.PgpEncryptionRecipientEmail,
    ),
    isSecuredLink: readBool(record.IsSecuredLink),
    isUrlFile: readBool(record.IsUrlFile),
    paranoidKeyPublic: readString(record.ParanoidKeyPublic),
    initializationVector: readString(record.InitializationVector),
    expireDate: readExpireDate(record.ExpireDate),
    subject,
    data,
    isSelfDestruct,
  }
}

export function parsePublicFileDataFromApi(result: unknown): PublicFileData | null {
  if (!result || typeof result !== 'object') {
    return null
  }

  const record = result as Record<string, unknown>

  if (readBool(record.IsExpired)) {
    return {
      isExpired: true,
      hash: '',
      url: '',
      name: '',
      size: '',
      fileType: '',
      encryptionMode: '',
      recipientEmail: '',
      isSecuredLink: false,
      isUrlFile: false,
      paranoidKeyPublic: '',
      initializationVector: '',
      expireDate: null,
      subject: '',
      data: '',
      isSelfDestruct: false,
    }
  }

  return parsePublicFileDataFromBootstrap(result)
}
