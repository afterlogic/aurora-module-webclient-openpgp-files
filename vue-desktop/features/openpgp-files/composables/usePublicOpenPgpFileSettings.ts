import { computed } from 'vue'

import { getRawSetting } from '@/commons/utils/settings'
import { getAppDataRevision } from '@/commons/utils/appDataRevision'

import { parsePublicFileDataFromBootstrap } from '../utils/parsePublicFileData'

function readOpenPgpFilesSection(): Record<string, unknown> {
  const raw = getRawSetting('OpenPgpFilesWebclient')

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>
  }

  return {}
}

export function usePublicOpenPgpFileSettings() {
  const appDataRevision = getAppDataRevision()

  const publicFileData = computed(() => {
    void appDataRevision.value

    const section = readOpenPgpFilesSection()

    return parsePublicFileDataFromBootstrap(section.PublicFileData)
  })

  return {
    publicFileData,
  }
}
