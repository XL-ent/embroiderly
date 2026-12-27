import { useOverlay } from "@embroiderly/ui";

import { createSharedComposable } from "@vueuse/core";
import { defineAsyncComponent } from "vue";

const ImageImportModal = defineAsyncComponent(() => import("~/components/image-import/ImageImportModal.vue"));

const PdfExportModal = defineAsyncComponent(() => import("~/pdf-export/components/PdfExportModal.vue"));

const PatternImageModal = defineAsyncComponent(() => import("~/components/pattern-image/PatternImageModal.vue"));

const PatternInfoModal = defineAsyncComponent(() => import("~/components/pattern-info/PatternInfoModal.vue"));
const SaveToCollectionModal = defineAsyncComponent(
  () => import("~/components/save-to-collection/SaveToCollectionModal.vue"),
);
const FabricModal = defineAsyncComponent(() => import("~/fabric/components/FabricModal.vue"));
const FabricColorsModal = defineAsyncComponent(() => import("~/fabric/components/FabricColorsModal.vue"));
const FlossUsageModal = defineAsyncComponent(() => import("~/components/floss-usage/FlossUsageModal.vue"));
const GridModal = defineAsyncComponent(() => import("~/components/grid/GridModal.vue"));

export const useEditorModals = createSharedComposable(() => {
  const overlay = useOverlay();
  return {
    imageImportModal: overlay.create(ImageImportModal),

    pdfExportModal: overlay.create(PdfExportModal),
    patternImageModal: overlay.create(PatternImageModal),

    patternInfoModal: overlay.create(PatternInfoModal),
    saveToCollectionModal: overlay.create(SaveToCollectionModal),
    fabricModal: overlay.create(FabricModal),
    fabricColorsModal: overlay.create(FabricColorsModal),
    gridModal: overlay.create(GridModal),
    flossUsageModal: overlay.create(FlossUsageModal),
  };
});
