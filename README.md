# Журнал тренувань

CRM персонального тренера: розклад, клієнти, абонементи, оплати й борги, переноси, статистика, Telegram-бот.

- `app/` — веб-додаток (Appwrite Sites, статичний). Адреса сервера — у `app/config.js`.
- `functions/trainer/` — Appwrite Function (Node 22, без залежностей): API, Telegram-бот, щохвилинні нагадування.
  Під час першого запуску сама створює базу `trainer` і колекції. Працює з динамічним ключем функції.
- `test/` — тести логіки: `node test/run.mjs`.

Безпека: вхід за номером телефону й паролем (PBKDF2), обмеження спроб, скидання пароля через Telegram.
Бот підключається лише після підтвердження номера кнопкою «Надіслати мій номер» — номер має збігатися з номером у журналі.

## Хостинг (з грудня 2026)
- Застосунок (`app/`) — GitHub Pages (workflow `.github/workflows/pages.yml`).
- Сервер — Supabase Edge Function `trainer` (проєкт alviva-tasks) + Postgres (`public.trainer_docs`). Код функції — тонкий `index.ts`,
  що імпортує `app/_srv/trainer.js` з jsDelivr за хешем коміту. Збірка: `./build-server.sh`, потім оновити хеш у функції.
- «Будильник» (нагадування) — pg_cron-завдання `trainer-tick` щохвилини.
- Перенесення даних: `app/migrate.html` (зі старого Appwrite-сервера або з файлу бекапу).
- Старий варіант (Appwrite): `functions/trainer/src/main.js`, `store-appwrite.js`.
