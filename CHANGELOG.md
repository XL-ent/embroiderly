# Changelog

Changes in the fork XL-ent/embroiderly, made from the pull requests merged into `dev`.
Do not edit by hand: run `pnpm fork:changelog`.

## 0.16.0 (2026-12-31)

### Нове (0.16.0)

- feat(fork): add fork:dev to update and restart the dev app ([#110](https://github.com/XL-ent/embroiderly/pull/110))
- Поля PDF 15 мм, позначка заготовок для студії, менше полів у «Інформації про схему» ([#112](https://github.com/XL-ent/embroiderly/pull/112))

### Інше (0.16.0)

- docs: add CLAUDE.md with the fork's working rules ([#109](https://github.com/XL-ent/embroiderly/pull/109))
- docs: add the owner's rules on tools, removals and exe checks ([#111](https://github.com/XL-ent/embroiderly/pull/111))

## 0.15.0 (2026-12-29)

### Нове (0.15.0)

- feat(pdf-export): export with the plain template again ([#103](https://github.com/XL-ent/embroiderly/pull/103))
- feat(app): show the palette by hue by default ([#105](https://github.com/XL-ent/embroiderly/pull/105))
- feat(app): list only the used stitch types in the layers panel ([#106](https://github.com/XL-ent/embroiderly/pull/106))

### Виправлення (0.15.0)

- fix(app): owner feedback: visible thread use, drawing inside the selection, copy with layers open ([#102](https://github.com/XL-ent/embroiderly/pull/102))
- fix(ui): translate tool tooltips when the language is loaded after the toolbar ([#104](https://github.com/XL-ent/embroiderly/pull/104))

### Інше (0.15.0)

- ci: speed up pull request checks ([#107](https://github.com/XL-ent/embroiderly/pull/107))
- chore: bump version to 0.15.0 ([#108](https://github.com/XL-ent/embroiderly/pull/108))

## 0.14.0 (2026-12-29)

### Нове (0.14.0)

- feat: color correction panel in the editor ([#92](https://github.com/XL-ent/embroiderly/pull/92))
- feat(editor): hold Ctrl+Z to undo the rest of the stroke ([#94](https://github.com/XL-ent/embroiderly/pull/94))
- feat: save a pattern opened by its path to the same file, reuse the running app ([#95](https://github.com/XL-ent/embroiderly/pull/95))
- feat(app): make working with several layers predictable ([#96](https://github.com/XL-ent/embroiderly/pull/96))
- feat(app): fill an empty area with the bucket ([#98](https://github.com/XL-ent/embroiderly/pull/98))
- feat(app): merge layers, quick access panel, rainbow palette order ([#99](https://github.com/XL-ent/embroiderly/pull/99))
- feat(app): arrange toolbar buttons and groups freely ([#100](https://github.com/XL-ent/embroiderly/pull/100))

### Виправлення (0.14.0)

- fix(editor): layers after undo, eyedropper, cursors, import background picker ([#93](https://github.com/XL-ent/embroiderly/pull/93))
- fix: notice files changed outside after a restart ([#97](https://github.com/XL-ent/embroiderly/pull/97))

### Інше (0.14.0)

- chore: bump version to 0.14.0 ([#101](https://github.com/XL-ent/embroiderly/pull/101))

## 0.13.0 (2026-12-27)

### Нове (0.13.0)

- feat(pdf-export): use the SoftGrid template by default ([#86](https://github.com/XL-ent/embroiderly/pull/86))
- feat: save new patterns into the folder of their collection ([#87](https://github.com/XL-ent/embroiderly/pull/87))

### Виправлення (0.13.0)

- fix: keep logs of previous runs, retry a failed load in dev ([#88](https://github.com/XL-ent/embroiderly/pull/88))
- fix(pdf-export): export for the studio apart from the preview ([#89](https://github.com/XL-ent/embroiderly/pull/89))

### Інше (0.13.0)

- perf(pdf-export): optimize Typst in development builds ([#90](https://github.com/XL-ent/embroiderly/pull/90))
- chore: bump version to 0.13.0 ([#91](https://github.com/XL-ent/embroiderly/pull/91))

## 0.12.0 (2026-12-27)

### Нове (0.12.0)

- feat(pdf-export): export for SoftGrid Studio ([#81](https://github.com/XL-ent/embroiderly/pull/81))
- Оновлювати експорт для студії після кожного збереження ([#82](https://github.com/XL-ent/embroiderly/pull/82))
- feat(pdf-export): thread use by Aida count in the studio export ([#83](https://github.com/XL-ent/embroiderly/pull/83))
- feat(pdf-export): remove the preset library, make the SoftGrid settings the defaults ([#84](https://github.com/XL-ent/embroiderly/pull/84))

### Інше (0.12.0)

- chore: bump version to 0.12.0 ([#85](https://github.com/XL-ent/embroiderly/pull/85))

## 0.11.2 (2026-12-26)

### Нове (0.11.2)

- feat(pdf-export): margins lock, clearer last page and grid numbers next to the center marks ([#73](https://github.com/XL-ent/embroiderly/pull/73))
- feat(image-import): priority colors from selected areas ([#74](https://github.com/XL-ent/embroiderly/pull/74))
- feat(image-import): recolor areas of the pattern ([#77](https://github.com/XL-ent/embroiderly/pull/77))
- feat(image-import): magic wand for areas to recolor ([#78](https://github.com/XL-ent/embroiderly/pull/78))
- feat(image-import): select areas to recolor as in the editor ([#79](https://github.com/XL-ent/embroiderly/pull/79))

### Виправлення (0.11.2)

- fix(editor): shortcuts in tooltips, selection undo and deselecting, crop of an imported image ([#72](https://github.com/XL-ent/embroiderly/pull/72))
- fix(editor): undo every selection action together with the selection ([#75](https://github.com/XL-ent/embroiderly/pull/75))
- fix(image-import): make the priority share pick real threads ([#76](https://github.com/XL-ent/embroiderly/pull/76))

### Інше (0.11.2)

- chore: bump version to 0.11.2 ([#80](https://github.com/XL-ent/embroiderly/pull/80))

## 0.11.1 (2026-12-24)

### Нове (0.11.1)

- feat(editor): guides, arrow cursor, color wheel and steady center on the canvas ([#69](https://github.com/XL-ent/embroiderly/pull/69))
- feat(editor): show every selection tool as a separate toolbar button ([#70](https://github.com/XL-ent/embroiderly/pull/70))

### Виправлення (0.11.1)

- fix(image-import): keep a custom aspect ratio and show it on the image ([#68](https://github.com/XL-ent/embroiderly/pull/68))

### Інше (0.11.1)

- chore: bump version to 0.11.1 ([#71](https://github.com/XL-ent/embroiderly/pull/71))

## 0.11.0 (2026-12-23)

### Нове (0.11.0)

- feat(editor): bucket tool to recolor crosses ([#56](https://github.com/XL-ent/embroiderly/pull/56))
- feat(palette): gray background for used symbols, bigger symbols ([#58](https://github.com/XL-ent/embroiderly/pull/58))
- feat(editor): menu actions on the toolbar, tool cursors, import/export shortcuts ([#59](https://github.com/XL-ent/embroiderly/pull/59))
- feat(pdf-export): зручніше вікно експорту, реальний масштаб, PNG/JPEG ([#60](https://github.com/XL-ent/embroiderly/pull/60))
- feat(image-import): color adjustments, automatic symbols, broken image and ruler fixes ([#61](https://github.com/XL-ent/embroiderly/pull/61))
- feat(editor): drag toolbar groups to any edge of the canvas ([#63](https://github.com/XL-ent/embroiderly/pull/63))
- feat(editor): save the chart as an image, move any dialog by its header ([#64](https://github.com/XL-ent/embroiderly/pull/64))
- feat(palette): stacked colors and symbols, resizable editing area, sorting ([#65](https://github.com/XL-ent/embroiderly/pull/65))
- feat(editor): move the PDF export and the image import to a separate window ([#66](https://github.com/XL-ent/embroiderly/pull/66))

### Виправлення (0.11.0)

- fix(pdf-export): center marks, inches, per-side margins, 150% scale, minimum thread use ([#57](https://github.com/XL-ent/embroiderly/pull/57))
- fix(palette): outline used symbols on a darker gray, restore symbol size ([#62](https://github.com/XL-ent/embroiderly/pull/62))

### Інше (0.11.0)

- chore: bump version to 0.11.0 ([#67](https://github.com/XL-ent/embroiderly/pull/67))

## 0.10.0 (2026-12-20)

### Нове (0.10.0)

- feat: метадані видання схеми (етап 1 бібліотеки шаблонів) ([#39](https://github.com/XL-ent/embroiderly/pull/39))
- feat: бібліотека пресетів експорту PDF (етап 2) ([#40](https://github.com/XL-ent/embroiderly/pull/40))
- feat: контакти і QR у інформації про схему, папка журналів у меню ([#41](https://github.com/XL-ent/embroiderly/pull/41))
- feat(pdf-export): per-paper page and scale profiles; drop fit-to-page scale mode ([#42](https://github.com/XL-ent/embroiderly/pull/42))
- feat(pdf-export): size categories, auto-picked preset, Export All with SKU names ([#44](https://github.com/XL-ent/embroiderly/pull/44))
- feat(pdf-export): Export All into a SKU + title folder ([#45](https://github.com/XL-ent/embroiderly/pull/45))
- feat(pdf-export): charts per paper, Pattern Keeper file name, cover/set/banner images ([#46](https://github.com/XL-ent/embroiderly/pull/46))
- feat(pdf-export): preview zoom and template design fields ([#49](https://github.com/XL-ent/embroiderly/pull/49))
- feat(image-import): crop and transparent background ([#50](https://github.com/XL-ent/embroiderly/pull/50))
- feat(editor): selection tools and actions (delete, flip, fill) ([#51](https://github.com/XL-ent/embroiderly/pull/51))
- feat(editor): move/rotate/copy/paste selection, marching ants, selection undo ([#52](https://github.com/XL-ent/embroiderly/pull/52))
- feat(editor): floating fragments, auto move tool, paste offset ([#53](https://github.com/XL-ent/embroiderly/pull/53))
- feat(editor): crop fabric to design ([#54](https://github.com/XL-ent/embroiderly/pull/54))

### Виправлення (0.10.0)

- fix(pdf-export): switching the paper is not a preset change ([#43](https://github.com/XL-ent/embroiderly/pull/43))
- fix(pdf-export): non-empty value for the custom preset option ([#48](https://github.com/XL-ent/embroiderly/pull/48))

### Інше (0.10.0)

- ci: run checks on PRs into dev in the fork ([#37](https://github.com/XL-ent/embroiderly/pull/37))
- build: fork scripts for releases, changelog and Wasm rebuilds ([#38](https://github.com/XL-ent/embroiderly/pull/38))
- chore: bump version to 0.10.0 ([#55](https://github.com/XL-ent/embroiderly/pull/55))

## 0.9.0 (2026-12-16)

### Нове (0.9.0)

- Replace palette item color with a catalog color ([#1](https://github.com/XL-ent/embroiderly/pull/1))
- Add an eyedropper for picking palette colors from the canvas ([#2](https://github.com/XL-ent/embroiderly/pull/2))
- Make stitch symbols bigger and bolder ([#5](https://github.com/XL-ent/embroiderly/pull/5))
- Space-drag panning, right-click eraser, ready-to-draw full stitch ([#7](https://github.com/XL-ent/embroiderly/pull/7))
- Highlight selected color, floss usage, gaps view, cross look, solid rulers ([#8](https://github.com/XL-ent/embroiderly/pull/8))
- Параметри виводу PDF в UI (формат, масштаб, схеми) ([#9](https://github.com/XL-ent/embroiderly/pull/9))
- Поля сторінки в параметрах виводу PDF ([#10](https://github.com/XL-ent/embroiderly/pull/10))
- Кнопка «Скинути шаблон» завжди доступна ([#12](https://github.com/XL-ent/embroiderly/pull/12))
- feat(pdf-export): fixed-size grid numbers, color swatches in palette table ([#14](https://github.com/XL-ent/embroiderly/pull/14))
- feat(pdf-export): cell size in mm, outline grid numbers, placement, grid line styles, center lines ([#15](https://github.com/XL-ent/embroiderly/pull/15))
- feat(pdf-export): scrollable side panel, gray grid on mono charts, chart outline, no captions ([#16](https://github.com/XL-ent/embroiderly/pull/16))
- feat: no outline around full and part stitches (canvas and PDF) ([#17](https://github.com/XL-ent/embroiderly/pull/17))
- feat(floss-usage): оцінка мотків (м / ярди / мотки) ([#18](https://github.com/XL-ent/embroiderly/pull/18))
- feat: запас 16%, вкладка «За канвою», сторінки Thread Use у PDF ([#19](https://github.com/XL-ent/embroiderly/pull/19))
- feat(pdf-export): витрата ниток на першій сторінці разом з палітрою ([#20](https://github.com/XL-ent/embroiderly/pull/20))
- feat(pdf-export): Pattern Keeper compatibility (full symbol fonts, PM-style legend, PDF 1.7) ([#21](https://github.com/XL-ent/embroiderly/pull/21))
- Update DMC palette: replace discontinued numbers, add Ombre ([#28](https://github.com/XL-ent/embroiderly/pull/28))
- Compact palette panel, fit buttons next to zoom ([#29](https://github.com/XL-ent/embroiderly/pull/29))
- PDF export: faster rendering in Pattern Keeper ([#30](https://github.com/XL-ent/embroiderly/pull/30))
- Keep the close button visible on long document tabs ([#32](https://github.com/XL-ent/embroiderly/pull/32))
- feat: open patterns in separate windows (#12) ([#34](https://github.com/XL-ent/embroiderly/pull/34))
- feat: several patterns side by side in one window (#12) ([#35](https://github.com/XL-ent/embroiderly/pull/35))

### Виправлення (0.9.0)

- Fix closing the app with unsaved patterns ([#3](https://github.com/XL-ent/embroiderly/pull/3))
- Fix dragging the window by the header ([#4](https://github.com/XL-ent/embroiderly/pull/4))
- Fix imported symbol fonts with uppercase extensions not loading ([#6](https://github.com/XL-ent/embroiderly/pull/6))
- fix(pdf-export): keep thread use on the first page ([#22](https://github.com/XL-ent/embroiderly/pull/22))

### Інше (0.9.0)

- PDF: 100% = реальний розмір, схема заповнює сторінку ([#11](https://github.com/XL-ent/embroiderly/pull/11))
- Dev: прибрати цикл перезбірки wasm (вікно перезавантажувалось) ([#13](https://github.com/XL-ent/embroiderly/pull/13))
- PDF: Pattern Keeper fixes (real-size symbols, cmap, legend baseline) ([#23](https://github.com/XL-ent/embroiderly/pull/23))
- PDF: no first page; thread use tables under the legend ([#24](https://github.com/XL-ent/embroiderly/pull/24))
- PDF: thread use keyed by DMC, legend symbol cell like Pattern Maker ([#25](https://github.com/XL-ent/embroiderly/pull/25))
- PDF: Pattern Maker legend layout (monospaced) for Pattern Keeper ([#26](https://github.com/XL-ent/embroiderly/pull/26))
- PDF: design size by Aida count ([#27](https://github.com/XL-ent/embroiderly/pull/27))
- Palette: duplicates with confirmation, auto symbols, merge colors, delete unused ([#31](https://github.com/XL-ent/embroiderly/pull/31))
- docs: complete DEVELOPMENT.md setup steps ([#33](https://github.com/XL-ent/embroiderly/pull/33))
- build: fork release 0.9.0 without the updater ([#36](https://github.com/XL-ent/embroiderly/pull/36))
