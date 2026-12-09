<script setup lang="ts">
import { toRef } from 'vue'

import { t } from '@/commons/i18n/i18n'
import { usePublicPageView } from '@/features/files/composables/usePublicPageView'

import { usePublicSelfDestructScreen } from '../composables/usePublicSelfDestructScreen'
import type { PublicFileData } from '../types/publicFileData'

const props = defineProps<{
  publicFileData: PublicFileData
}>()

const publicFileDataRef = toRef(props, 'publicFileData')
const screen = usePublicSelfDestructScreen(publicFileDataRef)

usePublicPageView()
</script>

<template>
  <div class="screens">
    <div class="public-page-card self_destructing_panel">
      <div v-if="!screen.isDecryptedSuccessfully">
        <div class="fields">
          <div class="fieldset">
            <div v-if="screen.isDecryptionAvailable" class="row">
              <span class="label">{{ screen.passwordLabel }}</span>
              <input
                v-model="screen.enteredPassword"
                autocomplete="new-password"
                type="password"
                class="value input"
              />
            </div>
            <div
              v-if="!screen.isDecryptionAvailable && screen.isShowNoKeyErrorMessage"
              class="row"
            >
              <span class="label">{{ screen.errorNoKeyMessage }}</span>
            </div>
          </div>
        </div>
        <span class="buttons">
          <span
            v-if="screen.isDecryptionAvailable"
            class="button"
            :class="{ disabled: screen.isDecrypting }"
            @click="screen.onDecryptMessageClick"
          >
            <span v-if="!screen.isDecrypting">
              {{ t('OPENPGPFILESWEBCLIENT/ACTION_DECRYPT_MESSAGE') }}
            </span>
            <span v-else>
              {{ t('OPENPGPFILESWEBCLIENT/ACTION_DECRYPT_MESSAGE_IN_PROGRESS') }}
            </span>
          </span>
        </span>
      </div>
      <div v-else class="popup_panel">
        <div class="fields">
          <div class="fieldset">
            <div class="row">
              <span class="hint">{{ screen.expireDateMessage }}</span>
            </div>
            <div class="row subject">
              <span>{{ screen.subject }}</span>
            </div>
            <div class="row message">
              <pre>{{ screen.message }}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
