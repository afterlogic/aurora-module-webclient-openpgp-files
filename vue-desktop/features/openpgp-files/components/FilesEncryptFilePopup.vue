<script setup lang="ts">
import { t } from '@/commons/i18n/i18n'
import type { FileFileItem } from '@/features/files/types/fileListItem'

import { EncryptionBasedOn } from '../config/enums'
import { useEncryptFilePopup } from '../composables/useEncryptFilePopup'

const props = defineProps<{
  file: FileFileItem
}>()

const screen = useEncryptFilePopup(() => props.file)
</script>

<template>
  <div class="fields encrypt-popup">
    <div class="fieldset">
      <div
        v-if="!screen.isSuccessfullyEncrypted || screen.recipientAutocompleteItem"
        class="row"
        style="display: flex; align-items: center"
      >
        <span class="label" style="vertical-align: middle">
          {{ t('OPENPGPFILESWEBCLIENT/LABEL_RECIPIENT') }}
        </span>
        <span class="input select-recipient">
          <input
            id="encrypt_file_recipient_input"
            v-model="screen.recipientAutocomplete"
            class="value"
            spellcheck="false"
            type="text"
            autocomplete="on"
            :disabled="screen.isSuccessfullyEncrypted || screen.isEncrypting"
            @input="screen.onRecipientInput"
            @focus="screen.openIfNeeded"
            @blur="screen.closeSuggestions"
          />
          <span
            v-if="screen.recipientAutocompleteItem?.hasKey"
            class="icon"
          ></span>
          <div
            v-if="screen.isSuggestionsOpen && screen.suggestions.length > 0"
            class="addressbook_share_suggestions"
          >
            <span
              v-for="suggestion in screen.suggestions"
              :key="suggestion.id || suggestion.value"
              class="item"
              @mousedown.prevent="screen.selectRecipient(suggestion)"
            >
              {{ suggestion.label }}
            </span>
          </div>
        </span>
      </div>

      <template v-if="!screen.isSuccessfullyEncrypted">
        <div class="row">
          <br />
          <span class="hint">{{ screen.recipientHintText }}</span>
        </div>
        <br />

        <div v-if="screen.allowLifetime" class="row">
          <span class="label">{{ t('OPENPGPFILESWEBCLIENT/LABEL_LINK_LIFETIME') }}</span>
          <span class="value">
            <select
              v-model="screen.selectedLifetimeHrs"
              class="value input"
              :disabled="screen.isEncrypting"
            >
              <option
                v-for="option in screen.lifetimeOptions"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
          </span>
        </div>
        <br v-if="screen.allowLifetime" />

        <div class="row">
          <span class="label">{{ t('OPENPGPFILESWEBCLIENT/LABEL_ENCRYPTION_TYPE') }}</span>
          <span class="value">
            <label
              class="custom_radio pgp-encrypt-radio"
              :class="{
                checked: screen.encryptionBasedMode === EncryptionBasedOn.Key,
                disabled: screen.keyBasedEncryptionDisabled || screen.isEncrypting,
              }"
            >
              <span class="icon"></span>
              <input
                id="encrypt_file_tab_key"
                v-model="screen.encryptionBasedMode"
                type="radio"
                :value="EncryptionBasedOn.Key"
                :disabled="screen.keyBasedEncryptionDisabled || screen.isEncrypting"
              />
            </label>
            <label
              for="encrypt_file_tab_key"
              :class="{
                hint: screen.keyBasedEncryptionDisabled || screen.isEncrypting,
              }"
            >
              {{ t('OPENPGPFILESWEBCLIENT/LABEL_KEY_BASED_ENCRYPTION') }}
            </label>

            <label
              class="custom_radio pgp-encrypt-radio"
              :class="{
                checked: screen.encryptionBasedMode === EncryptionBasedOn.Password,
                disabled: screen.isEncrypting,
              }"
            >
              <span class="icon"></span>
              <input
                id="encrypt_file_tab_password"
                v-model="screen.encryptionBasedMode"
                type="radio"
                :value="EncryptionBasedOn.Password"
                :disabled="screen.isEncrypting"
              />
            </label>
            <label
              for="encrypt_file_tab_password"
              :class="{ hint: screen.isEncrypting }"
            >
              {{ t('OPENPGPFILESWEBCLIENT/LABEL_PASSWORD_BASED_ENCRYPTION') }}
            </label>
          </span>
        </div>
        <br />

        <div
          class="row"
          :style="{
            visibility: screen.encryptionBasedMode !== '' ? 'visible' : 'hidden',
          }"
        >
          <span class="hint">{{ screen.encryptionModeHintText }}</span>
        </div>

        <div
          class="row"
          :class="{ disabled: !screen.isSigningAvailable }"
        >
          <div style="white-space: nowrap">
            <label
              class="custom_checkbox"
              :class="{
                checked: screen.sign,
                disabled: !screen.isSigningAvailable || screen.isEncrypting,
              }"
            >
              <span class="icon"></span>
              <input
                id="encrypt-file-openpgp-sign"
                v-model="screen.sign"
                type="checkbox"
                :disabled="!screen.isSigningAvailable || screen.isEncrypting"
              />
            </label>
            <label
              for="encrypt-file-openpgp-sign"
              style="margin: 5px 0; display: inline-block"
            >
              {{ t('OPENPGPFILESWEBCLIENT/LABEL_SIGN') }}
            </label>
          </div>
        </div>
        <div class="row">
          <span class="hint">{{ screen.signFileHintText }}</span>
        </div>
      </template>

      <template v-else>
        <div class="encryption-result">
          <div class="hint">{{ t('OPENPGPFILESWEBCLIENT/HINT_ENCRYPTED_FILE_LINK') }}</div>
          <div class="value">{{ screen.encryptedFileLink }}</div>
          <div v-if="screen.encryptedFilePassword !== ''" style="margin-top: 16px">
            <div class="hint">{{ t('OPENPGPFILESWEBCLIENT/HINT_ENCRYPTED_FILE_PASSWORD') }}</div>
            <div class="value">{{ screen.encryptedFilePassword }}</div>
          </div>
        </div>
        <br />
        <div class="hint">{{ screen.hintUnderEncryptionInfo }}</div>
      </template>
    </div>

    <div class="buttons">
      <span
        v-if="!screen.isSuccessfullyEncrypted"
        class="button"
        :class="{ disabled: screen.isEncrypting }"
        @click="screen.encrypt"
      >
        <span v-if="!screen.isEncrypting">
          {{ t('OPENPGPFILESWEBCLIENT/ACTION_ENCRYPT') }}
        </span>
        <span v-else>
          {{ t('OPENPGPFILESWEBCLIENT/ACTION_ENCRYPT_IN_PROGRESS') }}
        </span>
      </span>
      <span
        v-if="screen.isSuccessfullyEncrypted && screen.allowSendMessage"
        class="button remove"
        :class="{ disabled: !screen.recipientAutocompleteItem || screen.isSending }"
        @click="screen.sendEmail"
      >
        {{ screen.sendButtonText }}
      </span>
      <span class="button secondary_button" @click="screen.close">
        {{ screen.cancelButtonLabel }}
      </span>
    </div>
  </div>
</template>
