import { computed, onMounted, onUnmounted, reactive, ref, watch, type Ref } from 'vue'
import videojs from 'video.js'

import { showError } from '@/commons/composables/useReportPanel'
import { t } from '@/commons/i18n/i18n'
import { resolveWebclientActionUrl } from '@/commons/utils/resolveWebclientActionUrl'
import { useCreateActivityHistoryFromHashMutation } from '@/features/activity-history/queries/createActivityHistoryFromHash.mutation'
import { useValidatePublicLinkPasswordMutation } from '@/features/files/queries/validatePublicLinkPassword.mutation'
import { buildPublicSingleFileDownloadUrl } from '@/features/files/utils/buildPublicDownloadUrl'
import { openPgpStorage } from '@/commons/utils/storages/storages'
import { findOpenPgpKeysByEmails } from '@/features/openpgp/utils/findOpenPgpKeysByEmails'

import { EncryptionBasedOn } from '../config/enums'
import type { PublicFileData } from '../types/publicFileData'
import {
  formatPublicExpireDateMessage,
  processPublicFileDecryption,
} from '../utils/openPgpFileProcessor'
import {
  isPublicFileAudio,
  isPublicFileMedia,
  isPublicFileVideo,
  resolvePublicMediaMimeType,
} from '../utils/publicFileMedia'

import 'video.js/dist/video-js.css'

type VideoJsPlayer = ReturnType<typeof videojs>

