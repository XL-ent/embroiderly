## Terms.

-app-name = Embroiderly

## Application credits.

app-credits = Developed with love in Ukraine { $tryzub }

## Application menu.

app-menu-open = Open application menu

app-menu-file = File
app-menu-file-open = Open
app-menu-file-open-demo = Open demo pattern
app-menu-file-create = Create
app-menu-file-save = Save
app-menu-file-save-as = Save As
app-menu-file-import = Import
app-menu-file-import-image = Image
app-menu-file-export = Export
app-menu-file-export-image = Chart Image
app-menu-file-close = Close pattern
app-menu-file-new-window = New window
app-menu-file-move-to-new-window = Open in new window
app-menu-file-close-window = Close window
app-menu-file-quit = Quit { -app-name }

app-menu-pattern = Pattern

app-menu-selection = Selection
selection-tool-rectangle = Rectangular selection
selection-tool-lasso = Lasso selection
selection-tool-magic-wand = Magic wand (Ctrl: the whole color)
selection-select-all = Select all
selection-deselect = Deselect
selection-invert = Invert selection
selection-delete = Delete selected
selection-flip-horizontal = Flip horizontally
selection-flip-vertical = Flip vertically
selection-fill = Fill with the selected color

selection-tool-move = Move selected crosses
selection-rotate = Rotate 90° clockwise
selection-copy = Copy
selection-cut = Cut
selection-paste = Paste

app-menu-tools = Tools

app-menu-window = Window
app-menu-window-layout-single = One pattern
app-menu-window-layout-columns = Side by side
app-menu-window-layout-rows = One under another

toolbar = Toolbar
toolbar-show-all = Show all
toolbar-reset-layout = Reset layout
toolbar-move-group = Drag to move the group: { $group }
toolbar-stitches = Stitches
toolbar-export-oxs = Export to OXS
toolbar-export-pdf = Export to PDF
toolbar-export-image = Export chart as image
toolbar-import-image = Import image
toolbar-layout-single = Layout: one pattern
toolbar-layout-columns = Layout: side by side
toolbar-layout-rows = Layout: one under another

app-menu-help = Help
app-menu-help-about = About
app-menu-help-guide = Guide
app-menu-help-open-logs = Open log folder (for a bug report)
app-menu-help-license = License

app-menu-manage = Manage

app-fullscreen-enter = Enter fullscreen
app-fullscreen-exit = Exit fullscreen

## Window controls.

window-minimize = Minimize
window-maximize = Maximize
window-restore = Restore
window-close = Close

## Editing history.

history-undo = Undo
history-redo = Redo

## Modal actions.

modal-create = Create
modal-copy = Copy
modal-save = Save

modal-cancel = Cancel
modal-close = Close

## Confirmation dialog buttons.

confirm-ok = OK
confirm-yes = Yes
confirm-no = No

## Generic labels.

choose-file = Choose File

files-group-system = System
files-group-custom = Custom

## Generic error label.

error = Error

## Demo patterns.

demo-pattern-piggies = Piggies
demo-pattern-festive-capy = Festive Capy
demo-pattern-pumpkin-cupcake = Pumpkin Cupcake
demo-pattern-whisper-of-the-board = The Whisper of the Board

## System info.

system-info =
  .title = System Information
  .description =
    { -app-name } version: { $appVersion } ({ $gitBranch }@{ $gitCommit }, { DATETIME($gitDate, dateStyle: "long") })
    Operating System: { $os } { $osVersion }
    Browser: { $browser } { $browserVersion }

## Startup notifications.

startup-file-association-failure = Failed to open the target pattern file: { $filePath }.
startup-template-failure = Failed to load a custom pattern template: { $filePath }.

## Unsaved changes dialog.

unsaved-changes =
  .title = Unsaved Changes
  .description =
    The "{ $pattern }" pattern has unsaved changes.
    Do you want to save it before closing?

## Pattern save/export notifications.

pattern-open-unsupported-type = This pattern type is not supported.
pattern-save-unsupported-type =
  This pattern type is not supported for saving.
  Please, save the pattern using the "{ app-menu-file-save-as }" or "{ app-menu-file-export }" options.

pattern-save-success = Pattern Saved
pattern-save-failure = Pattern Save Failed

pattern-export-success = Pattern Exported
pattern-export-failure = Pattern Export Failed

## Guided tour.

tour-offer =
  .title = Welcome to { -app-name }!
  .description =
    Would you like to take a guided tour on how to start working in { -app-name }?
    It won't take much time.

tour-edit-palette =
  .title = Step 1 — Edit the Palette
  .description = Click the "Edit Palette" button to switch to editing mode and open the palette catalog.

tour-add-color =
  .title = Step 2 — Pick a Color
  .description = Double-click any color to add it to your working palette.

