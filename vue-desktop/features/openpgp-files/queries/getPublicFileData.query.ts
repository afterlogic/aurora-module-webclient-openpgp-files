import { useQuery } from '@tanstack/vue-query'
import { computed, type MaybeRefOrGetter, toValue } from 'vue'

import { getAjax } from '@/api/ajax'
import { isFailedApiResult } from '@/api/processApiResponse'
import {
  FILE_NOT_FOUND_ERROR_CODE,
  PublicLinkRequestError,
} from '@/features/files/config/publicLinkErrors'

import type { PublicFileData } from '../types/publicFileData'
import { parsePublicFileDataFromApi } from '../utils/parsePublicFileData'

export interface GetPublicFileDataParams {
  Hash: string
}

export async function fetchPublicFileData(
  params: GetPublicFileDataParams,
  signal?: AbortSignal,
): Promise<PublicFileData | null> {
  const response = await getAjax().post({
    module: 'OpenPgpFilesWebclient',
    method: 'GetPublicFileData',
    parameters: params,
    signal,
  })

  if (isFailedApiResult(response.Result)) {
    throw new PublicLinkRequestError(response.ErrorCode ?? FILE_NOT_FOUND_ERROR_CODE)
  }

  return parsePublicFileDataFromApi(response.Result)
}

export function buildGetPublicFileDataQueryKey(params: GetPublicFileDataParams) {
  return ['OpenPgpFilesWebclient', 'GetPublicFileData', params] as const
}

export function useGetPublicFileDataQuery(
  params: MaybeRefOrGetter<GetPublicFileDataParams | null>,
) {
  return useQuery({
    queryKey: computed(() => {
      const value = toValue(params)

      return value != null
        ? buildGetPublicFileDataQueryKey(value)
        : ['OpenPgpFilesWebclient', 'GetPublicFileData', null]
    }),
    enabled: computed(() => {
      const value = toValue(params)

      return value != null && value.Hash !== ''
    }),
    queryFn: async ({ queryKey, signal }) => {
      const requestParams = queryKey[2] as GetPublicFileDataParams

      return fetchPublicFileData(requestParams, signal)
    },
  })
}
