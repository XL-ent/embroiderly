
## Terms.
-app-name = Embroiderly

## Application credits.

app-credits = Розроблено з любовʼю в Україні { $tryzub }

## Application menu.

app-menu-open = Відкрити меню застосунку

app-menu-file = Файл
app-menu-file-open = Відкрити
app-menu-file-open-demo = Відкрити демо-схему
app-menu-file-create = Створити
app-menu-file-save = Зберегти
app-menu-file-save-as = Зберегти як
app-menu-file-import = Імпортувати
app-menu-file-import-image = Зображення
app-menu-file-export = Експортувати
app-menu-file-export-image = Зображення схеми
app-menu-file-close = Закрити схему
app-menu-file-new-window = Нове вікно
app-menu-file-move-to-new-window = Відкрити в новому вікні
app-menu-file-close-window = Закрити вікно
app-menu-file-quit = Вийти з { -app-name }

app-menu-pattern = Схема

app-menu-selection = Виділення
selection-tool-rectangle = Прямокутне виділення
selection-tool-lasso = Лассо
selection-tool-magic-wand = Чарівна паличка (Ctrl — увесь колір)
selection-select-all = Виділити все
selection-deselect = Зняти виділення
selection-invert = Інвертувати виділення
selection-delete = Видалити виділене
selection-flip-horizontal = Віддзеркалити горизонтально
selection-flip-vertical = Віддзеркалити вертикально
selection-fill = Залити вибраним кольором

selection-tool-move = Перемістити виділене
selection-rotate = Повернути на 90° за годинниковою
selection-copy = Копіювати
selection-cut = Вирізати
selection-paste = Вставити

app-menu-tools = Інструменти

app-menu-window = Вікно
app-menu-window-layout-single = Одна схема
app-menu-window-layout-columns = Поруч
app-menu-window-layout-rows = Одна під одною

toolbar = Панель інструментів
toolbar-show-all = Показати всі
toolbar-reset-layout = Скинути розташування
toolbar-move-group = Перетягни, щоб перемістити групу: { $group }
toolbar-stitches = Стібки
toolbar-export-oxs = Експортувати в OXS
toolbar-export-pdf = Експортувати в PDF
toolbar-export-image = Зберегти схему як зображення
toolbar-import-image = Імпортувати зображення
toolbar-layout-single = Розташування: одна схема
toolbar-layout-columns = Розташування: поруч
toolbar-layout-rows = Розташування: одна під одною

app-menu-help = Допомога
app-menu-help-about = Про застосунок
app-menu-help-guide = Посібник
app-menu-help-open-logs = Відкрити папку журналів (для звіту про помилку)
app-menu-help-license = Ліцензія

app-menu-manage = Керувати

app-fullscreen-enter = Повноекранний режим
app-fullscreen-exit = Вийти з повноекранного режиму

## Window controls.

window-minimize = Згорнути
window-maximize = Розгорнути
window-restore = Відновити
window-close = Закрити

## Editing history.

history-undo = Скасувати
history-redo = Повторити

## Modal actions.

modal-create = Створити
modal-copy = Копіювати
modal-save = Зберегти

modal-cancel = Скасувати
modal-close = Закрити

## Confirmation dialog buttons.

confirm-ok = Гаразд
confirm-yes = Так
confirm-no = Ні

## Generic labels.

choose-file = Вибрати файл

files-group-system = Системні
files-group-custom = Власні

## Generic error label.

error = Помилка

## Demo patterns.

demo-pattern-piggies = Поросята
demo-pattern-festive-capy = Святковий капібара
demo-pattern-pumpkin-cupcake = Гарбузовий кекс
demo-pattern-whisper-of-the-board = Шепіт дошки

## System info.

system-info =
  .title = Інформація про систему
  .description =
    Версія { -app-name }: { $appVersion } ({ $gitBranch }@{ $gitCommit }, { DATETIME($gitDate, dateStyle: "long") })
    Операційна система: { $os } { $osVersion }
    Браузер: { $browser } { $browserVersion }

## Startup notifications.

startup-file-association-failure = Не вдалося відкрити файл схеми: { $filePath }.
startup-template-failure = Не вдалося завантажити власний шаблон схеми: { $filePath }.

## Unsaved changes dialog.

unsaved-changes =
  .title = Незбережені зміни
  .description =
    Схема "{ $pattern }" має незбережені зміни.
    Чи хочете ви зберегти її перед закриттям?

## Pattern save/export notifications.

pattern-open-unsupported-type = Цей тип схеми не підтримується.
pattern-save-unsupported-type =
  Цей тип схеми не підтримується для збереження.
  Будь ласка, збережіть схему, використовуючи опцію "{ app-menu-file-save-as }" або "{ app-menu-file-export }".

pattern-save-success = Схему збережено
pattern-save-failure = Схему не вдалося зберегти

pattern-export-success = Схему експортовано
pattern-export-failure = Схему не вдалося експортувати

## Guided tour.

tour-offer =
  .title = Ласкаво просимо до { -app-name }!
  .description =
    Хочете пройти інтерактивний тур щодо роботи в { -app-name }?
    Це не займе багато часу.

tour-edit-palette =
  .title = Крок 1 — Редагування палітри
  .description = Натисніть кнопку «Редагувати палітру», щоб перейти в режим редагування та відкрити каталог палітр.

tour-add-color =
  .title = Крок 2 — Виберіть колір
  .description = Двічі натисніть будь-який колір, щоб додати його до вашої робочої палітри.