tour-save-palette =
  .title = Step 3 — Save the Palette
  .description = Click "Save Palette" to finish editing and return to the canvas.

tour-toolbar =
  .title = Step 4 — Stitch Tools
  .description = Pick a stitch type here. Each tool lets you draw a different kind of stitch on the canvas.

tour-canvas =
  .title = Step 5 — The Canvas
  .description = This is where your design your patterns. Click anywhere on the canvas to draw a stitch using the selected tool and color.

tour-canvas-panel =
  .title = Step 6 — Canvas Options
  .description = In this panel, you can switch the display mode, toggle the grid, rulers, and symbols, and manage layers.

tour-finish =
  .title = You're All Set!
  .description = You can now start creating beautiful patterns in { -app-name }.

tour-skip = Skip
tour-start = Take Tour
tour-next = Next
tour-done = Done

## Welcome panel.

welcome = Welcome to { -app-name }!

welcome-get-started =
  { $button-open } or { $button-create } to get started.
  .button-open-label = Open a pattern
  .button-create-label = create a new one
welcome-get-started-dnd = Or drag and drop pattern files here.

welcome-section-starting = Start
welcome-open-pattern = Open Pattern
welcome-create-pattern = Create Pattern

welcome-section-customization = Customize
welcome-customization-settings-title = Settings
welcome-customization-settings-description = Customize { -app-name } according to your preferences.

welcome-section-info = Learn More
welcome-info-docs-title = Documentation
welcome-info-docs-description = Learn how to use { -app-name } by reading our guide.

welcome-section-help = Get Help
welcome-help-tg = Telegram Chat
welcome-help-fb = Facebook Group

## Application settings.

settings = Settings

settings-reset = Reset to defaults
settings-reset-confirm =
  .title = Settings Reset
  .description = Are you sure you want to reset all settings to their default values?

settings-interface = Interface

settings-theme = Theme
settings-theme-dark = Dark
settings-theme-light = Light
settings-theme-system = System

settings-scale = Scale
settings-scale-xx-small = Smallest
settings-scale-x-small = Smaller
settings-scale-small = Small
settings-scale-medium = Medium
settings-scale-large = Large
settings-scale-x-large = Larger
settings-scale-xx-large = Largest

settings-language = Language

settings-startup = Startup

settings-startup-action = Open on Startup
settings-startup-action-nothing = Nothing
settings-startup-action-new-pattern = New Pattern
settings-startup-action-custom-template = Custom Template

settings-startup-template-path = Template File

settings-workarea = Working Area

settings-workarea-rendering-antialias =
  .label = Antialiasing
  .description = This setting requires a restart.

settings-workarea-viewport-wheel-action = Mouse Wheel Action
settings-workarea-viewport-wheel-action-zoom = Zoom
settings-workarea-viewport-wheel-action-scroll = Scroll

settings-workarea-pattern-layer-layout = Layer Layout
settings-workarea-pattern-layer-layout-stitch-type = By Stitch Type
settings-workarea-pattern-layer-layout-layer-order = By Layer Order

settings-updater = Updater

settings-updater-auto-check =
  .label = Automatically check for updates
  .description = If enabled, { -app-name } will automatically check for updates on startup. Requires a restart.

settings-telemetry = Telemetry

settings-telemetry-diagnostics =
  .label = Allow collecting diagnostics reports
  .description = Help improve the stability of { -app-name } by automatically sending diagnostic reports when errors occur or the application is crashed.

settings-telemetry-metrics =
  .label = Allow collecting metrics
  .description = Help improve { -app-name } by sending anonymized application usage data.

settings-other = Other

settings-autosave-interval =
  .label = Autosave Interval
  .description = If set to 0, autosave is disabled.

settings-show-open-demo-pattern-option = Show "Open demo pattern" option in the "File" menu

settings-use-palitem-color-for-stitch-tools = Use palette item color for stitch tools
settings-export-for-studio =
  .label = Update the export for the studio after saving a pattern
  .description = Only for patterns already exported with the “For Studio” button of the PDF export window.

## Telemetry prompt.

telemetry-prompt = Help Improve { -app-name }
telemetry-prompt-notice = * You can change your selection at any time in Settings.
telemetry-prompt-reject = No, thanks
telemetry-prompt-accept = Enable

## Application updater.

updater-check-for-updates = Check for Updates
updater-update-now = Update Now

updater-update-available-desktop =
  .title = Update Available
  .description =
    A new version of { -app-name } is available!
    Your current version: { $currentVersion }. The latest version: { $version } dated { DATETIME($date, dateStyle: "long") }.
    Do you want to download and install it now?
updater-update-available-pwa =
  .title = Update Available
  .description = A new version of { -app-name } is ready to install! Reload now to apply the update?

