import { useMutation } from '@tanstack/vue-query'

import { getAjax } from '@/api/ajax'
import { isFailedApiResult, shouldDisplayApiError } from '@/api/processApiResponse'
import { showErrorByCode } from '@/commons/utils/apiErrors'

import type { EncryptionBasedOnValue } from '../config/enums'

export interface CreateSelfDestructPublicLinkParams {
  Subject: string
  Data: string
  RecipientEmail: string
  PgpEncryptionMode: EncryptionBasedOnValue
  LifetimeHrs: number
}

export interface CreateSelfDestructPublicLinkResult {
  link: string
}

function parseCreateSelfDestructPublicLinkResult(
  result: unknown,
): CreateSelfDestructPublicLinkResult {
  if (!result || typeof result !== 'object' || !('link' in result)) {
    throw new Error('CreateSelfDestrucPublicLink returned invalid result')
  }

  return result as CreateSelfDestructPublicLinkResult
}

export function useCreateSelfDestructPublicLinkMutation() {
  return useMutation({
    mutationFn: async (params: CreateSelfDestructPublicLinkParams) => {
      const response = await getAjax().post({
        module: 'OpenPgpFilesWebclient',
        method: 'CreateSelfDestrucPublicLink',
        parameters: params,
      })

      if (isFailedApiResult(response.Result)) {
        if (shouldDisplayApiError(response.ErrorCode)) {
          showErrorByCode(response)
        }

        throw new Error('CreateSelfDestrucPublicLink API request failed')
      }

      return parseCreateSelfDestructPublicLinkResult(response.Result)
    },
  })
}
