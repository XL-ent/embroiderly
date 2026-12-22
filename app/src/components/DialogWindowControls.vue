<script setup lang="ts">
import WindowControls from "./WindowControls.vue";

/**
 * The window controls for the header of a fullscreen dialog, which covers the title bar of the desktop app.
 * There is no close button: next to the one of the dialog, it would be easy to quit the app by mistake.
 */
const isTauri = __TAURI__;
</script>

<template>
  <WindowControls v-if="isTauri" :closable="false" />
</template>
