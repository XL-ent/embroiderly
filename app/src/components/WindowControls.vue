<script setup lang="ts">
import { Icon } from "@embroiderly/ui";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

import { ref } from "vue";

import { useTauriListener } from "~/composables/tauri/";

const { closable = true } = defineProps<{
  /** Whether to show the button that closes the window. */
  closable?: boolean;
}>();

const appWindow = getCurrentWebviewWindow();

// New window is maximized by default.
const isMaximized = ref(true);
async function updateMaximized() {
  isMaximized.value = await appWindow.isMaximized();
}
useTauriListener(async () => {
  await updateMaximized();
  return await appWindow.onResized(updateMaximized);
});
</script>

<template>
  <div :class="$style.root">
    <button :title="$t('window-minimize')" :class="$style.button" @click="appWindow.minimize()">
      <Icon name="window-minimize" :class="$style.icon" />
    </button>

    <button
      :title="isMaximized ? $t('window-restore') : $t('window-maximize')"
      :class="$style.button"
      @click="appWindow.toggleMaximize()"
    >
      <Icon v-if="isMaximized" name="window-restore" :class="$style.icon" />
      <Icon v-else name="window-maximize" :class="$style.icon" />
    </button>

    <button
      v-if="closable"
      :title="$t('window-close')"
      :class="[$style.button, $style.close]"
      @click="appWindow.close()"
    >
      <Icon name="window-close" :class="$style.icon" />
    </button>
  </div>
</template>

<style module>
.root {
  display: flex;
  align-items: center;
  justify-content: center;
}

.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;

  width: calc(var(--spacing) * 10);
  height: calc(var(--spacing) * 10);

  color: var(--text-color-default);

  &:hover,
  &:focus-visible {
    cursor: pointer;

    background-color: color-mix(in oklab, currentcolor 6%, transparent);
  }

  &:active {
    background-color: color-mix(in oklab, currentcolor 12%, transparent);
  }

  &.close {
    &:hover,
    &:focus-visible {
      color: var(--color-white);

      background-color: red;
    }

    &:active {
      color: var(--color-white);

      background-color: darkred;
    }
  }
}

.icon {
  width: calc(var(--spacing) * 3);
  height: calc(var(--spacing) * 3);
}
</style>