updater-no-updates-available =
  .title = No Update Available
  .description = There are currently no updates available.

updater-unsaved-changes =
  .title = Unsaved Changes
  .description = The update cannot be installed until you save and close all open patterns.

## Canvas panel.

canvas-panel = Canvas Panel

canvas-panel-collapse = Collapse canvas panel
canvas-panel-expand = Expand canvas panel

## Canvas view options.

canvas-view-mix = Mixed view
canvas-view-solid = Solid view
canvas-view-stitches = Stitches view
canvas-view-gaps = Gaps between stitches

canvas-symbols = Symbols
canvas-grid = Grid
canvas-rulers = Rulers

## Canvas zoom controls.

canvas-zoom-in = Zoom In
canvas-zoom-out = Zoom Out

canvas-zoom-fit = Fit
canvas-zoom-fit-width = Fit Width
canvas-zoom-fit-height = Fit Height

## Canvas layers.

canvas-layers = Layers
canvas-layers-reference-image = Reference Image
canvas-layers-full-stitches = Full Stitches
canvas-layers-petite-stitches = Petite Stitches
canvas-layers-half-stitches = Half Stitches
canvas-layers-quarter-stitches = Quarter Stitches
canvas-layers-back-stitches = Back Stitches
canvas-layers-straight-stitches = Straight Stitches
canvas-layers-french-knots = French Knots
canvas-layers-beads = Beads

canvas-layers-placeholder = Layer { $index }

canvas-layers-add = Add Layer
canvas-layers-remove = Remove Layer "{ $name }"
canvas-layers-remove-confirm =
  .title = Remove Layer
  .description = Are you sure you want to remove the layer "{ $name }"? This action can be undone.

## Canvas context menu.

canvas-ctx-menu-tools = Tools

canvas-ctx-menu-image = Reference Image
canvas-ctx-menu-image-set = Set Reference Image
canvas-ctx-menu-image-remove = Remove Reference Image
canvas-ctx-menu-crop-to-design = Crop to Design
canvas-ctx-menu-crop-to-design-nothing = Nothing to crop: there are no empty rows or columns around the design.
canvas-ctx-menu-remove-guides = Remove All Guides

## Canvas notifications.

canvas-symbol-fonts-load-failure =
  .title = Failed to load symbol fonts
  .description =
    Failed to load symbol fonts: { $fonts }.
    Some symbols may display incorrectly.

## Pattern information.

pattern-info = Pattern Information

pattern-info-title = Title
pattern-info-author = Author
pattern-info-copyright = Copyright
pattern-info-description = Description
pattern-info-publishing = Publishing
pattern-info-sku = SKU
pattern-info-collection = Collection
pattern-info-set = Set
pattern-info-level = Difficulty
pattern-info-level-none = Not set
pattern-info-level-option = { $level ->
   [1] Level { $level }/{ $max } · Beginner
   [2] Level { $level }/{ $max } · Easy
   [3] Level { $level }/{ $max } · Intermediate
   [4] Level { $level }/{ $max } · Advanced
   [5] Level { $level }/{ $max } · Expert
  *[other] Level { $level }/{ $max }
  }
pattern-info-level-label = Difficulty name
pattern-info-level-label-placeholder = e.g. Beginner
pattern-info-materials = Materials
pattern-info-contacts = Contacts
pattern-info-contacts-hint = Shop, e-mail, social networks, one per line.
pattern-info-qr = QR code
pattern-info-qr-hint = An image (PNG, JPG, SVG). The template places it on the page.
pattern-info-image-choose = Choose image…
pattern-info-image-replace = Replace…
pattern-info-image-remove = Remove
pattern-info-cover = Cover
pattern-info-cover-hint = A ready image for the whole first page (PNG, JPG), preferably with the proportions of the paper.
pattern-info-set-image = Set picture
pattern-info-set-image-hint = The other patterns of the set, to promote them.
pattern-info-banner = Collection banner
pattern-info-banner-hint = A wide strip with the works of the collection, under the chart.
pattern-info-suggested = auto, check it

## Fabric properties.

pattern-creation = New Pattern
fabric-properties = Fabric Properties

fabric-size = Size
fabric-width = Width
fabric-height = Height

# Use non-breaking space (\u00A0) to prevent text from jumping when changing fabric size.
# Example: "Size (WxH): 100x100 stitches, 4.00x4.00 inches (100x100 mm)".
fabric-total-size =
  Size{"\u00A0"}(WxH): { $width }x{ $height }{"\u00A0"}stitches,
  { NUMBER($widthInches, maximumFractionDigits: 2) }x{ NUMBER($heightInches, maximumFractionDigits: 2) }{"\u00A0"}inches
  ({ NUMBER($widthMm, maximumFractionDigits: 0) }x{ NUMBER($heightMm, maximumFractionDigits: 0) }{"\u00A0"}mm)

