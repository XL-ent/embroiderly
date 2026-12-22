<script setup lang="ts">
interface SymbolsListItemProps {
  symbol: string;
  fontFamily: string;
  assigned: boolean;
  selected: boolean;
}

const { symbol, fontFamily, assigned, selected } = defineProps<SymbolsListItemProps>();
</script>

<template>
  <div :class="[$style.root, { [$style.used]: assigned, [$style.selected]: selected }]">
    <span :style="{ fontFamily }">{{ symbol }}</span>
  </div>
</template>

<style module>
.root {
  display: flex;
  align-items: center;
  justify-content: center;

  width: calc(var(--spacing) * 8);
  height: calc(var(--spacing) * 8);
  border-radius: var(--radius-sm);

  color: var(--color-black);
  text-align: center;

  background-color: var(--color-white);
  outline: 2px solid transparent;
  outline-offset: -4px;

  /* The cells are white in both themes, so the gray is the same in both too. */
  &.used {
    background-color: #b4b9c4;
    outline-color: var(--color-black);
  }

  /* The outline marks used symbols (as in the color catalog), so the selection is a ring around the cell. */
  &.selected {
    box-shadow: 0 0 0 2px var(--color-primary);
  }
}
</style>