tour-save-palette =
  .title = Крок 3 — Збереження палітри
  .description = Натисніть «Зберегти палітру», щоб завершити редагування і повернутися до полотна.

tour-toolbar =
  .title = Крок 4 — Інструменти стібків
  .description = Виберіть вид стібків тут. Кожен інструмент дозволяє малювати різний вид стібків на полотні.

tour-canvas =
  .title = Крок 5 — Полотно
  .description = Тут ви створюєте ваші схеми. Натисніть будь-де на полотні, щоб намалювати стібок вибраним інструментом та кольором.

tour-canvas-panel =
  .title = Крок 6 — Параметри полотна
  .description = У цій панелі ви можете перемикати режим відображення, сітку, лінійки, символи та керувати шарами.

tour-finish =
  .title = Все готово!
  .description = Тепер ви можете почати створювати чудові схеми в { -app-name }.

tour-skip = Пропустити
tour-start = Пройти тур
tour-next = Далі
tour-done = Готово

## Welcome screen.

welcome = Ласкаво просимо до { -app-name }!

welcome-get-started =
  { $button-open } або { $button-create }, щоб розпочати.
  .button-open-label = Відкрийте схему
  .button-create-label = створіть нову
welcome-get-started-dnd = Або перетягніть файли схем сюди.

welcome-section-starting = Розпочати
welcome-open-pattern = Відкрити схему
welcome-create-pattern = Створити схему

welcome-section-customization = Персоналізація
welcome-customization-settings-title = Налаштування
welcome-customization-settings-description = Налаштуйте { -app-name } відповідно до ваших уподобань.

welcome-section-info = Дізнатися більше
welcome-info-docs-title = Документація
welcome-info-docs-description = Дізнайтеся, як використовувати { -app-name }, прочитавши наш посібник.

welcome-section-help = Отримати допомогу
welcome-help-tg = Чат у Telegram
welcome-help-fb = Група у Facebook

## Application settings.

settings = Налаштування

settings-reset = Скинути до типових налаштувань
settings-reset-confirm =
  .title = Скидання налаштувань
  .description = Ви впевнені, що хочете скинути всі налаштування до їхніх типових значень?

settings-interface = Інтерфейс

settings-theme = Тема
settings-theme-dark = Темна
settings-theme-light = Світла
settings-theme-system = Системна

settings-scale = Масштаб
settings-scale-xx-small = Найменший
settings-scale-x-small = Менший
settings-scale-small = Маленький
settings-scale-medium = Середній
settings-scale-large = Великий
settings-scale-x-large = Більший
settings-scale-xx-large = Найбільший

settings-language = Мова

settings-startup = Запуск

settings-startup-action = Відкрити під час запуску
settings-startup-action-nothing = Нічого
settings-startup-action-new-pattern = Нова схема
settings-startup-action-custom-template = Власний шаблон

settings-startup-template-path = Файл шаблона

settings-workarea = Робоча область

settings-workarea-rendering-antialias =
  .label = Згладжування
  .description = Цей параметр потребує перезавантаження.

settings-workarea-viewport-wheel-action = Дія колеса миші
settings-workarea-viewport-wheel-action-zoom = Зум
settings-workarea-viewport-wheel-action-scroll = Прокрутка

settings-workarea-pattern-layer-layout = Розташування шарів
settings-workarea-pattern-layer-layout-stitch-type = За типом стібка
settings-workarea-pattern-layer-layout-layer-order = За порядком шарів

settings-updater = Оновлювач

settings-updater-auto-check =
  .label = Автоматично перевіряти наявність оновлень
  .description = Якщо увімкнено, { -app-name } автоматично перевірятиме наявність оновлень під час запуску. Потребує перезавантаження.

settings-telemetry = Телеметрія

settings-telemetry-diagnostics =
  .label = Дозволити збір діагностичних звітів
  .description = Допоможіть покращити стабільність { -app-name } автоматично відправляючи діагностичні звіти при виникненні помилок або збоях у роботі застосунку.

settings-telemetry-metrics =
  .label = Дозволити збір метрик
  .description = Допоможіть покращити { -app-name }, відправляючи анонімізовані дані про використання застосунку.

settings-other = Інше

settings-autosave-interval =
  .label = Інтервал автозбереження
  .description = Якщо встановлено 0, автозбереження вимкнено.

settings-show-open-demo-pattern-option = Показати опцію "Відкрити демо-схему" у меню "Файл"

settings-use-palitem-color-for-stitch-tools = Використовувати колір елементу палітри для інструментів стібків
settings-export-for-studio =
  .label = Оновлювати експорт для студії після збереження схеми
  .description = Лише для схем, які вже експортувалися кнопкою «Для студії» у вікні експорту PDF.

## Telemetry prompt.

telemetry-prompt = Допоможіть покращити { -app-name }
telemetry-prompt-notice = * Ви можете змінити свій вибір у будь-який час у налаштуваннях.
telemetry-prompt-reject = Ні, дякую
telemetry-prompt-accept = Увімкнути

## Application updater.

updater-check-for-updates = Перевірити наявність оновлень
updater-update-now = Оновити зараз

updater-update-available-desktop =
  .title = Доступне оновлення
  .description =
    Доступна нова версія { -app-name }!
    Ваша поточна версія: { $currentVersion }. Остання версія: { $version } від { DATETIME($date, dateStyle: "long") }.
    Чи хочете ви завантажити та встановити його зараз?
