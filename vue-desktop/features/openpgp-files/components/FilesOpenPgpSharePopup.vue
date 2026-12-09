<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'

import { useModalInstance } from '@/commons/composables/useModalInstance'
import { t } from '@/commons/i18n/i18n'
import { showError } from '@/commons/composables/useReportPanel'
import { resolvePublicAppUrl } from '@/commons/utils/resolvePublicAppUrl'
import {
  isActivityHistoryAvailable,
  useActivityHistoryPopup,
} from '@/features/activity-history/composables/useActivityHistoryPopup'
import { useDeletePublicLinkMutation } from '@/features/files/queries/deletePublicLink.mutation'
import { getFileItemApiName } from '@/features/files/utils/getFileItemApiName'
import type { FileFileItem, FileFolderItem } from '@/features/files/types/fileListItem'

import { useOpenPgpShareEmail } from '../composables/useOpenPgpShareEmail'

const props = defineProps<{
  item: FileFileItem | FileFolderItem
}>()

const { reject } = useModalInstance()
const { openActivityHistoryPopup } = useActivityHistoryPopup()
const deletePublicLinkMutation = useDeletePublicLinkMutation()

const publicLink = ref('')
const password = ref('')
const publicLinkInputRef = ref<HTMLInputElement | null>(null)
const isRemoving = ref(false)

const allowShowHistory = computed(() => isActivityHistoryAvailable())

const linkLabel = computed(() =>
  password.value !== ''
    ? t('OPENPGPFILESWEBCLIENT/LABEL_PROTECTED_PUBLIC_LINK')
    : t('OPENPGPFILESWEBCLIENT/LABEL_PUBLIC_LINK'),
)

function getResourceId(): string {
  return `${props.item.storageType}${props.item.fullPath}`
}

function selectPublicLink(): void {
  publicLinkInputRef.value?.select()
}

function close(): void {
  reject()
}

const shareEmail = useOpenPgpShareEmail({
  item: () => props.item,
  publicLink: () => publicLink.value,
  password: () => password.value,
  onSent: close,
})

const {
  recipientAutocomplete,
  recipientAutocompleteItem,
  sign,
  isSending,
  allowSendMessage,
  isEmailEncryptionAvailable,
  isSigningAvailable,
  sendLinkHintText,
  signEmailHintText,
  suggestions,
  isSuggestionsOpen,
  scheduleSearch,
  openIfNeeded,
  closeSuggestions,
  selectRecipient,
  clearRecipient,
  sendEmail,
} = shareEmail

async function removePublicLink(): Promise<void> {
  if (isRemoving.value) {
    return
  }

  isRemoving.value = true

  try {
    await deletePublicLinkMutation.mutateAsync({
      Type: props.item.storageType,
      Path: props.item.path,
      Name: getFileItemApiName(props.item),
    })

    reject()
  } catch {
    showError(t('OPENPGPFILESWEBCLIENT/ERROR_DELETE_PUBLIC_LINK'))
  } finally {
    isRemoving.value = false
  }
}

function showHistory(): void {
  void openActivityHistoryPopup({
    headingKey: 'OPENPGPFILESWEBCLIENT/HEADING_HISTORY_POPUP',
    resourceType: 'file',
    resourceId: getResourceId(),
  })
}

function onRecipientInput(): void {
  clearRecipient()
  scheduleSearch()
}

function onRecipientFocus(): void {
  openIfNeeded()
}

function onRecipientBlur(): void {
  window.setTimeout(() => {
    closeSuggestions()
  }, 150)
}

onMounted(async () => {
  if (!props.item.isPublished || props.item.publicLink === '') {
    showError(t('OPENPGPFILESWEBCLIENT/ERROR_GET_PUBLIC_LINK'))
    reject()
    return
  }

  publicLink.value = resolvePublicAppUrl(props.item.publicLink)
  password.value = props.item.passwordForSharing
  await nextTick()
  publicLinkInputRef.value?.focus()
  publicLinkInputRef.value?.select()
})
</script>

