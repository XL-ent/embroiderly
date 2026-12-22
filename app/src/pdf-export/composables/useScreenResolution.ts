import { invoke } from "@tauri-apps/api/core";

import { useDevicePixelRatio, useEventListener, useLocalStorage } from "@vueuse/core";
import { computed, ref } from "vue";

import { LoggerService } from "~/services/";

import { cssPixelsPerInch, isPlausibleDpi } from "../lib/preview-zoom/";

/**
 * The real resolution of the screen, needed to show pages at their real size.
 * The one calibrated by the user wins over the one reported by the monitor.
 */
export function useScreenResolution() {
  const { pixelRatio } = useDevicePixelRatio();

  /** Physical pixels per inch by screen, since the window may be moved between monitors. */
  const calibrations = useLocalStorage<Record<string, number>>("embroiderly-screen-calibration", {});
  const screenKey = ref("");
  const reported = ref<number>();

  async function refresh() {
    const { width, height } = window.screen;
    screenKey.value = `${Math.round(width * devicePixelRatio)}x${Math.round(height * devicePixelRatio)}`;
    if (!__TAURI__) return;
    try {
      const dpi = await invoke<number | null>("monitor_dpi");
      reported.value = dpi !== null && isPlausibleDpi(dpi) ? dpi : undefined;
    } catch (err) {
      LoggerService.warn(`Failed to get the monitor resolution: ${err}`);
    }
  }
  void refresh();
  // The window may get to another monitor.
  useEventListener(window, ["resize", "focus"], () => void refresh());

  const calibrated = computed(() => calibrations.value[screenKey.value]);

  /** CSS pixels per inch of the screen. Setting it calibrates the current screen. */
  const pxPerInch = computed({
    get: () => cssPixelsPerInch(calibrated.value ?? reported.value, pixelRatio.value),
    set: (value) => {
      calibrations.value = { ...calibrations.value, [screenKey.value]: value * pixelRatio.value };
    },
  });

  const isCalibrated = computed(() => calibrated.value !== undefined);
  function resetCalibration() {
    const { [screenKey.value]: _, ...rest } = calibrations.value;
    calibrations.value = rest;
  }

  return { pxPerInch, isCalibrated, resetCalibration };
}
