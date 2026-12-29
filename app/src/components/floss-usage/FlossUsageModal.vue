<script setup lang="ts">
import { Button, Dialog, FormField, InputNumber, Select, Tabs } from "@embroiderly/ui";
import type { TabsItem } from "@embroiderly/ui";

import { computed, ref } from "vue";

import { useI18n } from "~/composables/";
import {
  AIDA_COUNTS,
  DEFAULT_FLOSS_ESTIMATE_SETTINGS,
  calculateFlossUsage,
  estimateFloss,
  roundThreadLength,
} from "~/lib/pattern/";
import type { FlossEstimateSettings, Pattern } from "~/lib/pattern/";
import { useSettingsStore } from "~/settings/";

const props = defineProps<{ pattern: Pattern }>();
const emit = defineEmits<{ close: [] }>();

const { fluent } = useI18n();
const settingsStore = useSettingsStore();

// The fabric count only changes the estimate here, it doesn't change the pattern.
const fabricCount = ref(props.pattern.fabric.count);
const fabricCountOptions = computed(() =>
  [...new Set([...AIDA_COUNTS, 22, props.pattern.fabric.count])].sort((a, b) => a - b),
);

const roundingOptions = computed(() => [
  { label: fluent.$t("floss-estimate-rounding-half"), value: "half" },
  { label: fluent.$t("floss-estimate-rounding-whole"), value: "whole" },
]);

const estimateSettings = computed(() => ({ ...DEFAULT_FLOSS_ESTIMATE_SETTINGS, ...settingsStore.flossEstimate }));
function updateSetting<K extends keyof FlossEstimateSettings>(key: K, value: FlossEstimateSettings[K]) {
  settingsStore.flossEstimate = { ...estimateSettings.value, [key]: value };
}
function resetSettings() {
  settingsStore.flossEstimate = { ...DEFAULT_FLOSS_ESTIMATE_SETTINGS };
}

// The same stitches as in the chart: without hidden layers and stitches covered by upper layers.
const visibleLayers = computed(() => [props.pattern.layers.flattenVisible()]);

const rows = computed(() => {
  const { palette } = props.pattern;
  // Line lengths depend on the fabric count, so stitches are counted for the selected one.
  const usage = calculateFlossUsage(palette.length, visibleLayers.value, fabricCount.value);
  const estimate = estimateFloss(usage, fabricCount.value, estimateSettings.value);
  return palette.itemsInVisualOrder.map((item) => ({
    item,
    usage: usage[item.index]!,
    estimate: estimate[item.index]!,
  }));
});

const estimateTotals = computed(() => {
  const sum = { meters: 0, yards: 0, skeinsToBuy: 0 };
  for (const { estimate } of rows.value) {
    sum.meters += estimate.meters;
    sum.yards += estimate.yards;
    sum.skeinsToBuy += estimate.skeinsToBuy;
  }
  return sum;
});

const tabs = computed<TabsItem[]>(() => [
  { label: fluent.$t("floss-usage-tab-stitches"), slot: "stitches" },
  { label: fluent.$t("floss-usage-tab-by-fabric"), slot: "by-fabric" },
]);