unit-stitches = stitches
unit-inches = inches
unit-mm = mm

fabric-count = Count
fabric-count-and-kind = Count & Kind

fabric-kind = Kind
fabric-kind-aida = Aida
fabric-kind-evenweave = Evenweave
fabric-kind-linen = Linen

fabric-color = Color
fabric-selected-color = Selected color: { $color }

fabric-colors = Fabric Colors
fabric-colors-add = Add color
fabric-colors-delete = Delete color
fabric-colors-new-color = New Color
fabric-colors-name = Name
fabric-colors-color = Color
fabric-colors-restore-default = Restore default set
fabric-colors-invalid-names = Every color must have a unique, non-empty name.
fabric-colors-save-success = Fabric colors saved.

fabric-colors-restore-confirm =
  .title = Restore Default Fabric Colors
  .description = Are you sure you want to restore the default fabric color set? Your custom colors will be lost.

fabric-colors-discard-confirm =
  .title = Discard Changes
  .description = You have unsaved changes to the fabric colors. Do you want to discard them?

## Floss usage.

floss-usage = Floss Usage
floss-usage-type = Type
floss-usage-number = Number
floss-usage-full = Full
floss-usage-half = Half
floss-usage-quarter = Quarter
floss-usage-petite = Petite
floss-usage-back = Back (cm)
floss-usage-straight = Straight (cm)
floss-usage-french-knots = French knots
floss-usage-beads = Beads
floss-usage-description = Description
floss-usage-total = Total
floss-usage-tab-stitches = Stitches and skeins
floss-usage-tab-by-fabric = By fabric count
floss-usage-aida-meters = Aida { $count } (m)
floss-usage-total-meters = Total, m
floss-usage-total-yards = Total, yd
floss-usage-total-skeins = Skeins
floss-estimate-fabric-count = Fabric count
floss-estimate-cross-strands = Strands (cross)
floss-estimate-line-strands = Strands (back)
floss-estimate-skein-strands = Strands in skein
floss-estimate-skein-length = Skein length (m)
floss-estimate-reserve = Reserve (%)
floss-estimate-rounding = Round skeins
floss-estimate-rounding-half = Up to ½
floss-estimate-rounding-whole = Up to 1
floss-estimate-reset = Reset
floss-estimate-meters = Thread (m)
floss-estimate-yards = Thread (yd)
floss-estimate-skeins = Skeins
floss-estimate-note = Thread length is the length of a full skein thread (all strands). It is an estimate: the reserve covers tails, starts and travelling on the back. The fabric count here doesn't change the pattern.

## Grid properties.

grid-properties = Grid Properties

grid-major-lines-interval =Major Lines Interval

grid-major-lines = Major Lines
grid-minor-lines = Minor Lines

grid-color = Color
grid-thickness = Thickness
grid-pixel-line =
  .label = Pixel Line
  .description = If enabled, the grid line will always be drawn as a 1px line regardless of the specified thickness or the canvas zoom.

## Palette panel.

palette-panel = Palette Panel

palette-panel-collapse = Collapse palette panel
palette-panel-expand = Expand palette panel

## Working palette.

palette-size = Palette: { $size ->
  [0] empty
  [one] { $size } color
  *[other] { $size } colors
}
palette-empty = The palette is empty

palette-edit = Edit Palette
palette-highlight-selected-color = Highlight Selected Color
palette-floss-usage = Floss Usage…
palette-save = Save Palette
palette-panel-menu = Palette menu

## Palette toolbar.

palette-toolbar-eraser = Eraser
palette-toolbar-cursor = Cursor
palette-toolbar-eyedropper = Eyedropper
palette-toolbar-bucket = Bucket: recolor crosses (Ctrl: the whole color)

## Palette display options.

palette-display-options = Display Settings

palette-columns-number = Number of columns
palette-color-only = Color only
palette-show-stitch-symbols = Show stitch symbols
palette-contrast-stitch-symbols = Contrasting stitch symbols
palette-show-brand = Show thread brands
palette-show-number = Show color numbers
palette-show-name = Show color names

## Palette order.

palette-order = Sort
palette-order-custom = My order
palette-order-number = Number
palette-order-saturation = Saturation

## Working palette context menu.

palette-ctx-menu-sort-by = Reorder in File and PDF
palette-ctx-menu-sort-by-brand-and-number = By Brand & Number
palette-ctx-menu-delete-selected = { $selected ->
  [0] Delete Selected
  *[other] Delete { $selected } Selected
}
palette-ctx-menu-delete-all = Delete All
palette-ctx-menu-merge-into-selected = Merge Into Selected Color…
palette-ctx-menu-delete-unused = Delete Unused Colors…

