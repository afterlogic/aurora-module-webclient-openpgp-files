<script setup lang="ts">
import { computed, toRef } from 'vue'

import { t } from '@/commons/i18n/i18n'
import { resolveWebclientActionUrl } from '@/commons/utils/resolveWebclientActionUrl'
import { usePublicPageView } from '@/features/files/composables/usePublicPageView'

import { usePublicOpenPgpFileScreen } from '../composables/usePublicOpenPgpFileScreen'
import type { PublicFileData } from '../types/publicFileData'

const props = defineProps<{
  publicFileData: PublicFileData
}>()

const publicFileDataRef = toRef(props, 'publicFileData')
const screen = usePublicOpenPgpFileScreen(publicFileDataRef)

usePublicPageView()

const plainDownloadUrl = computed(() => {
  if (screen.isSecuredLink || screen.isUrlFile) {
    return ''
  }

  return resolveWebclientActionUrl(screen.fileUrl)
})
</script>

<template>
  <div class="screens">
    <div class="public-page-card" :class="{ media: screen.isMedia }">
      <div v-if="screen.expireDateMessage" class="fields">
        <div class="fieldset">
          <div class="row">
            <span>{{ screen.expireDateMessage }}</span>
          </div>
        </div>
      </div>
      <div class="item file">
        <div class="item_content">
          <span class="data">
            <span class="icon" :class="screen.fileType"></span>
            <span class="name">{{ screen.fileName }}</span>
            <span class="size">{{ screen.fileSize }}</span>
          </span>
        </div>
      </div>
      <div v-if="screen.showPassword" class="fields">
        <div class="fieldset">
          <div class="row">
            <span class="label">{{ screen.passwordLabel }}</span>
            <input
              v-model="screen.password"
              autocomplete="new-password"
              type="password"
              class="value input"
            />
          </div>
        </div>
      </div>
      <div v-if="screen.showVideoPlayer" class="video-container">
        <video
          id="video-player"
          class="video-js"
          controls
          width="640"
          autoplay
          data-setup="{}"
        />
      </div>
      <div v-if="screen.showAudioPlayer" class="audio-container">
        <audio
          id="audio-player"
          class="video-js"
          controls
          autoplay
          data-setup="{}"
        />
      </div>
      <span class="buttons">
        <span
          v-if="screen.showPlayButton && !screen.showVideoPlayer && !screen.showAudioPlayer"
          class="button button-fill"
          :class="{ disabled: screen.isDownloadingAndDecrypting }"
          @click="screen.onPlayClick"
        >
          {{ t('OPENPGPFILESWEBCLIENT/ACTION_PLAY') }}
        </span>
        <span
          v-if="screen.isDecryptionAvailable"
          class="button button-fill"
          :class="{ disabled: screen.isDownloadingAndDecrypting }"
          @click="screen.onDownloadAndDecryptClick"
        >
          <span v-if="!screen.isDownloadingAndDecrypting">
            {{ t('OPENPGPFILESWEBCLIENT/ACTION_DOWNLOAD_AND_DECRYPT') }}
          </span>
          <span v-else>
            {{ t('OPENPGPFILESWEBCLIENT/ACTION_DOWNLOAD_AND_DECRYPT_IN_PROGRESS') }}
          </span>
        </span>
        <a
          v-if="!screen.isSecuredLink && !screen.isUrlFile && plainDownloadUrl !== ''"
          class="button button-fill download"
          :href="plainDownloadUrl"
        >
          {{ t('COREWEBCLIENT/ACTION_DOWNLOAD_FILE') }}
        </a>
        <span
          v-if="screen.isSecuredLink && !screen.isUrlFile"
          class="button button-fill"
          @click="screen.onSecuredLinkDownloadClick"
        >
          {{ t('COREWEBCLIENT/ACTION_DOWNLOAD_FILE') }}
        </span>
      </span>
    </div>
  </div>
</template>