// Thread use of every color for every Aida count, so it can be compared or put into a listing.
const byFabric = computed(() => {
  const { palette } = props.pattern;
  const perCount = AIDA_COUNTS.map((count) =>
    estimateFloss(calculateFlossUsage(palette.length, visibleLayers.value, count), count, estimateSettings.value),
  );
  const rows = palette.itemsInVisualOrder.map((item) => ({
    item,
    estimates: perCount.map((estimates) => estimates[item.index]!),
  }));
  const totals = perCount.map((estimates) => {
    const sum = { meters: 0, yards: 0, skeinsToBuy: 0 };
    for (const estimate of estimates) {
      sum.meters += estimate.meters;
      sum.yards += estimate.yards;
      sum.skeinsToBuy += estimate.skeinsToBuy;
    }
    return sum;
  });
  return { rows, totals };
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
const formatThread = (value: number) => (value ? roundThreadLength(value).toFixed(1) : "");
const formatSkeins = (value: number) => (value ? value.toString() : "");
</script>

<template>
  <Dialog :title="$t('floss-usage')" :class="$style.dialog">
    <template #body>
      <div :class="$style.settings">
        <FormField :label="$t('floss-estimate-fabric-count')">
          <Select v-model="fabricCount" :items="fabricCountOptions" />
        </FormField>
        <FormField :label="$t('floss-estimate-cross-strands')">
          <InputNumber
            :model-value="estimateSettings.crossStrands"
            :min="1"
            :max="6"
            @update:model-value="updateSetting('crossStrands', $event ?? 2)"
          />
        </FormField>
        <FormField :label="$t('floss-estimate-line-strands')">
          <InputNumber
            :model-value="estimateSettings.lineStrands"
            :min="1"
            :max="6"
            @update:model-value="updateSetting('lineStrands', $event ?? 1)"
          />
        </FormField>
        <FormField :label="$t('floss-estimate-skein-strands')">
          <InputNumber
            :model-value="estimateSettings.skeinStrands"
            :min="1"
            :max="12"
            @update:model-value="updateSetting('skeinStrands', $event ?? 6)"
          />
        </FormField>
        <FormField :label="$t('floss-estimate-skein-length')">
          <InputNumber
            :model-value="estimateSettings.skeinLength"
            :min="1"
            :max="100"
            :step="0.5"
            :format-options="{ maximumFractionDigits: 1 }"
            @update:model-value="updateSetting('skeinLength', $event ?? 8)"
          />
        </FormField>
        <FormField :label="$t('floss-estimate-reserve')">
          <InputNumber
            :model-value="estimateSettings.reserve"
            :min="0"
            :max="200"
            :step="5"
            @update:model-value="updateSetting('reserve', $event ?? 15)"
          />
        </FormField>
        <FormField :label="$t('floss-estimate-rounding')">
          <Select
            :model-value="estimateSettings.rounding"
            :items="roundingOptions"
            @update:model-value="updateSetting('rounding', ($event ?? 'whole') as FlossEstimateSettings['rounding'])"
          />
        </FormField>
        <Button :label="$t('floss-estimate-reset')" color="neutral" variant="ghost" size="sm" @click="resetSettings" />
      </div>
      <Tabs :items="tabs" color="neutral" size="sm">
        <template #stitches>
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
                  <th :class="$style.num">{{ $t("floss-estimate-meters") }}</th>
                  <th :class="$style.num">{{ $t("floss-estimate-yards") }}</th>
                  <th :class="$style.num">{{ $t("floss-estimate-skeins") }}</th>
                  <th>{{ $t("floss-usage-description") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="{ item, usage, estimate } in rows" :key="item.index">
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
                  <td :class="$style.num">{{ formatThread(estimate.meters) }}</td>
                  <td :class="$style.num">{{ formatThread(estimate.yards) }}</td>
                  <td :class="$style.num">{{ formatSkeins(estimate.skeinsToBuy) }}</td>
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
                  <td :class="$style.num">{{ formatThread(estimateTotals.meters) }}</td>
                  <td :class="$style.num">{{ formatThread(estimateTotals.yards) }}</td>
                  <td :class="$style.num">{{ formatSkeins(estimateTotals.skeinsToBuy) }}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </template>

        <template #by-fabric>
          <div :class="$style.scroll">
            <table :class="$style.table">
              <thead>
                <tr>
                  <th />
                  <th>{{ $t("floss-usage-type") }}</th>
                  <th>{{ $t("floss-usage-number") }}</th>
                  <th v-for="count in AIDA_COUNTS" :key="count" :class="$style.num">
                    {{ $t("floss-usage-aida-meters", { count }) }}
                  </th>
                  <th>{{ $t("floss-usage-description") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="{ item, estimates } in byFabric.rows" :key="item.index">
                  <td><span :class="$style.swatch" :style="{ backgroundColor: item.hex }" /></td>
                  <td>{{ item.brand }}</td>
                  <td>{{ item.number }}</td>
                  <td v-for="(estimate, i) in estimates" :key="AIDA_COUNTS[i]" :class="$style.num">
                    {{ formatThread(estimate.meters) }}
                  </td>
                  <td>{{ item.name }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td />
                  <td colspan="2">{{ $t("floss-usage-total-meters") }}</td>
                  <td v-for="(total, i) in byFabric.totals" :key="AIDA_COUNTS[i]" :class="$style.num">
                    {{ formatThread(total.meters) }}
                  </td>
                  <td />
                </tr>
                <tr>
                  <td />
                  <td colspan="2">{{ $t("floss-usage-total-yards") }}</td>
                  <td v-for="(total, i) in byFabric.totals" :key="AIDA_COUNTS[i]" :class="$style.num">
                    {{ formatThread(total.yards) }}
                  </td>
                  <td />
                </tr>
                <tr>
                  <td />
                  <td colspan="2">{{ $t("floss-usage-total-skeins") }}</td>
                  <td v-for="(total, i) in byFabric.totals" :key="AIDA_COUNTS[i]" :class="$style.num">
                    {{ formatSkeins(total.skeinsToBuy) }}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </template>
      </Tabs>
      <p :class="$style.note">{{ $t("floss-estimate-note") }}</p>
    </template>
    <template #footer>
      <Button :label="$t('modal-close')" color="neutral" variant="outline" @click="emit('close')" />
    </template>
  </Dialog>
</template>

<style module>
.dialog[data-slot="content"] {
  width: min(72rem, 95vw);
  max-width: none;
}

.settings {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--spacing) * 3);
  align-items: flex-end;

  margin-bottom: calc(var(--spacing) * 3);

  & > * {
    width: 8rem;
  }

  & > button {
    width: auto;
  }
}

.note {
  margin-top: calc(var(--spacing) * 2);

  font-size: var(--text-xs);

  color: var(--text-color-muted);
}

.scroll {
  overflow: auto;

  max-height: 60vh;
}

.table {
  border-collapse: collapse;

  width: 100%;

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

    font-weight: 600;

    background-color: var(--background-color-default);
  }

  tfoot td {
    border-bottom: none;

    font-weight: 600;
  }
}

.num {
  font-variant-numeric: tabular-nums;
  text-align: right !important;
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