palette-merge-title = Merge Colors
palette-merge-description =
    All stitches of { $from } will get the color { $into }, and { $from } will be removed from the palette.
    Continue?
palette-delete-unused-title = Delete Unused Colors
palette-delete-unused-description = { $count ->
    [one] Delete { $count } color that has no stitches: { $colors }?
   *[other] Delete { $count } colors that have no stitches: { $colors }?
  }
palette-delete-unused-none = All palette colors are used in the pattern
palette-duplicate-color-title = Color Is Already in the Palette
palette-duplicate-color-description = { $color } is already in the palette. Use it once more?

## Palette catalog.

palette-catalog = Colors

palette-catalog-menu = Palette options
palette-catalog-menu-import-palettes = Import Palettes

palette-catalog-search =
  .placeholder = Search...

palette-catalog-import-success = Palettes imported successfully
palette-catalog-import-failure = Failed to import palettes
palette-catalog-import-failed-files =
  .title = Failed Palette Files
  .description =
    Some palette files failed to import.
    It may be due to conflicts in palette names (they must be unique) or palette files corruption.

    { $failedFilesList }

palette-catalog-load-failure = Failed to load palette { $palette }

palette-catalog-ctx-menu-replace-color = Replace Color
palette-catalog-ctx-menu-remove-color = Remove From Palette
palette-catalog-color-already-in-palette = This color is already in the palette

## Stitch symbols.

stitch-symbols = Symbols

stitch-symbols-usage = { $total ->
  [0] No symbols
  [one] { $total } symbol ({ $used } used)
  *[other] { $total } symbols ({ $used } used)
}
stitch-symbols-empty = No symbols available

stitch-symbols-menu = Symbols options
stitch-symbols-menu-import-fonts = Import Fonts

stitch-symbols-ctx-menu-set-symbol = Set Symbol
stitch-symbols-ctx-menu-unset-symbol = Unset Symbol

stitch-symbols-no-palitem-selected = No palette item selected
stitch-symbols-already-assigned = This symbol is already assigned to another palette item
stitch-symbols-duplicate-title = Symbol Is Already Used
stitch-symbols-duplicate-description = This symbol is already used by { $color }. Use it for the selected color too?

stitch-symbols-import-success = Symbol fonts imported successfully
stitch-symbols-import-failure = Failed to import symbol fonts
stitch-symbols-import-failed-files =
  .title = Failed Font Files
  .description =
    Some font files could not be imported.
    It may be due to conflicts in font family names (they must be unique), missing font family metadata, or font files corruption.

    { $failedFilesList }

stitch-symbols-load-failure = Failed to load font { $font }

## Stitch names.

stitch-full = Full Stitch

stitch-petite = Petite Stitch
stitch-petite-tl = Top Left Petite
stitch-petite-tr = Top Right Petite
stitch-petite-br = Bottom Right Petite
stitch-petite-bl = Bottom Left Petite

stitch-half = Half Stitch
stitch-half-forward = Forward Half
stitch-half-backward = Backward Half

stitch-quarter = Quarter Stitch
stitch-quarter-tl = Top Left Quarter
stitch-quarter-tr = Top Right Quarter
stitch-quarter-br = Bottom Right Quarter
stitch-quarter-bl = Bottom Left Quarter

stitch-line = Line Stitches
stitch-back = Back Stitch
stitch-straight = Straight Stitch

stitch-node = Node Stitches
stitch-french-knot = French Knot
stitch-bead = Bead

## Image importing.

image-import = Image Import

image-import-import-image = Import Image
image-import-close = Close Import

image-import-palette = Palette
image-import-palette-size = Max. Palette Size

image-import-recolor = Recolor an Area
image-import-recolor-hint = Select an area of the pattern, then pick a color for it from the pattern.
image-import-recolor-color-hint = Pick a color from the pattern with the eyedropper.
image-import-recolor-adjust-hint = Adjust the look of the area with the sliders.
image-import-recolor-modifiers-hint = Shift adds to the area, Alt subtracts from it, Esc drops the selection.
image-import-recolor-lasso = Lasso
image-import-recolor-lasso-hint = Draw around the area with the mouse.
image-import-recolor-wand = Wand
image-import-recolor-wand-hint = Click a detail to select the adjacent stitches of similar colors. With Ctrl, all of them in the pattern.
image-import-recolor-tolerance = Wand Tolerance
image-import-recolor-border = Border, stitches:
image-import-recolor-shrink = Shrink the area by one stitch
image-import-recolor-grow = Expand the area by one stitch
image-import-recolor-eyedropper = Eyedropper
image-import-recolor-eyedropper-hint = Click a stitch of the color you want.
image-import-recolor-no-color = No color
image-import-recolor-strength = Strength
image-import-recolor-shading = Light and Shadow
image-import-recolor-shades = Shades
image-import-recolor-palette-only = Only colors from the palette
image-import-recolor-done = Done
image-import-recolor-remove = Remove Area