updater-update-available-pwa =
  .title = Доступне оновлення
  .description = Нова версія { -app-name } готова до встановлення! Перезавантажити зараз, щоб застосувати оновлення?

updater-no-updates-available =
  .title = Оновлень немає
  .description = Наразі немає доступних оновлень.

updater-unsaved-changes =
  .title = Незбережені зміни
  .description = Оновлення не може бути встановлено, поки ви не збережете та закриєте всі відкриті схеми.

## Canvas panel.

canvas-panel = Панель полотна

canvas-panel-collapse = Згорнути панель полотна
canvas-panel-expand = Розгорнути панель полотна

## Canvas view options.

canvas-view-mix = Змішаний вигляд
canvas-view-solid = Суцільний вигляд
canvas-view-stitches = Вигляд стібків
canvas-view-gaps = Проміжки між стібками

canvas-symbols = Символи
canvas-grid = Сітка
canvas-rulers = Лінійки

## Canvas zoom controls.

canvas-zoom-in = Збільшити
canvas-zoom-out = Зменшити

canvas-zoom-fit = Вмістити
canvas-zoom-fit-width = Вмістити по ширині
canvas-zoom-fit-height = Вмістити по висоті

## Canvas layers.

canvas-layers = Шари
canvas-layers-reference-image = Зразкове зображення
canvas-layers-full-stitches = Хрести
canvas-layers-petite-stitches = Петіти
canvas-layers-half-stitches = Півхрести
canvas-layers-quarter-stitches = Чвертьхрести
canvas-layers-back-stitches = Зворотні стібки
canvas-layers-straight-stitches = Прямі стібки
canvas-layers-french-knots = Фр. вузлики
canvas-layers-beads = Бісер

canvas-layers-placeholder = Шар { $index }

canvas-layers-add = Додати шар
canvas-layers-remove = Видалити шар "{ $name }"
canvas-layers-remove-confirm =
  .title = Видалити шар
  .description = Ви впевнені, що хочете видалити шар "{ $name }"? Цю дію можна скасувати.

## Canvas context menu.

canvas-ctx-menu-tools = Інструменти

canvas-ctx-menu-image =  Зразкове зображення
canvas-ctx-menu-image-set = Встановити зразкове зображення
canvas-ctx-menu-image-remove = Вилучити зразкове зображення
canvas-ctx-menu-crop-to-design = Підрізати під зображення
canvas-ctx-menu-crop-to-design-nothing = Нічого підрізати: навколо зображення немає порожніх рядків і стовпчиків.
canvas-ctx-menu-remove-guides = Прибрати всі напрямні

## Canvas notifications.

canvas-symbol-fonts-load-failure =
  .title = Не вдалося завантажити символьні шрифти
  .description =
    Не вдалося завантажити символьні шрифти: { $fonts }.
    Деякі символи можуть відображатися некоректно.

## Pattern information.

pattern-info = Інформація про схему

pattern-info-title = Назва
pattern-info-author = Автор
pattern-info-copyright = Авторські права
pattern-info-description = Опис
pattern-info-publishing = Видання
pattern-info-sku = Артикул (SKU)
pattern-info-collection = Колекція
pattern-info-set = Сет
pattern-info-level = Складність
pattern-info-level-none = Не вказано
pattern-info-level-option = { $level ->
   [1] Рівень { $level }/{ $max } · Beginner
   [2] Рівень { $level }/{ $max } · Easy
   [3] Рівень { $level }/{ $max } · Intermediate
   [4] Рівень { $level }/{ $max } · Advanced
   [5] Рівень { $level }/{ $max } · Expert
  *[other] Рівень { $level }/{ $max }
  }
pattern-info-level-label = Назва рівня
pattern-info-level-label-placeholder = напр. Beginner
pattern-info-materials = Матеріали
pattern-info-contacts = Контакти
pattern-info-contacts-hint = Магазин, пошта, соцмережі — кожен з нового рядка.
pattern-info-qr = QR-код
pattern-info-qr-hint = Зображення (PNG, JPG, SVG). Шаблон розмістить його на сторінці.
pattern-info-image-choose = Вибрати зображення…
pattern-info-image-replace = Замінити…
pattern-info-image-remove = Прибрати
pattern-info-cover = Обкладинка
pattern-info-cover-hint = Готова картинка на всю першу сторінку (PNG, JPG), бажано з пропорціями аркуша.
pattern-info-set-image = Картинка сету
pattern-info-set-image-hint = Інші схеми сету, для блоку «Complete the … Set».
pattern-info-banner = Банер колекції
pattern-info-banner-hint = Широка стрічка з роботами колекції, під схемою.
pattern-info-suggested = авто, перевір

## Fabric properties.

pattern-creation = Нова схема
fabric-properties = Параметри тканини

fabric-size = Розмір
fabric-width = Ширина
fabric-height = Висота

# Use non-breaking space (\u00A0) to prevent text from jumping when changing fabric size.
# Example: "Розмір (ШxВ): 100x100 стібків, 4.00x4.00 дюймів (100x100 мм)".
fabric-total-size =
  Розмір{"\u00A0"}(ШxВ): { $width }x{ $height }{"\u00A0"}стібків,
  { NUMBER($widthInches, maximumFractionDigits: 2) }x{ NUMBER($heightInches, maximumFractionDigits: 2) }{"\u00A0"}дюймів
  ({ NUMBER($widthMm, maximumFractionDigits: 0) }x{ NUMBER($heightMm, maximumFractionDigits: 0) }{"\u00A0"}мм)

