<script lang="ts" setup>
import { Button, Icon } from "@embroiderly/ui";

import { computed, onMounted, ref, shallowRef, watch } from "vue";

import type { Pattern } from "~/lib/pattern/";
import { LoggerService } from "~/services/";
import { usePatternFileStore } from "~/stores/";

import PatternWorkspace from "./PatternWorkspace.vue";
import type { PatternWorkspaceProps } from "./PatternWorkspace.vue";

export interface PatternPaneProps extends Omit<PatternWorkspaceProps, "pattern" | "active"> {
  /** The ID of the pattern shown in this pane. */
  patternId: string;
}

defineOptions({ inheritAttrs: false });

const { patternId, ...workspaceProps } = defineProps<PatternPaneProps>();

const patternFileStore = usePatternFileStore();

const pattern = shallowRef<Pattern>();
watch(
  () => patternId,
  async (id) => {
    try {
      pattern.value = await patternFileStore.getPattern(id);
    } catch (err) {
      LoggerService.error(`Failed to load the pattern for the pane (${id}): ${err}`);
    }
  },
  { immediate: true },
);

const openedPattern = computed(() => patternFileStore.openedPatterns.find((p) => p.id === patternId));
const active = computed(() => patternFileStore.currentPatternId === patternId);

/**
 * The canvas fits the pattern to its size once, when it is created.
 * Panes get their final size only after the splitter lays them out, so the canvas is created a bit later.
 */
const laidOut = ref(false);
onMounted(() => requestAnimationFrame(() => requestAnimationFrame(() => (laidOut.value = true))));

function activate() {
  if (!active.value) patternFileStore.switchPattern(patternId);
}
</script>

<template>
  <section :class="[$style.pane, { [$style.active]: active }]" :aria-current="active" @focusin="activate">
    <header :class="$style.header" @pointerdown="activate">
      <Icon name="dot" aria-hidden="true" :class="[$style.dirty, { [$style.invisible]: !openedPattern?.dirty }]" />
      <span :class="$style.title" :title="openedPattern?.title">{{ openedPattern?.title }}</span>
      <Button
        icon="close"
        size="sm"
        variant="ghost"
        color="neutral"
        :aria-label="$t('app-menu-file-close')"
        @pointerdown.stop
        @click.stop="patternFileStore.closePattern(patternId)"
      />
    </header>

    <!-- The canvas tracks the size of its parent element, so it gets a wrapper of its own. -->
    <div :class="$style.body">
      <PatternWorkspace
        v-if="pattern && laidOut"
        v-bind="{ ...$attrs, ...workspaceProps }"
        :pattern="pattern"
        :active="active"
        :class="$style.workspace"
        @activate="activate"
      />
    </div>
  </section>
</template>

<style module>
.pane {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);

  width: 100%;
  min-width: 0;
  height: 100%;
  min-height: 0;

  outline: 1px solid var(--border-color-default);
  outline-offset: -1px;
}

.active {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}

.header {
  display: flex;
  gap: calc(var(--spacing) * 1);
  align-items: center;

  padding-inline: calc(var(--spacing) * 2) calc(var(--spacing) * 1);

  border-bottom: 1px solid var(--border-color-default);

  font-size: var(--text-sm);
  color: var(--text-color-muted);

  .active & {
    font-weight: 600;
    color: inherit;
  }
}

.title {
  overflow: hidden;
  flex: 1;

  text-overflow: ellipsis;
  white-space: nowrap;
}

.dirty {
  flex-shrink: 0;

  width: calc(var(--spacing) * 3);
  height: calc(var(--spacing) * 3);

  &.invisible {
    visibility: hidden;
  }
}

.body {
  position: relative;

  overflow: hidden;

  min-width: 0;
  min-height: 0;
}

.workspace {
  position: absolute;
  inset: 0;

  width: 100%;
  height: 100%;
}
</style>