image-import-crop = Crop
image-import-crop-hint = The whole image is used.
image-import-crop-area = Area: { $width } × { $height } px.
image-import-crop-edit = Crop
image-import-crop-reset = Reset
image-import-crop-drag-hint = Select an area with the mouse or drag the frame edges, then press “Crop”.
image-import-adjustments = Image Colors
image-import-adjustments-brightness = Brightness
image-import-adjustments-contrast = Contrast
image-import-adjustments-saturation = Saturation
image-import-adjustments-reset = Reset
image-import-background = Background
image-import-background-remove = Remove background (transparent)
image-import-background-color = Background Color
image-import-background-pick = Pick a color from the image
image-import-background-pick-hint = Click the background on the image.
image-import-background-tolerance = Tolerance
image-import-background-contiguous = Only background touching the edges
image-import-view-image = Image
image-import-view-pattern = Pattern

image-import-quant = Colors Reduction
image-import-quant-sampling = Sampling Precision

image-import-dither = Dithering
image-import-dither-enable = Apply dithering
image-import-dither-error = Dithering Strength

image-import-pattern-properties = Palette size: { $paletteSize }. Total stitches: { $totalStitches }.

## PDF export.

pdf-export = PDF Export

pdf-export-close = Close Without Exporting
pdf-export-view-mode-code = Code
pdf-export-view-mode-split-view = Split view
pdf-export-view-mode-preview = Preview

pdf-export-format-heading = Heading
pdf-export-format-heading-n = Heading { $level }

pdf-export-format-bold = Bold
pdf-export-format-italic = Italic
pdf-export-format-underlined = Underlined

pdf-export-format-bulleted-list = Insert bulleted list
pdf-export-format-numbered-list = Insert numbered list

pdf-export-format-link = Insert link
pdf-export-format-link-url = URL
pdf-export-format-link-url-invalid = Invalid URL
pdf-export-format-link-display-text = Display text

pdf-export-format-image = Insert image
pdf-export-format-image-file =
  .label = File
  .description = Upload your images in the Assets panel
pdf-export-format-image-file-invalid = Select the image
pdf-export-format-image-alt = Alternative description of the image

pdf-export-format-table = Insert table
pdf-export-format-table-columns =
  .label = Columns
  .description = Type the column title and press Enter to add it.
pdf-export-format-table-columns-invalid = Specify at least one column.
pdf-export-format-table-rows = Number of rows

pdf-export-format-attach-pattern-oxs = Attach pattern in the OXS format
pdf-export-format-attach-pattern-oxs-confirmation =
  .title = Comfirm attachment
  .description =
    Do you really want to attach the pattern?
    Anyone who open the document will be able to extract the pattern file.
    You may not want to distribute paid PDFs with an attached pattern.

pdf-export-format-insert = Insert
pdf-export-format-learn-more = Learn more

pdf-export-save-template = Save Template
pdf-export-save-template-failed =
  .title = Error
  .description = Failed to save the Typst template.

pdf-export-export-document = Export Document
pdf-export-export-all = Export All
pdf-export-export-all-hint = A4, US Letter and fit to pattern, into a new “SKU Title” folder inside the chosen one. File names come from the SKU.
pdf-export-export-all-done = Saved { $count } files to the { $folder } folder
pdf-export-export-all-overwrite =
  .title = Overwrite the files?
  .description = The { $folder } folder already has: { $files }.
pdf-export-export-all-failed =
  .title = Not everything was exported
  .description = Failed:
pdf-export-studio = For Studio
pdf-export-studio-hint = Chart pages without a cover, a preview and a data file for SoftGrid Studio, into the Export folder next to the pattern. The previous export is replaced.
pdf-export-studio-save-first =
  .title = Save the pattern first
  .description = The export goes next to the pattern file, and the ID of the pattern is kept in the .embproj format. Choose where to save the pattern.
pdf-export-studio-unsaved =
  .title = Save the pattern and export?
  .description = There are unsaved changes. The { $file } file will be overwritten.
pdf-export-studio-folder =
  .title = Choose the folder of the pattern
  .description =
   Choose the folder with { $file }: Embroiderly will create the Export folder in it.
   If you choose the common folder of all your patterns, you won't be asked again.
pdf-export-studio-wrong-folder =
  .title = The pattern is not in this folder
  .description = There is no { $file } in the { $folder } folder. Nothing was exported.
pdf-export-studio-other-pattern =
  .title = Replace the export of another pattern?
  .description = The { $file } file in the Export folder belongs to another pattern with the same SKU or title.