unit-stitches = стібків
unit-inches = дюймів
unit-mm = мм

fabric-count = Каунт
fabric-count-and-kind = Каунт і тип

fabric-kind = Тип
fabric-kind-aida = Аїда
fabric-kind-evenweave = Рівномірне плетіння
fabric-kind-linen = Льон

fabric-color = Колір
fabric-selected-color = Вибраний колір: { $color }

fabric-colors = Кольори тканини
fabric-colors-add = Додати колір
fabric-colors-delete = Видалити колір
fabric-colors-new-color = Новий колір
fabric-colors-name = Назва
fabric-colors-color = Колір
fabric-colors-restore-default = Відновити стандартний набір
fabric-colors-invalid-names = Кожен колір повинен мати унікальну, непорожню назву.
fabric-colors-save-success = Кольори тканини збережено.

fabric-colors-restore-confirm =
  .title = Відновити стандартні кольори тканини
  .description = Ви впевнені, що хочете відновити стандартний набір кольорів тканини? Ваші власні кольори будуть втрачені.

fabric-colors-discard-confirm =
  .title = Відхилити зміни
  .description = У вас є незбережені зміни до кольорів тканини. Чи хочете ви скасувати їх?

## Floss usage.

floss-usage = Витрата ниток
floss-usage-type = Тип
floss-usage-number = Номер
floss-usage-full = Повні
floss-usage-half = Половинки
floss-usage-quarter = Чвертки
floss-usage-petite = Петіт
floss-usage-back = Бекстіч (см)
floss-usage-straight = Прямі (см)
floss-usage-french-knots = Фр. вузлики
floss-usage-beads = Бісер
floss-usage-description = Опис
floss-usage-total = Разом
floss-usage-tab-stitches = Стібки й мотки
floss-usage-tab-by-fabric = За канвою
floss-usage-aida-meters = Aida { $count } (м)
floss-usage-total-meters = Разом, м
floss-usage-total-yards = Разом, ярди
floss-usage-total-skeins = Мотків
floss-estimate-fabric-count = Канва (ct)
floss-estimate-cross-strands = Складень (хрестик)
floss-estimate-line-strands = Складень (бекстіч)
floss-estimate-skein-strands = Ниток у мотку
floss-estimate-skein-length = Довжина мотка (м)
floss-estimate-reserve = Запас (%)
floss-estimate-rounding = Округлення мотків
floss-estimate-rounding-half = До ½
floss-estimate-rounding-whole = До 1
floss-estimate-reset = Скинути
floss-estimate-meters = Нитка (м)
floss-estimate-yards = Нитка (ярди)
floss-estimate-skeins = Мотків
floss-estimate-note = Довжина нитки — це довжина нитки з мотка в повну товщину (усі складення). Це оцінка: запас покриває хвостики, закріплення й переходи на виворіт. Канва тут не змінює схему.

## Grid properties.

grid-properties = Параметри сітки

grid-major-lines-interval = Інтервал головних ліній

grid-major-lines = Головні лінії
grid-minor-lines = Малі лінії

grid-color = Колір
grid-thickness = Товщина
grid-pixel-line =
  .label = Піксельна лінія
  .description = Якщо увімкнено, лінія сітки завжди буде малюватися товщиною 1px незалежно від вказаної товщини або масштабу канвасу.

## Palette panel.

palette-panel = Панель палітри

palette-panel-collapse = Згорнути панель палітри
palette-panel-expand = Розгорнути панель палітри

## Working palette.

palette-size = Палітра: { $size ->
  [0] порожня
  [one] { $size } колір
  [few] { $size } кольори
  *[many] { $size } кольорів
}
palette-empty = Палітра порожня

palette-edit = Редагувати палітру
palette-highlight-selected-color = Підсвітити вибраний колір
palette-floss-usage = Витрата ниток…
palette-save = Зберегти палітру
palette-panel-menu = Меню палітри

## Palette toolbar.

palette-toolbar-eraser = Гумка
palette-toolbar-cursor = Курсор
palette-toolbar-eyedropper = Піпетка
palette-toolbar-bucket = Відро: перефарбувати хрестики (Ctrl — увесь колір)

## Palette display options.

palette-display-options = Налаштування відображення

palette-columns-number = Кількість стовпців
palette-color-only = Тільки колір
palette-show-stitch-symbols = Відображати символи стібків
palette-contrast-stitch-symbols = Розмістити символи стібків на контрастному фоні
palette-show-brand = Відображати бренди ниток
palette-show-number = Відображати номери кольорів
palette-show-name = Відображати назви кольорів

## Palette order.

palette-order = Сортування
palette-order-custom = Мій порядок
palette-order-number = За номером
palette-order-saturation = За насиченістю

## Working palette context menu.

palette-ctx-menu-sort-by = Змінити порядок у файлі й PDF
palette-ctx-menu-sort-by-brand-and-number = За брендом і номером
palette-ctx-menu-delete-selected = { $selected ->
  [0] Видалити вибрані
  [one] Видалити { $selected } вибраний
  [few] Видалити { $selected } вибрані
  *[many] Видалити { $selected } вибраних
}
palette-ctx-menu-delete-all = Видалити всі
palette-ctx-menu-merge-into-selected = Об'єднати з вибраним кольором…
palette-ctx-menu-delete-unused = Видалити невикористані кольори…

