# Перевод: подготовка к экзамену RU → EN

Одностраничный сайт на чистых HTML/CSS/JS, без сборки. Работает на GitHub Pages.

- Экзамен: русский → английский, 22 декабря 2026.
- Тексты EN → RU убраны после экзамена 15 декабря (сборка `tools/build_texts.py` оставляет только RU → EN).

## Файлы

- `index.html`, `css/style.css`, `js/app.js`: сайт.
- `data/texts.js`: тексты и отрывки (генерируется скриптом, руками не править).
- `img/decor/`: наклейки (оригиналы `.jpg` и вырезанные `.webp`), `img/icons/`: иконки для телефона.
- `tools/build_texts.py`: сборка `data/texts.js` из .docx; `tools/report.txt`: отчёт последней сборки.
- `tools/attest.py`: разбор списка слов аттестации и поиск этих слов в текстах (их подсвечивает сайт).
- `tools/cutout.py`: вырезает фон у картинок-наклеек.

## Как обновить тексты

1. Положить подборки в `src/` (имя содержит `Texts`), разборы `textes_N-M` в `src/razbory/`, список слов аттестации как `src/attest.docx`.
2. `python3 tools/build_texts.py` (нужен pandoc).

## Проверка плана на другую дату

Добавь к адресу `?today=2026-12-14`.

## Как включить GitHub Pages

Settings → Pages → Build and deployment → Source: «Deploy from a branch», Branch: `main`, папка `/ (root)` → Save.
