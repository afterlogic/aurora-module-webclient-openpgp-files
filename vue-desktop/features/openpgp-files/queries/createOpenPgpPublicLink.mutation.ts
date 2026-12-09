import { useMutation } from '@tanstack/vue-query'

import { getAjax } from '@/api/ajax'
import { isFailedApiResult, shouldDisplayApiError } from '@/api/processApiResponse'
import { showErrorByCode } from '@/commons/utils/apiErrors'
import { generateOpenPgpPassword } from '@/features/openpgp/utils/generateOpenPgpPassword'

import type { EncryptionBasedOnValue } from '../config/enums'

export interface CreateOpenPgpPublicLinkParams {
  Type: string
  Path: string
  Name: string
  Size: number
  IsFolder: boolean
  encryptLink: boolean
  recipientEmail?: string
  pgpEncryptionMode?: EncryptionBasedOnValue | ''
  lifetimeHrs: number
}

export interface CreateOpenPgpPublicLinkResult {
  link: string
  password: string
}

function parseCreateOpenPgpPublicLinkResult(
  result: unknown,
  fallbackPassword: string,
): CreateOpenPgpPublicLinkResult {
  if (!result || typeof result !== 'object' || !('link' in result)) {
    throw new Error('CreatePublicLink returned invalid result')
  }

  const record = result as Record<string, unknown>

  return {
    link: typeof record.link === 'string' ? record.link : '',
    password:
      typeof record.password === 'string' && record.password !== ''
        ? record.password
        : fallbackPassword,
  }
}

export function useCreateOpenPgpPublicLinkMutation() {
  return useMutation({
    mutationFn: async (params: CreateOpenPgpPublicLinkParams) => {
      const password = params.encryptLink ? generateOpenPgpPassword() : ''
      const requestParams: Record<string, unknown> = {
        Type: params.Type,
        Path: params.Path,
        Name: params.Name,
        Size: params.Size,
        IsFolder: params.IsFolder,
        RecipientEmail: params.recipientEmail ?? '',
        PgpEncryptionMode: params.pgpEncryptionMode ?? '',
        LifetimeHrs: params.lifetimeHrs,
      }

      if (params.encryptLink) {
        requestParams.Password = password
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

        throw new Error('CreatePublicLink API request failed')
      }

      return parseCreateOpenPgpPublicLinkResult(response.Result, password)
    },
  })
}