palette-merge-title = Об'єднати кольори
palette-merge-description =
    Усі стібки кольору { $from } стануть кольором { $into }, а { $from } буде видалено з палітри.
    Продовжити?
palette-delete-unused-title = Видалити невикористані кольори
palette-delete-unused-description = { $count ->
    [one] Видалити { $count } колір без жодного стібка: { $colors }?
    [few] Видалити { $count } кольори без жодного стібка: { $colors }?
   *[many] Видалити { $count } кольорів без жодного стібка: { $colors }?
  }
palette-delete-unused-none = Усі кольори палітри використовуються у схемі
palette-duplicate-color-title = Колір уже є в палітрі
palette-duplicate-color-description = { $color } уже є в палітрі. Використати його ще раз?

## Palette catalog.

palette-catalog = Кольори

palette-catalog-menu = Опції палітри
palette-catalog-menu-import-palettes = Імпортувати палітри

palette-catalog-search =
  .placeholder = Пошук...

palette-catalog-import-success = Палітри успішно імпортовані
palette-catalog-import-failure = Не вдалося імпортувати палітри
palette-catalog-import-failed-files =
  .title = Невдалі файли палітр
  .description =
    Деякі файли палітри не вдалося імпортувати.
    Це може бути повʼязано з конфліктом назв палітр (вони повинні бути унікальними) або пошкодженням файлів палітр.

    { $failedFilesList }

palette-catalog-load-failure = Не вдалося завантажити палітру { $palette }

palette-catalog-ctx-menu-replace-color = Замінити колір
palette-catalog-ctx-menu-remove-color = Прибрати з палітри
palette-catalog-color-already-in-palette = Цей колір уже є в палітрі

## Stitch symbols panel.

stitch-symbols = Символи

stitch-symbols-usage = { $total ->
  [0] Немає символів
  [one] { $total } символ ({ $used } використано)
  [few] { $total } символи ({ $used } використано)
  *[many] { $total } символів ({ $used } використано)
}
stitch-symbols-empty = Символи відсутні

stitch-symbols-menu = Опції символів
stitch-symbols-menu-import-fonts = Імпортувати шрифти

stitch-symbols-ctx-menu-set-symbol = Встановити символ
stitch-symbols-ctx-menu-unset-symbol = Прибрати символ

stitch-symbols-no-palitem-selected = Не вибрано жоден елемент палітри
stitch-symbols-already-assigned = Цей символ вже призначено іншому елементу палітри
stitch-symbols-duplicate-title = Символ уже використовується
stitch-symbols-duplicate-description = Цей символ уже має колір { $color }. Призначити його й вибраному кольору?

stitch-symbols-import-success = Символьні шрифти успішно імпортовані
stitch-symbols-import-failure = Не вдалося імпортувати символьні шрифти
stitch-symbols-import-failed-files =
  .title = Невдалі файли шрифтів
  .description =
    Деякі файли шрифтів не вдалося імпортувати.
    Це може бути повʼязано з конфліктом назв сімейств шрифтів (вони повинні бути унікальними), відсутністю метаданих сімейства шрифтів або пошкодженням файлів шрифтів.

    { $failedFilesList }

stitch-symbols-load-failure = Не вдалося завантажити шрифт { $font }

## Stitch names.

stitch-full = Хрест

stitch-petite = Петіт
stitch-petite-tl = Петіт зверху ліворуч
stitch-petite-tr = Петіт зверху праворуч
stitch-petite-br = Петіт знизу праворуч
stitch-petite-bl = Петіт знизу ліворуч

stitch-half = Півхрест
stitch-half-forward = Прямий півхрест
stitch-half-backward = Зворотний півхрест

stitch-quarter = Чвертьхрест
stitch-quarter-tl = Чвертьхрест зверху ліворуч
stitch-quarter-tr = Чвертьхрест зверху праворуч
stitch-quarter-br = Чвертьхрест знизу праворуч
stitch-quarter-bl = Чвертьхрест знизу ліворуч

stitch-line = Лінійні стібки
stitch-back = Зворотний стібок
stitch-straight = Прямий стібок

stitch-node = Вузлові стібки
stitch-french-knot = Фр. вузелок
stitch-bead = Бісер

## Image importing.

image-import = Імпорт зображення

image-import-import-image = Імпортувати зображення
image-import-close = Закрити імпорт

image-import-palette = Палітра
image-import-palette-size = Макс. розмір палітри

image-import-recolor = Перефарбування ділянки
image-import-recolor-hint = Виділіть ділянку на схемі, а потім візьміть для неї колір зі схеми.
image-import-recolor-color-hint = Візьміть піпеткою колір зі схеми.
image-import-recolor-adjust-hint = Підберіть вигляд ділянки повзунками.
image-import-recolor-modifiers-hint = Shift додає до ділянки, Alt віднімає, Esc знімає виділення.
image-import-recolor-lasso = Ласо
image-import-recolor-lasso-hint = Обведіть ділянку мишею.
image-import-recolor-wand = Паличка
image-import-recolor-wand-hint = Клацніть по деталі: виділяться сусідні хрестики схожих кольорів. З Ctrl — усі на схемі.
image-import-recolor-tolerance = Допуск палички
image-import-recolor-border = Контур, хрестиків:
image-import-recolor-shrink = Звузити ділянку на один хрестик
image-import-recolor-grow = Розширити ділянку на один хрестик
image-import-recolor-eyedropper = Піпетка
image-import-recolor-eyedropper-hint = Клацніть по хрестику потрібного кольору.
image-import-recolor-no-color = Без кольору
image-import-recolor-strength = Сила
image-import-recolor-shading = Світлотінь
image-import-recolor-shades = Відтінків
image-import-recolor-palette-only = Лише кольори з палітри
image-import-recolor-done = Готово
image-import-recolor-remove = Прибрати ділянку

