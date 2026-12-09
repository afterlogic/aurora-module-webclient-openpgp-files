import type { EncryptionBasedOnValue } from '../config/enums'

export interface PublicFileData {
  isExpired: boolean
  hash: string
  url: string
  name: string
  size: string
  fileType: string
  encryptionMode: EncryptionBasedOnValue | ''
  recipientEmail: string
  isSecuredLink: boolean
  isUrlFile: boolean
  paranoidKeyPublic: string
  initializationVector: string
  expireDate: number | null
  subject: string
  data: string
  isSelfDestruct: boolean
}