pdf-export-studio-failed =
  .title = The export for the studio has failed
  .description = The data file was not updated.
pdf-export-studio-on-save = After every save
pdf-export-studio-on-save-hint = Every pattern already exported for the studio is exported again in the background when its changes are saved.
pdf-export-studio-updated = The export for the studio is updated
pdf-export-studio-finishing = Finishing the export for the studio…
pdf-export-studio-renamed =
  .title = The export for the studio was not updated
  .description = The SKU or the title of the pattern has changed ({ $name }). Press “For Studio” in the PDF export window.
pdf-export-export-document-failed =
  .title = Error
  .description = Failed to export the PDF document.

pdf-export-zoom = Zoom, %
pdf-export-zoom-hint = 100% is the real size of the sheet. Ctrl + mouse wheel changes the zoom by 1%.
pdf-export-calibration = Real size on this screen
pdf-export-calibration-hint = If the sheet at 100% is not as large as a real one, put a bank card against the screen and make the frame the same size.
pdf-export-calibration-card = Bank card
pdf-export-calibration-reset = Reset

pdf-export-image = Save as Image
pdf-export-image-format = Format
pdf-export-image-hint = Saves the page shown in the preview, 300 dpi.
pdf-export-image-png = PNG without background
pdf-export-image-jpeg = JPEG on white
pdf-export-image-all-pages = All pages ({ $count }), into a folder
pdf-export-image-save = Save Image
pdf-export-image-saved = Image saved, { $dpi } dpi

pdf-export-assets = Assets
pdf-export-assets-fonts = Fonts
pdf-export-assets-images = Images
pdf-export-assets-files = Other files

pdf-export-assets-add-files = Add files
pdf-export-assets-remove-file = Remove file

pdf-export-assets-file-removal =
  .title = Confirm removal
  .description = Do you really want to remove the { $fileName } file?

pdf-export-settings = Settings
pdf-export-settings-font-size = Font size
pdf-export-settings-font-ligatures =
  .label = Code character combinations (ligatures)
  .description = Convert character combinations like -> or != into single visual symbols (→ and ≠ correspondingly).
pdf-export-settings-line-wrapping = Line wrapping

pdf-export-output = Output
pdf-export-output-paper = Paper
pdf-export-output-paper-description = Margins, placement, overlap, scale and the charts to include (color, black and white) are kept separately for every paper size.
pdf-export-output-paper-a4 = A4
pdf-export-output-paper-us-letter = US Letter
pdf-export-output-paper-fit = Fit to pattern (one page)
pdf-export-output-page = Page
pdf-export-output-placement = Chart placement on the page
pdf-export-output-placement-option =
    { $value ->
        [top-left] Top left
        [top-center] Top center
        [top-right] Top right
        [center-left] Center left
        [center] Center
        [center-right] Center right
        [bottom-left] Bottom left
        [bottom-center] Bottom center
       *[bottom-right] Bottom right
    }
pdf-export-output-scaling = Scale
pdf-export-output-scale-mode-percent = Percent of the real size
pdf-export-output-scale-mode-mm = Cell size in mm
pdf-export-output-cell-size = Cell size, mm
pdf-export-output-grid = Grid
pdf-export-output-grid-numbers = Grid numbers
pdf-export-output-grid-numbers-contour = Along the chart outline
pdf-export-output-grid-numbers-frame = Top and left on every page
pdf-export-output-minor-lines = Minor lines: color and width, mm
pdf-export-output-major-lines = Major lines (every 10): color and width, mm
pdf-export-output-center-lines = Center lines
pdf-export-output-center-lines-style = Center lines and chart outline: color and width, mm
pdf-export-output-charts = Charts
pdf-export-output-scale = Scale, %
pdf-export-output-scale-description = 100% = the real size of the embroidery for the fabric count (e.g. 1.81 mm per cell on 14 count).
pdf-export-output-margin = Page margins, mm
pdf-export-output-margins-lock = Change all margins together
pdf-export-output-margins-unlock = Change each margin on its own
pdf-export-output-margin-side = { $key ->
  *[marginTop] Top
   [marginRight] Right
   [marginBottom] Bottom
   [marginLeft] Left
}
pdf-export-output-label-size = Grid numbers size, pt
pdf-export-output-overlap = Overlap between pages, cells
pdf-export-output-color-chart = Color chart
pdf-export-output-mono-chart = Black and white chart
pdf-export-output-template-outdated = The current template does not read these settings. Reset it to the default one to use them.
pdf-export-design = Design
pdf-export-design-hint = Texts, pictures and sizes that the template lets you change. Pictures come from the template (preset) assets.
pdf-export-design-no-image = No picture
pdf-export-output-reset-template = Reset template
pdf-export-output-reset-template-hint = Replace the template code with the latest default one (to get new features of the export).
pdf-export-output-reset-template-confirmation =
  .title = Reset template
  .description = The template code will be replaced with the default one. Your changes will be lost after saving. Continue?