image-import-crop = Обрізка
image-import-crop-hint = Використовується все зображення.
image-import-crop-area = Область: { $width } × { $height } px.
image-import-crop-edit = Обрізати
image-import-crop-reset = Скинути
image-import-crop-drag-hint = Виділіть область мишею або потягніть краї рамки, потім натисніть «Обрізати».
image-import-adjustments = Кольори зображення
image-import-adjustments-brightness = Яскравість
image-import-adjustments-contrast = Контраст
image-import-adjustments-saturation = Насиченість
image-import-adjustments-reset = Скинути
image-import-background = Фон
image-import-background-remove = Прибрати фон (прозорий)
image-import-background-color = Колір фону
image-import-background-pick = Взяти колір із зображення
image-import-background-pick-hint = Клацніть по фону на зображенні.
image-import-background-tolerance = Допуск
image-import-background-contiguous = Лише фон, що торкається країв
image-import-view-image = Зображення
image-import-view-pattern = Схема

image-import-quant = Зменшення кольорів
image-import-quant-sampling = Точність вибірки

image-import-dither = Дизеринг
image-import-dither-enable = Застосувати дизеринг
image-import-dither-error = Сила дизерингу

image-import-pattern-properties = Розмір палітри: { $paletteSize }. Всього стібків: { $totalStitches }.

## PDF export.

pdf-export = Експорт PDF

pdf-export-close = Закрити без експорту
pdf-export-view-mode-code = Код
pdf-export-view-mode-split-view = Розділений вигляд
pdf-export-view-mode-preview = Превʼю

pdf-export-format-heading = Заголовок
pdf-export-format-heading-n = Заголовок { $level }

pdf-export-format-bold = Жирний
pdf-export-format-italic = Курсив
pdf-export-format-underlined = Підкреслений

pdf-export-format-bulleted-list = Вставити маркований список
pdf-export-format-numbered-list = Вставити нумерований список

pdf-export-format-link = Вставити посилання
pdf-export-format-link-url = URL
pdf-export-format-link-url-invalid = Некоректний URL
pdf-export-format-link-display-text = Текст заміщення

pdf-export-format-image = Вставити зображення
pdf-export-format-image-file =
  .label = Файл
  .description = Завантажте ваші файли у панелі ресурсів
pdf-export-format-image-alt = Альтернативний опис зображення
pdf-export-format-image-file-invalid = Виберіть зображення

pdf-export-format-table = Вставити таблицю
pdf-export-format-table-columns =
  .label = Стовпці
  .description = Введіть заголовок стовпця і натисніть Enter, щоб додати його.
pdf-export-format-table-columns-invalid = Вкажіть принаймні один стовпець.
pdf-export-format-table-rows = Кількість рядків

pdf-export-format-attach-pattern-oxs = Прикріпити схему у форматі OXS
pdf-export-format-attach-pattern-oxs-confirmation =
  .title = Підтвердити вкладення
  .description =
   Ви дійсно хочете прикріпити схему?
   Будь-хто, хто відкриє цей документ, зможе витягнути файл схеми.
   Можливо, не варто поширювати платні PDF-документи з прикріпленою схемою.

pdf-export-format-insert = Вставити
pdf-export-format-learn-more = Дізнатися більше

pdf-export-save-template = Зберегти шаблон
pdf-export-save-template-failed =
  .title = Помилка
  .description = Не вдалося зберегти шаблон Typst.

pdf-export-export-document = Експортувати документ
pdf-export-export-all = Експортувати все
pdf-export-export-all-hint = A4, US Letter і по розміру схеми, у нову папку «SKU Назва» всередині вибраної. Назви файлів беруться з артикула (SKU).
pdf-export-export-all-done = Збережено файлів: { $count } у папку { $folder }
pdf-export-export-all-overwrite =
  .title = Перезаписати файли?
  .description = У папці { $folder } вже є: { $files }.
pdf-export-export-all-failed =
  .title = Не все експортовано
  .description = Не вдалося:
pdf-export-studio = Для студії
pdf-export-studio-hint = Сторінки схеми без обкладинки, прев'ю й файл даних для SoftGrid Studio, у папку Export поруч зі схемою. Попередній експорт замінюється.
pdf-export-studio-save-first =
  .title = Спершу збережіть схему
  .description = Експорт кладеться поруч із файлом схеми, а її номер зберігається у форматі .embproj. Оберіть, куди зберегти схему.
pdf-export-studio-unsaved =
  .title = Зберегти схему й експортувати?
  .description = Є незбережені зміни. Файл { $file } буде перезаписано.
pdf-export-studio-folder =
  .title = Вкажіть папку схеми
  .description =
   Оберіть папку, де лежить { $file }: Embroiderly створить у ній папку Export.
   Якщо обрати спільну папку для всіх схем, більше питати не доведеться.
pdf-export-studio-wrong-folder =
  .title = Схема лежить не в цій папці
  .description = У папці { $folder } немає файлу { $file }. Експорт не виконано.
pdf-export-studio-other-pattern =
  .title = Замінити експорт іншої схеми?
  .description = Файл { $file } у папці Export належить іншій схемі з таким самим артикулом або назвою.
