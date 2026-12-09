<script setup lang="ts">
import { computed, ref } from 'vue'

import { useModalInstance } from '@/commons/composables/useModalInstance'
import { useSettingsStore } from '@/commons/store'
import { t } from '@/commons/i18n/i18n'
import { showError } from '@/commons/composables/useReportPanel'

import { useCreateOpenPgpPublicLinkMutation } from '../queries/createOpenPgpPublicLink.mutation'
import { getPublicLinkLifetimeOptions } from '../utils/publicLinkLifetimeOptions'
import { getFileItemApiName } from '@/features/files/utils/getFileItemApiName'
import type { FileFileItem, FileFolderItem } from '@/features/files/types/fileListItem'

const props = defineProps<{
  item: FileFileItem | FileFolderItem
}>()

const { reject, resolve } = useModalInstance()
const settingsStore = useSettingsStore()
const createPublicLinkMutation = useCreateOpenPgpPublicLinkMutation()

const encryptPublicLink = ref(false)
const selectedLifetimeHrs = ref(0)
const isCreating = ref(false)

const isFolder = computed(() => props.item.kind === 'folder')
const allowLifetime = computed(
  () => settingsStore.openPgpFilesModuleSettings.enablePublicLinkLifetime,
)
const lifetimeOptions = computed(() => getPublicLinkLifetimeOptions())

const createButtonLabel = computed(() => {
  if (isCreating.value) {
    return t('OPENPGPFILESWEBCLIENT/ACTION_CREATE_PUBLIC_LINK_IN_PROGRESS')
  }

  return encryptPublicLink.value
    ? t('OPENPGPFILESWEBCLIENT/ACTION_CREATE_ENCRYPTED_PUBLIC_LINK')
    : t('OPENPGPFILESWEBCLIENT/ACTION_CREATE_PUBLIC_LINK')
})

function close(): void {
  reject()
}

async function createPublicLink(): Promise<void> {
  if (isCreating.value) {
    return
  }

  isCreating.value = true

  try {
    const result = await createPublicLinkMutation.mutateAsync({
      Type: props.item.storageType,
      Path: props.item.path,
      Name: getFileItemApiName(props.item),
      Size: props.item.kind === 'file' ? props.item.size : 0,
      IsFolder: props.item.kind === 'folder',
      encryptLink: encryptPublicLink.value,
      lifetimeHrs: selectedLifetimeHrs.value,
    })

    if (result.link === '') {
      showError(t('OPENPGPFILESWEBCLIENT/ERROR_CREATE_PUBLIC_LINK'))
      return
    }

    resolve({ link: result.link, password: result.password })
  } catch {
    showError(t('OPENPGPFILESWEBCLIENT/ERROR_CREATE_PUBLIC_LINK'))
  } finally {
    isCreating.value = false
  }
}
</script>

<template>
  <div class="fields encrypt-popup">
    <div class="fieldset">
      <div class="row">
        <span class="popup_heading">{{ t('OPENPGPFILESWEBCLIENT/HEADING_CREATE_PUBLIC_LINK') }}</span>
      </div>

      <div class="row">
        <span>
          <label
            class="custom_checkbox"
            :class="{ checked: encryptPublicLink, disabled: isFolder }"
          >
            <span class="icon"></span>
            <input
              id="encrypt-public-link"
              v-model="encryptPublicLink"
              type="checkbox"
              :disabled="isFolder || isCreating"
            />
          </label>
          <label
            for="encrypt-public-link"
            :class="{ disabled: isFolder }"
          >
            {{ t('OPENPGPFILESWEBCLIENT/LABEL_ENCRYPT_PUBLIC_LINK') }}
          </label>
        </span>
      </div>

      <div v-if="isFolder" class="row hint">
        <span>{{ t('OPENPGPFILESWEBCLIENT/INFO_PASSWORD_PROTECT_ONLY_FILES') }}</span>
      </div>

      <div v-if="allowLifetime" class="row">
        <span class="label">{{ t('OPENPGPFILESWEBCLIENT/LABEL_LINK_LIFETIME') }}</span>
        <span class="value">
          <select
            v-model="selectedLifetimeHrs"
            class="value input"
            style="width: 200px"
            :disabled="isCreating"
          >
            <option
              v-for="option in lifetimeOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
        </span>
      </div>
    </div>

    <div class="buttons">
      <span
        class="button"
        :class="{ disabled: isCreating }"
        @click="createPublicLink"
      >
        {{ createButtonLabel }}
      </span>
      <span class="button secondary_button" :class="{ disabled: isCreating }" @click="close">
        {{ t('COREWEBCLIENT/ACTION_CANCEL') }}
      </span>
    </div>
  </div>
</template>
