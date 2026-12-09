import { getFileExtension } from '@/features/files/utils/getFileExtension'

const SUPPORTED_VIDEO_EXTENSIONS = ['mp4', 'url']
const SUPPORTED_AUDIO_EXTENSIONS = ['mp3']

export function isPublicFileVideo(fileName: string): boolean {
  const extension = getFileExtension(fileName).toLowerCase()

  return SUPPORTED_VIDEO_EXTENSIONS.includes(extension)
}

export function isPublicFileAudio(fileName: string): boolean {
  const extension = getFileExtension(fileName).toLowerCase()

  return SUPPORTED_AUDIO_EXTENSIONS.includes(extension)
}

export function isPublicFileMedia(fileName: string, isUrlFile: boolean): boolean {
  return isPublicFileVideo(fileName) || isPublicFileAudio(fileName) || isUrlFile
}

export function resolvePublicMediaMimeType(fileName: string, isUrlFile: boolean): string {
  if (isUrlFile) {
    return 'application/x-mpegURL'
  }

  const extension = getFileExtension(fileName).toLowerCase()

  if (isPublicFileAudio(fileName)) {
    return `audio/${extension}`
  }

  return `video/${extension}`
}