pdf-export-studio-failed =
  .title = Експорт для студії не вдався
  .description = Файл даних не оновлено.
pdf-export-studio-on-save = Після кожного збереження
pdf-export-studio-on-save-hint = Кожна схема, яку вже експортовано для студії, експортуватиметься знову сама, у фоні, щойно її збережено зі змінами.
pdf-export-studio-updated = Експорт для студії оновлено
pdf-export-studio-finishing = Завершую експорт для студії…
pdf-export-studio-renamed =
  .title = Експорт для студії не оновлено
  .description = Артикул або назва схеми змінились ({ $name }). Натисніть «Для студії» у вікні експорту PDF.
pdf-export-export-document-failed =
  .title = Помилка
  .description = Не вдалося експортувати документ PDF.

pdf-export-zoom = Масштаб, %
pdf-export-zoom-hint = 100% — реальний розмір аркуша. Ctrl + коліщатко миші змінює масштаб на 1%.
pdf-export-calibration = Реальний розмір на цьому екрані
pdf-export-calibration-hint = Якщо аркуш при 100% не збігається зі справжнім, прикладіть до екрана банківську картку й підженіть рамку під її розмір.
pdf-export-calibration-card = Банківська картка
pdf-export-calibration-reset = Скинути

pdf-export-image = Зберегти як зображення
pdf-export-image-format = Формат
pdf-export-image-hint = Зберігає сторінку, яка зараз у превʼю, 300 dpi.
pdf-export-image-png = PNG без фону
pdf-export-image-jpeg = JPEG на білому фоні
pdf-export-image-all-pages = Усі сторінки ({ $count }), у папку
pdf-export-image-save = Зберегти зображення
pdf-export-image-saved = Зображення збережено, { $dpi } dpi

pdf-export-assets = Ресурси
pdf-export-assets-fonts = Шрифти
pdf-export-assets-images = Зображення
pdf-export-assets-files = Інші файли

pdf-export-assets-add-files = Додати файли
pdf-export-assets-remove-file = Видалити файл

pdf-export-assets-file-removal =
  .title = Підтвердіть видалення
  .description = Ви дійсно хочете видалити файл { $fileName }?

pdf-export-settings = Налаштування
pdf-export-settings-font-size = Розмір шрифту
pdf-export-settings-font-ligatures =
  .label = Злиття знаків коду (лігатури)
  .description = Перетворювати комбінації знаків на кшталт -> або != у суцільні символи (→ та ≠ відповідно).
pdf-export-settings-line-wrapping = Перенесення рядків

pdf-export-output = Параметри виводу
pdf-export-output-paper = Формат паперу
pdf-export-output-paper-description = Поля, розміщення, перекриття, масштаб і склад схем (кольорова, ч/б) запам'ятовуються окремо для кожного формату.
pdf-export-output-paper-a4 = A4
pdf-export-output-paper-us-letter = US Letter
pdf-export-output-paper-fit = По розміру схеми (одна сторінка)
pdf-export-output-page = Сторінка
pdf-export-output-placement = Розміщення схеми на аркуші
pdf-export-output-placement-option =
    { $value ->
        [top-left] Зверху зліва
        [top-center] Зверху по центру
        [top-right] Зверху справа
        [center-left] По центру зліва
        [center] По центру
        [center-right] По центру справа
        [bottom-left] Знизу зліва
        [bottom-center] Знизу по центру
       *[bottom-right] Знизу справа
    }
pdf-export-output-scaling = Масштаб
pdf-export-output-scale-mode-percent = У відсотках від реального розміру
pdf-export-output-scale-mode-mm = Розмір клітинки в мм
pdf-export-output-cell-size = Розмір клітинки, мм
pdf-export-output-grid = Сітка
pdf-export-output-grid-numbers = Нумерація сітки
pdf-export-output-grid-numbers-contour = По контуру схеми
pdf-export-output-grid-numbers-frame = Зверху й зліва на кожній сторінці
pdf-export-output-minor-lines = Тонкі лінії: колір і товщина, мм
pdf-export-output-major-lines = Основні лінії (кожні 10): колір і товщина, мм
pdf-export-output-center-lines = Центральні лінії
pdf-export-output-center-lines-style = Центральні лінії й контур схеми: колір і товщина, мм
pdf-export-output-charts = Схеми
pdf-export-output-scale = Масштаб, %
pdf-export-output-scale-description = 100% = реальний розмір вишивки за каунтом тканини (напр., 1,81 мм на клітинку для 14 каунта).
pdf-export-output-margin = Поля сторінки, мм
pdf-export-output-margins-lock = Змінювати всі поля разом
pdf-export-output-margins-unlock = Змінювати кожне поле окремо
pdf-export-output-margin-side = { $key ->
  *[marginTop] Верхнє
   [marginRight] Праве
   [marginBottom] Нижнє
   [marginLeft] Ліве
}
pdf-export-output-label-size = Розмір цифр сітки, pt
pdf-export-output-overlap = Перекриття між сторінками, клітинок
pdf-export-output-color-chart = Кольорова схема
pdf-export-output-mono-chart = Чорно-біла схема
pdf-export-output-template-outdated = Поточний шаблон не читає ці налаштування. Скиньте його до стандартного, щоб вони працювали.
pdf-export-design = Оформлення
pdf-export-design-hint = Тексти, картинки й розміри, які шаблон дозволяє змінювати. Картинки беруться з ресурсів шаблону (пресету).
pdf-export-design-no-image = Без картинки
pdf-export-output-reset-template = Скинути шаблон
pdf-export-output-reset-template-hint = Замінити код шаблону найновішим стандартним (щоб отримати нові можливості експорту).
pdf-export-output-reset-template-confirmation =
  .title = Скинути шаблон
  .description = Код шаблону буде замінено стандартним. Після збереження ваші зміни буде втрачено. Продовжити?

