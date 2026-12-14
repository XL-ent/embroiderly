<script setup lang="ts">
import { Button, Dialog } from "@embroiderly/ui";

import { computed } from "vue";

import { calculateFlossUsage } from "~/lib/pattern/";
import type { Pattern } from "~/lib/pattern/";

const props = defineProps<{ pattern: Pattern }>();
const emit = defineEmits<{ close: [] }>();

const rows = computed(() => {
  const { palette, layers, fabric } = props.pattern;
  const usage = calculateFlossUsage(palette.length, layers.items, fabric.count);
  return palette.itemsInVisualOrder.map((item) => ({ item, usage: usage[item.index]! }));
});

const totals = computed(() => {
  const sum = { full: 0, half: 0, quarter: 0, petite: 0, backLength: 0, straightLength: 0, frenchKnots: 0, beads: 0 };
  for (const { usage } of rows.value) {
    for (const key of Object.keys(sum) as (keyof typeof sum)[]) sum[key] += usage[key];
  }
  return sum;
});

// Columns that are rare in cross-stitch patterns are only shown if the pattern uses them.
const showStraight = computed(() => totals.value.straightLength > 0);
const showFrenchKnots = computed(() => totals.value.frenchKnots > 0);
const showBeads = computed(() => totals.value.beads > 0);

const formatLength = (cm: number) => (cm ? cm.toFixed(1) : "");
const formatCount = (count: number) => (count ? count.toString() : "");
</script>

<template>
  <Dialog :title="$t('floss-usage')" :class="$style.dialog">
    <template #body>
      <div :class="$style.scroll">
        <table :class="$style.table">
          <thead>
            <tr>
              <th />
              <th>{{ $t("floss-usage-type") }}</th>
              <th>{{ $t("floss-usage-number") }}</th>
              <th :class="$style.num">{{ $t("floss-usage-full") }}</th>
              <th :class="$style.num">{{ $t("floss-usage-half") }}</th>
              <th :class="$style.num">{{ $t("floss-usage-quarter") }}</th>
              <th :class="$style.num">{{ $t("floss-usage-petite") }}</th>
              <th :class="$style.num">{{ $t("floss-usage-back") }}</th>
              <th v-if="showStraight" :class="$style.num">{{ $t("floss-usage-straight") }}</th>
              <th v-if="showFrenchKnots" :class="$style.num">{{ $t("floss-usage-french-knots") }}</th>
              <th v-if="showBeads" :class="$style.num">{{ $t("floss-usage-beads") }}</th>
              <th>{{ $t("floss-usage-description") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="{ item, usage } in rows" :key="item.index">
              <td><span :class="$style.swatch" :style="{ backgroundColor: item.hex }" /></td>
              <td>{{ item.brand }}</td>
              <td>{{ item.number }}</td>
              <td :class="$style.num">{{ formatCount(usage.full) }}</td>
              <td :class="$style.num">{{ formatCount(usage.half) }}</td>
              <td :class="$style.num">{{ formatCount(usage.quarter) }}</td>
              <td :class="$style.num">{{ formatCount(usage.petite) }}</td>
              <td :class="$style.num">{{ formatLength(usage.backLength) }}</td>
              <td v-if="showStraight" :class="$style.num">{{ formatLength(usage.straightLength) }}</td>
              <td v-if="showFrenchKnots" :class="$style.num">{{ formatCount(usage.frenchKnots) }}</td>
              <td v-if="showBeads" :class="$style.num">{{ formatCount(usage.beads) }}</td>
              <td>{{ item.name }}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td colspan="2">{{ $t("floss-usage-total") }}</td>
              <td :class="$style.num">{{ formatCount(totals.full) }}</td>
              <td :class="$style.num">{{ formatCount(totals.half) }}</td>
              <td :class="$style.num">{{ formatCount(totals.quarter) }}</td>
              <td :class="$style.num">{{ formatCount(totals.petite) }}</td>
              <td :class="$style.num">{{ formatLength(totals.backLength) }}</td>
              <td v-if="showStraight" :class="$style.num">{{ formatLength(totals.straightLength) }}</td>
              <td v-if="showFrenchKnots" :class="$style.num">{{ formatCount(totals.frenchKnots) }}</td>
              <td v-if="showBeads" :class="$style.num">{{ formatCount(totals.beads) }}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </template>
    <template #footer>
      <Button :label="$t('modal-close')" color="neutral" variant="outline" @click="emit('close')" />
    </template>
  </Dialog>
</template>

<style module>
.dialog[data-slot="content"] {
  width: min(56rem, 95vw);
  max-width: none;
}

.scroll {
  max-height: 60vh;
  overflow: auto;
}

.table {
  width: 100%;
  border-collapse: collapse;

  font-size: var(--text-sm);

  th,
  td {
    padding: calc(var(--spacing) * 1) calc(var(--spacing) * 2);
    border-bottom: 1px solid var(--border-color-default);

    text-align: left;
    white-space: nowrap;
  }

  th {
    position: sticky;
    top: 0;

    background-color: var(--background-color-default);

    font-weight: 600;
  }

  tfoot td {
    border-bottom: none;

    font-weight: 600;
  }
}

.num {
  text-align: right !important;
  font-variant-numeric: tabular-nums;
}

.swatch {
  display: inline-block;
  width: calc(var(--spacing) * 4);
  height: calc(var(--spacing) * 4);
  border: 1px solid var(--border-color-default);
  border-radius: var(--radius-sm);
  vertical-align: middle;
}
</style>
