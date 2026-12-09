export const EncryptionBasedOn = {
  Password: 'password',
  Key: 'key',
} as const

export type EncryptionBasedOnValue =
  (typeof EncryptionBasedOn)[keyof typeof EncryptionBasedOn]