pdf-export-unsaved-changes =
  .title = Незбережені зміни
  .description = Шаблон PDF має незбережені зміни. Чи хочете ви зберегти його перед закриттям?

pdf-export-preset = Пресет
pdf-export-preset-custom = Власний шаблон схеми
pdf-export-preset-builtin = Embroiderly (стандартний)
pdf-export-preset-option = { $name } · v{ $version }{ $matches ->
    [yes] {" "}· за розміром
   *[no] {""}
  }
pdf-export-preset-more = Інші дії з пресетом
pdf-export-preset-status-custom = Схема має власний шаблон, не з бібліотеки.
pdf-export-preset-status-same = Як у пресеті.
pdf-export-preset-status-changed = Змінено в цій схемі: { $settings ->
    [0] {""}
   *[other] налаштувань: { $settings }
  }{ $template ->
    [yes] { $settings ->
        [0] шаблон
       *[other] {", "}шаблон
      }
   *[no] {""}
  }.
pdf-export-preset-updated-since = Пресет оновлено з v{ $from } до v{ $to }.
pdf-export-preset-update = Оновити пресет
pdf-export-preset-builtin-readonly = Стандартний пресет не змінюється. Збережіть зміни як новий пресет.
pdf-export-preset-reset = Скинути до пресета
pdf-export-preset-name = Назва
pdf-export-preset-save-as-new = Зберегти як новий
pdf-export-preset-rule = Для схем розміру
pdf-export-preset-rule-hint = За більшою стороною схеми. Нова схема сама отримує пресет свого розміру.
pdf-export-preset-size-option = { $value ->
    [small] Малі (до 100 стібків)
    [medium] Середні (101–200 стібків)
    [large] Великі (понад 200 стібків)
   *[any] Будь-якого розміру
  }
pdf-export-preset-size-custom = Інше ({ $min }–{ $max } стібків)
pdf-export-preset-picked-by-size = Підібрано пресет «{ $name }» за розміром схеми
pdf-export-preset-import = Імпортувати пресет…
pdf-export-preset-export = Експортувати пресет…
pdf-export-preset-rename = Перейменувати (назва з поля)
pdf-export-preset-duplicate = Дублювати
pdf-export-preset-versions = Версії
pdf-export-preset-version = v{ $version } · { $date }
pdf-export-preset-delete = Видалити пресет
pdf-export-preset-copy-name = { $name } (копія)
pdf-export-preset-updated = Пресет оновлено до v{ $version }
pdf-export-preset-imported = Пресет «{ $name }» v{ $version } у бібліотеці
pdf-export-preset-exported = Пресет збережено у файл { $name }
pdf-export-preset-failed =
  .title = Помилка
  .description = Не вдалося виконати дію з пресетом.
pdf-export-preset-invalid-file =
  .title = Це не пресет
  .description = Файл не схожий на пресет експорту PDF (.sgtpl).
pdf-export-preset-missing =
  .title = Пресет не знайдено
  .description = Пресета «{ $id }» немає в бібліотеці на цьому комп'ютері. Використано копію шаблону зі схеми. Імпортуйте пресет, щоб схема знову брала його.
pdf-export-preset-select-confirmation =
  .title = Застосувати пресет
  .description = Шаблон і налаштування цієї схеми буде замінено пресетом. Продовжити?
pdf-export-preset-reset-confirmation =
  .title = Скинути до пресета
  .description = Зміни налаштувань і шаблону, зроблені для цієї схеми, буде прибрано. Продовжити?
pdf-export-preset-import-outdated =
  .title = Пресет не новіший
  .description = У бібліотеці вже є «{ $name }» такої ж або новішої версії (у файлі v{ $version }). Однаково зробити версію з файлу поточною?
pdf-export-preset-delete-confirmation =
  .title = Видалити пресет
  .description = Пресет «{ $name }» і всі його версії буде видалено з бібліотеки. Ця схема залишить собі копію шаблону. Продовжити?
pdf-export-preset-restore-confirmation =
  .title = Відновити версію
  .description = Версія v{ $version } стане поточною (як нова версія). Новіші версії лишаться в списку. Продовжити?

## Chart image export.

pattern-image = Зберегти схему як зображення
pattern-image-format = Формат
pattern-image-png = PNG без фону
pattern-image-jpeg = JPEG з кольором тканини
pattern-image-hint = Зберігає всю схему такою, як її показує редактор: режим показу, символи, сітка, лінійки, проміжки, приховані шари.
pattern-image-size = { $width } × { $height } px
pattern-image-save = Зберегти зображення
pattern-image-saved = Зображення збережено: { $width } × { $height } px
pattern-image-failure = Не вдалося створити зображення.

## Separate windows of the import and the export.

tool-window-open = В окреме вікно
tool-window-refresh = Підтягнути зміни схеми
tool-window-open-failure = Не вдалося відкрити окреме вікно.
tool-window-pattern-closed = Не вдалося завантажити схему. Можливо, її закрито.
tool-window-import-failure = Не вдалося відкрити схему у вікні редактора. Можливо, його закрито.