export function usePublicOpenPgpFileScreen(publicFileData: Ref<PublicFileData | null | undefined>) {
  const password = ref('')
  const isDecryptionAvailable = ref(false)
  const isDownloadingAndDecrypting = ref(false)
  const showPlayButton = ref(false)
  const showVideoPlayer = ref(false)
  const showAudioPlayer = ref(false)
  const validatePasswordMutation = useValidatePublicLinkPasswordMutation()
  const activityHistoryMutation = useCreateActivityHistoryFromHashMutation()

  const fileData = computed(() => publicFileData.value ?? null)
  const fileName = computed(() => fileData.value?.name ?? '')
  const fileSize = computed(() => fileData.value?.size ?? '')
  const fileType = computed(() => fileData.value?.fileType ?? '')
  const fileUrl = computed(() => fileData.value?.url ?? '')
  const hash = computed(() => fileData.value?.hash ?? '')
  const encryptionMode = computed(() => fileData.value?.encryptionMode ?? '')
  const recipientEmail = computed(() => fileData.value?.recipientEmail ?? '')
  const isSecuredLink = computed(() => fileData.value?.isSecuredLink === true)
  const isUrlFile = computed(() => fileData.value?.isUrlFile === true)
  const isMedia = computed(() => isPublicFileMedia(fileName.value, isUrlFile.value))
  const expireDateMessage = computed(() =>
    formatPublicExpireDateMessage(fileData.value?.expireDate ?? null),
  )

  const passwordLabel = computed(() => {
    if (isSecuredLink.value) {
      return t('OPENPGPFILESWEBCLIENT/LABEL_ENTER_PASSWORD')
    }

    if (encryptionMode.value === EncryptionBasedOn.Key) {
      return t('OPENPGPFILESWEBCLIENT/LABEL_ENTER_PASSPHRASE', { KEY: recipientEmail.value })
    }

    if (encryptionMode.value === EncryptionBasedOn.Password) {
      return t('OPENPGPFILESWEBCLIENT/LABEL_ENTER_PASSWORD')
    }

    return ''
  })

  const showPassword = computed(
    () =>
      (isDecryptionAvailable.value || isSecuredLink.value) &&
      !showVideoPlayer.value &&
      !showAudioPlayer.value,
  )

  let videoPlayer: VideoJsPlayer | null = null
  let audioPlayer: VideoJsPlayer | null = null
  let playEventLogged = false

  function logMediaActivity(eventName: 'play' | 'play-finish'): void {
    const currentHash = hash.value

    if (currentHash === '') {
      return
    }

    void activityHistoryMutation.mutateAsync({
      Hash: currentHash,
      EventName: eventName,
    })
  }

  function attachMediaActivityListeners(player: VideoJsPlayer): void {
    playEventLogged = false

    player.on('loadeddata', () => {
      if (!playEventLogged) {
        playEventLogged = true
        logMediaActivity('play')
      }
    })

    player.on('ended', () => {
      logMediaActivity('play-finish')
    })
  }

  function disposePlayers(): void {
    if (videoPlayer) {
      videoPlayer.dispose()
      videoPlayer = null
    }

    if (audioPlayer) {
      audioPlayer.dispose()
      audioPlayer = null
    }

    showVideoPlayer.value = false
    showAudioPlayer.value = false
  }

  function showVideoStreamPlayer(sourceUrl: string): void {
    disposePlayers()
    showVideoPlayer.value = true

    requestAnimationFrame(() => {
      videoPlayer = videojs('video-player')
      videoPlayer.src({
        type: 'application/x-mpegURL',
        src: sourceUrl,
      })
      attachMediaActivityListeners(videoPlayer)
    })
  }

  function showVideoPlayerWithSource(sourceUrl: string): void {
    disposePlayers()
    showVideoPlayer.value = true

    requestAnimationFrame(() => {
      videoPlayer = videojs('video-player')
      videoPlayer.src({
        type: resolvePublicMediaMimeType(fileName.value, false),
        src: sourceUrl,
      })
      attachMediaActivityListeners(videoPlayer)
    })
  }

  function showAudioPlayerWithSource(sourceUrl: string): void {
    disposePlayers()
    showAudioPlayer.value = true

    requestAnimationFrame(() => {
      audioPlayer = videojs('audio-player')
      audioPlayer.src({
        type: resolvePublicMediaMimeType(fileName.value, false),
        src: sourceUrl,
      })
      attachMediaActivityListeners(audioPlayer)
    })
  }

  async function refreshDecryptionAvailability(): Promise<void> {
    const data = fileData.value

    if (!data) {
      isDecryptionAvailable.value = false
      showPlayButton.value = false
      return
    }

    showPlayButton.value = data.isSecuredLink && isMedia.value

    if (data.paranoidKeyPublic !== '' && data.encryptionMode !== '') {
      isDecryptionAvailable.value = true

      if (data.encryptionMode === EncryptionBasedOn.Key) {
        const keys = await openPgpStorage.getLocalKeys()
        isDecryptionAvailable.value =
          findOpenPgpKeysByEmails(keys, [data.recipientEmail], false).length > 0
      }

      return
    }

    isDecryptionAvailable.value = false
  }

  async function initializeMediaPlayback(): Promise<void> {
    const data = fileData.value

    if (!data || data.isSecuredLink) {
      return
    }

    let sourceUrl = data.url

    if (!data.isUrlFile) {
      sourceUrl = resolveWebclientActionUrl(data.url)
    }

    if (data.isUrlFile) {
      showVideoStreamPlayer(sourceUrl)
      return
    }

    if (isPublicFileVideo(data.name)) {
      showVideoPlayerWithSource(sourceUrl)
      return
    }

    if (isPublicFileAudio(data.name)) {
      showAudioPlayerWithSource(sourceUrl)
    }
  }

  async function onDownloadAndDecryptClick(): Promise<void> {
    const data = fileData.value

    if (!data || isDownloadingAndDecrypting.value) {
      return
    }

    if (data.encryptionMode === EncryptionBasedOn.Password && password.value.trim() === '') {
      showError(t('OPENPGPFILESWEBCLIENT/ERROR_EMPTY_PASSWORD'))
      return
    }

    if (data.encryptionMode === '') {
      showError(t('OPENPGPFILESWEBCLIENT/ERROR_DECRYPT'))
      return
    }

    isDownloadingAndDecrypting.value = true

    try {
      await processPublicFileDecryption({
        fileName: data.name,
        downloadUrl: data.url,
        recipientEmail: data.recipientEmail,
        password: password.value,
        encryptionMode: data.encryptionMode,
        paranoidKeyPublic: data.paranoidKeyPublic,
        initializationVector: data.initializationVector,
      })
    } finally {
      isDownloadingAndDecrypting.value = false
    }
  }

  function onSecuredLinkDownloadClick(): void {
    const data = fileData.value

    if (!data) {
      return
    }

    if (password.value.trim() === '') {
      showError(t('OPENPGPFILESWEBCLIENT/ERROR_EMPTY_PASSWORD'))
      return
    }

    if (data.isUrlFile) {
      window.location.assign(data.url)
      return
    }

    const downloadUrl = buildPublicSingleFileDownloadUrl(data.hash, {
      password: password.value,
    })

    window.location.assign(resolveWebclientActionUrl(downloadUrl))
  }

  async function onPlayClick(): Promise<void> {
    const data = fileData.value

    if (!data) {
      return
    }

    if (password.value.trim() === '') {
      showError(t('OPENPGPFILESWEBCLIENT/ERROR_EMPTY_PASSWORD'))
      return
    }

    const isValid = await validatePasswordMutation.mutateAsync({
      Hash: data.hash,
      Password: password.value,
    })

    if (!isValid) {
      showError(t('OPENPGPFILESWEBCLIENT/ERROR_PASSWORD_INCORRECT'))
      return
    }

    const secureDownloadUrl = `${resolveWebclientActionUrl(data.url)}/download/secure/${encodeURIComponent(password.value)}`

    if (isPublicFileVideo(data.name)) {
      showVideoPlayerWithSource(secureDownloadUrl)
      return
    }

    if (isPublicFileAudio(data.name)) {
      showAudioPlayerWithSource(secureDownloadUrl)
      return
    }

    if (data.isUrlFile) {
      showVideoStreamPlayer(data.url)
    }
  }

  watch(
    fileData,
    () => {
      disposePlayers()
      void refreshDecryptionAvailability()
      void initializeMediaPlayback()
    },
    { immediate: true },
  )

  onMounted(() => {
    document.title = fileName.value !== '' ? fileName.value : t('OPENPGPFILESWEBCLIENT/HEADING_BROWSER_TAB')
  })

  watch(fileName, (name) => {
    document.title = name !== '' ? name : t('OPENPGPFILESWEBCLIENT/HEADING_BROWSER_TAB')
  })

  onUnmounted(() => {
    disposePlayers()
  })

  return reactive({
    password,
    isDecryptionAvailable,
    isDownloadingAndDecrypting,
    fileName,
    fileSize,
    fileType,
    fileUrl,
    hash,
    isSecuredLink,
    isUrlFile,
    isMedia,
    expireDateMessage,
    passwordLabel,
    showPassword,
    showPlayButton,
    showVideoPlayer,
    showAudioPlayer,
    onDownloadAndDecryptClick,
    onSecuredLinkDownloadClick,
    onPlayClick,
  })
}