pdf-export-unsaved-changes =
  .title = Unsaved Changes
  .description = The PDF template has unsaved changes. Do you want to save it before closing?

pdf-export-preset = Preset
pdf-export-preset-custom = The pattern's own template
pdf-export-preset-builtin = Embroiderly (default)
pdf-export-preset-option = { $name } · v{ $version }{ $matches ->
    [yes] {" "}· fits the size
   *[no] {""}
  }
pdf-export-preset-more = More preset actions
pdf-export-preset-status-custom = The pattern has its own template, not from the library.
pdf-export-preset-status-same = Same as the preset.
pdf-export-preset-status-changed = Changed in this pattern: { $settings ->
    [0] {""}
    [one] { $settings } setting
   *[other] { $settings } settings
  }{ $template ->
    [yes] { $settings ->
        [0] the template
       *[other] {", "}the template
      }
   *[no] {""}
  }.
pdf-export-preset-updated-since = The preset was updated from v{ $from } to v{ $to }.
pdf-export-preset-update = Update preset
pdf-export-preset-builtin-readonly = The default preset can't be changed. Save the changes as a new preset.
pdf-export-preset-reset = Reset to preset
pdf-export-preset-name = Name
pdf-export-preset-save-as-new = Save as new
pdf-export-preset-rule = For patterns of size
pdf-export-preset-rule-hint = By the larger side of the pattern. A new pattern gets the preset of its size automatically.
pdf-export-preset-size-option = { $value ->
    [small] Small (up to 100 stitches)
    [medium] Medium (101–200 stitches)
    [large] Large (over 200 stitches)
   *[any] Any size
  }
pdf-export-preset-size-custom = Other ({ $min }–{ $max } stitches)
pdf-export-preset-picked-by-size = Picked the “{ $name }” preset by the pattern size
pdf-export-preset-import = Import preset…
pdf-export-preset-export = Export preset…
pdf-export-preset-rename = Rename (name from the field)
pdf-export-preset-duplicate = Duplicate
pdf-export-preset-versions = Versions
pdf-export-preset-version = v{ $version } · { $date }
pdf-export-preset-delete = Delete preset
pdf-export-preset-copy-name = { $name } (copy)
pdf-export-preset-updated = The preset was updated to v{ $version }
pdf-export-preset-imported = The preset "{ $name }" v{ $version } is in the library
pdf-export-preset-exported = The preset was saved to { $name }
pdf-export-preset-failed =
  .title = Error
  .description = The preset action failed.
pdf-export-preset-invalid-file =
  .title = Not a preset
  .description = The file doesn't look like a PDF export preset (.sgtpl).
pdf-export-preset-missing =
  .title = Preset not found
  .description = The preset "{ $id }" is not in the library on this computer. The template copy from the pattern is used. Import the preset so that the pattern uses it again.
pdf-export-preset-select-confirmation =
  .title = Apply preset
  .description = The template and the settings of this pattern will be replaced with the preset. Continue?
pdf-export-preset-reset-confirmation =
  .title = Reset to preset
  .description = The changes of the settings and the template made for this pattern will be removed. Continue?
pdf-export-preset-import-outdated =
  .title = The preset is not newer
  .description = The library already has "{ $name }" of the same or a newer version (the file has v{ $version }). Make the version from the file the current one anyway?
pdf-export-preset-delete-confirmation =
  .title = Delete preset
  .description = The preset "{ $name }" and all its versions will be deleted from the library. This pattern keeps a copy of the template. Continue?
pdf-export-preset-restore-confirmation =
  .title = Restore version
  .description = Version v{ $version } becomes the current one (as a new version). Newer versions stay in the list. Continue?

## Chart image export.

pattern-image = Save Chart as Image
pattern-image-format = Format
pattern-image-png = PNG without background
pattern-image-jpeg = JPEG with the fabric color
pattern-image-hint = Saves the whole chart the way the editor shows it: the display mode, symbols, grid, rulers, gaps and hidden layers.
pattern-image-size = { $width } × { $height } px
pattern-image-save = Save Image
pattern-image-saved = Image saved: { $width } × { $height } px
pattern-image-failure = Failed to create the image.

## Separate windows of the import and the export.

tool-window-open = Open in Separate Window
tool-window-refresh = Load Changes of the Pattern
tool-window-open-failure = Failed to open a separate window.
tool-window-pattern-closed = Failed to load the pattern. It may have been closed.
tool-window-import-failure = Failed to open the pattern in the editor window. It may have been closed.