<template>
  <div class="fields">
    <div class="fieldset">
      <div class="row">
        <span class="label">{{ linkLabel }}</span>
        <input
          ref="publicLinkInputRef"
          v-model="publicLink"
          class="value input"
          spellcheck="false"
          type="text"
          maxlength="255"
          readonly
          @click="selectPublicLink"
        />
      </div>

      <div v-if="password !== ''" class="row">
        <span class="label">{{ t('COREWEBCLIENT/LABEL_PASSWORD') }}</span>
        <input
          v-model="password"
          class="value input"
          spellcheck="false"
          type="text"
          maxlength="255"
          readonly
          @click="($event.target as HTMLInputElement).select()"
        />
      </div>

      <div v-if="allowSendMessage" class="row">
        <span class="label" style="vertical-align: middle">
          {{ t('OPENPGPFILESWEBCLIENT/LABEL_RECIPIENT') }}
        </span>
        <span class="input select-recipient">
          <input
            id="select_recipient_input"
            v-model="recipientAutocomplete"
            class="value"
            spellcheck="false"
            type="text"
            autocomplete="on"
            @input="onRecipientInput"
            @focus="onRecipientFocus"
            @blur="onRecipientBlur"
          />
          <span
            v-if="recipientAutocompleteItem?.hasKey"
            class="icon"
          ></span>
          <div
            v-if="isSuggestionsOpen && suggestions.length > 0"
            class="addressbook_share_suggestions"
          >
            <span
              v-for="suggestion in suggestions"
              :key="suggestion.id || suggestion.value"
              class="item"
              @mousedown.prevent="selectRecipient(suggestion)"
            >
              {{ suggestion.label }}
            </span>
          </div>
        </span>
      </div>

      <div
        v-if="allowSendMessage"
        class="row"
        :style="{
          visibility: recipientAutocompleteItem ? 'visible' : 'hidden',
        }"
      >
        <span
          class="hint"
          v-html="
            recipientAutocompleteItem
              ? sendLinkHintText
              : '&nbsp;<br>&nbsp;'
          "
        ></span>
      </div>

      <div
        v-if="allowSendMessage && password !== ''"
        class="row"
        :class="{ disabled: !isSigningAvailable }"
        style="white-space: nowrap"
      >
        <label
          class="custom_checkbox"
          :class="{
            checked: sign,
            disabled: !isSigningAvailable,
          }"
        >
          <span class="icon"></span>
          <input
            id="openpgp-sign"
            v-model="sign"
            type="checkbox"
            :disabled="!isSigningAvailable"
          />
        </label>
        <label
          for="openpgp-sign"
          style="margin: 5px 0; display: inline-block"
        >
          {{ t('OPENPGPFILESWEBCLIENT/LABEL_SIGN') }}
        </label>
      </div>

      <div
        v-if="allowSendMessage && password !== ''"
        class="row"
      >
        <span class="hint">{{ signEmailHintText }}</span>
      </div>
    </div>

    <div class="buttons">
      <span
        v-if="allowShowHistory"
        class="button contour_button"
        @click="showHistory"
      >
        {{ t('OPENPGPFILESWEBCLIENT/ACTION_SHOW_HISTORY') }}
      </span>
      <span
        v-if="allowSendMessage"
        class="button remove"
        :class="{ disabled: !recipientAutocompleteItem || isSending }"
        @click="sendEmail"
      >
        <span v-if="!isEmailEncryptionAvailable">
          {{ t('OPENPGPFILESWEBCLIENT/ACTION_SEND_EMAIL') }}
        </span>
        <span v-else>
          {{ t('OPENPGPFILESWEBCLIENT/ACTION_SEND_ENCRYPTED_EMAIL') }}
        </span>
      </span>
      <span
        class="button remove"
        :class="{ disabled: isRemoving }"
        @click="removePublicLink"
      >
        <span v-if="!isRemoving">{{ t('OPENPGPFILESWEBCLIENT/ACTION_REMOVE_PUBLIC_LINK') }}</span>
        <span v-else>{{ t('OPENPGPFILESWEBCLIENT/ACTION_REMOVE_PUBLIC_LINK_IN_PROGRESS') }}</span>
      </span>
      <span class="button secondary_button" @click="close">
        {{ t('COREWEBCLIENT/ACTION_CLOSE') }}
      </span>
    </div>
  </div>
</template>
