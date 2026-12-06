# CLOTHES — пошаговый переход с демо на Supabase + Vercel

Документ для человека, который впервые настраивает проект. Никуда не вставляйте реальные
ключи в чат, скриншоты, код или коммиты. Все значения ниже — только имена переменных
и примеры формата.

## Что уже готово

- Код автоматически переключается в Supabase-режим, если заданы **три** переменные:
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- Если не задана хотя бы одна из трёх, сайт молча уходит в демо-режим. На Vercel это
  означает временное файловое хранилище и баннер «демо».
- Миграции лежат в `supabase/migrations/0001_init.sql`, `0002_chat.sql`,
  `0003_upgrade.sql`, `0004_size_guide_fit.sql` и `0005_size_guide_stretch.sql`.
  Пример демо-контента — `supabase/seed.sql`.

---

## Шаг 1. Создать проект Supabase

1. Откройте https://supabase.com/dashboard и войдите в аккаунт.
2. Нажмите **New project**.
3. Заполните поля:
   - **Name**: `clothes-store` (или любое понятное имя);
   - **Database Password**: придумайте длинный пароль и сохраните его в менеджере паролей.
     Приложению этот пароль не нужен, он понадобится только для прямого доступа к БД;
   - **Region**: выберите ближайший регион (для Узбекистана обычно подходит `
     eu-central-1` / Frankfurt);
   - **Pricing Plan**: `Free` достаточно для проверки.
4. Нажмите **Create new project** и дождитесь статуса `Active` (обычно 1–3 минуты).

Если при создании вы отключили **Data API**, включите его:
Project Settings → **Integrations** → **Data API** → включите Data API и
`Automatically expose new tables`.

---

## Шаг 2. Узнать URL и ключи

В проекте нажмите кнопку **Connect** (вверху) или откройте
Project Settings → **API Keys**.

Скопируйте:

| Что в панели Supabase | Куда вставить в Vercel | Формат |
|---|---|---|
| **Project URL** | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| **Publishable key** | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `sb_publishable_...` |
| **Secret key** | `SUPABASE_SERVICE_ROLE_KEY` | `sb_secret_...` |

Важно:

- поле называется `...ANON_KEY`, но в новом формате туда корректно вставляется
  **publishable key**; установленная версия `@supabase/supabase-js` поддерживает
  `sb_publishable_...` и `sb_secret_...`;
- legacy-ключи `anon` / `eyJ...` и `service_role` / `eyJ...` тоже работают;
- `SUPABASE_SERVICE_ROLE_KEY` обходит RLS — только сервер, только переменная окружения;
- база данных **не** использует пароль из Шага 1 через API, этот пароль никуда в Env не добавляем.

---

## Шаг 3. Применить миграции строго по порядку

Project → **SQL Editor** → **New query**.

Выполните по очереди, каждый раз нажимая **Run**:

1. `supabase/migrations/0001_init.sql`
2. `supabase/migrations/0002_chat.sql`
3. `supabase/migrations/0003_upgrade.sql`
4. `supabase/migrations/0004_size_guide_fit.sql` — опциональное поле посадки
   для подбора размера; без него приложение работает с обычной посадкой.
5. `supabase/migrations/0005_size_guide_stretch.sql` — опциональная эластичность
   ткани; без неё эластичность не предполагается и не учитывается.
6. `supabase/seed.sql` — **только если нужны демонстрационные товары**. Для реального
   магазина можно пропустить и внести товары через админку.

Каждый запрос должен завершиться без красных ошибок. После каждого шага обновляйте
результат, прежде чем запускать следующий.

### Жёсткие правила

- `0001_init.sql` **не идемпотентен**: на уже заполненной базе его повторный запуск
  вызовет ошибку. Не «чините» это удалением таблиц с данными.
- `0002_chat.sql`, `0003_upgrade.sql`, `0004_size_guide_fit.sql` и
  `0005_size_guide_stretch.sql` можно повторно запускать, но без необходимости
  этого делать не нужно. `0004`/`0005` не меняют существующие строки — только
  добавляют колонки, если их ещё нет.
- `0003_upgrade.sql` ожидаемо меняет старую роль `admin` на `owner` в `admin_roles`.
- Не редактируйте схему через Table Editor вручную: так изменения не попадают в
  историю миграций. Для изменений добавляйте новую миграцию.
- На проекте с данными сначала сделайте backup/экспорт (Database → Backups, если
  доступно на тарифе, или `pg_dump`) и проверьте SQL на отдельном тестовом проекте.

### Проверка после миграций

В том же SQL Editor выполняйте read-only запросы:

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
```

Ожидается 25 таблиц и `rowsecurity = true` у каждой.

```sql
select proname
from pg_proc
where proname in (
  'place_order', 'cancel_order', 'reactivate_order', 'adjust_inventory',
  'release_expired_reservations', 'chat_consume_otp', 'is_admin',
  'is_owner', 'is_manager', 'current_actor_name'
)
order by proname;
```

```sql
select id, data ? 'shipping_methods' as has_shipping
from store_settings
where id = 1;
```

Должна быть строка `id = 1` с `has_shipping = true`. Если `seed.sql` не применялся,
зайдите в админку → **Настройки** → способы доставки и сохраньте их. Без этого
`place_order` отклоняет все заказы с ошибкой `VALIDATION:delivery_method`.

```sql
select bucket_id, public
from storage.buckets
where id = 'product-images';
```

Ожидается `public = true`.

---

## Шаг 4. Создать сотрудников и роли

Authentication → **Users** → **Add user**.

Для каждого сотрудника:

1. Введите email и пароль (или используйте **Invite user**).
2. Скопируйте **UUID** пользователя из таблицы Users (колонка UID).
3. В SQL Editor выполните (подставьте реальный UUID вместо `<UUID>`):

```sql
insert into admin_roles (user_id, role)
values ('<UUID>', 'owner')
on conflict (user_id) do update set role = excluded.role;
```

Роли:

- `owner` — всё, включая настройки и сотрудников;
- `manager` — товары, заказы, остатки, размеры, образы, чаты;
- `seller` — только чаты.

Для продавца/менеджера повторите с нужной ролью. Если роль Legacy `admin`, она
приравнивается к `owner`, но лучше использовать явные имена.

Чтобы сотрудник отображался как оператор чата:

```sql
insert into chat_operators (user_id, display_name)
values ('<UUID>', 'Менеджер CLOTHES')
on conflict (user_id) do nothing;
```

Необязательно, для подписей в истории изменений:

```sql
insert into staff_profiles (user_id, display_name)
values ('<UUID>', 'Менеджер CLOTHES')
on conflict (user_id) do update set display_name = excluded.display_name;
```

### Настройки Auth

Authentication → **URL Configuration**:

- **Site URL** = `https://<ваш-домен>`;
- **Redirect URLs** добавить: `https://<ваш-домен>/**`.

Authentication → **Providers** → **Email**: после ручного создания пользователя
убедитесь, что email подтверждён (в Users должна быть дата в колонке подтверждения).
Если подтверждение выключено — вход работает сразу; если включено — подтвердите
пользователя вручную через меню строки пользователя.

---

## Шаг 5. Заполнить переменные на Vercel

Vercel → ваш проект → **Settings** → **Environment Variables** → **Add New**.

Для каждой переменной:

1. в поле **Name** введите точное имя;
2. в поле **Value** вставьте значение;
3. отметьте среды **Production**, **Preview** и **Development** (рекомендуется одинаковая
   конфигурация, чтобы preview не уходил в демо);
4. нажмите **Save**.

### Обязательные

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://clothes-store-eight.vercel.app` или ваш домен |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL из Шага 2 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key (`sb_publishable_...`) из Шага 2 |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key (`sb_secret_...`) из Шага 2 |
| `SESSION_SECRET` | случайная строка ≥16 символов |
| `CRON_SECRET` | ещё одна случайная строка ≥16 символов |

Сгенерировать каждую случайную строку локально:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Запустите команду два раза: один результат для `SESSION_SECRET`, второй для `CRON_SECRET`.
Значения сохраните только в Vercel и в менеджере паролей. Не показывайте их в чате.

### Необязательные

| Name | Когда нужна |
|---|---|
| `CHAT_OTP_WEBHOOK_URL` | восстановление истории чата на другом устройстве |
| `CHAT_OTP_WEBHOOK_TOKEN` | если ваш SMS-вебхук требует `Authorization: Bearer ...` |
| `CHAT_OTP_SECRET` | отдельный HMAC-ключ для OTP; иначе используется `SESSION_SECRET` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | уведомления о заказах и новых чатах |

Webhook получает `POST` с JSON:

```json
{ "phone": "TEST_PHONE_PLACEHOLDER", "code": "123456", "purpose": "clothes-chat-recovery" }
```

Без `CHAT_OTP_WEBHOOK_URL` production-эндпоинт OTP честно отвечает
`502 {"error":"otp_delivery_not_configured"}`. Это ожидаемое поведение, а не сбой.

### Обязательно удалить/не задавать

`DEMO_DATA_DIR`, `ADMIN_DEMO_PASSWORD`, `CLICK_MERCHANT_ID`, `CLICK_SERVICE_ID`,
`CLICK_SECRET_KEY`, `CLICK_CALLBACK_URL`, `CLICK_TEST_MODE`, `PAYME_MERCHANT_ID`,
`PAYME_SECRET_KEY`, `PAYME_CALLBACK_URL`, `PAYME_TEST_MODE`.

---

## Шаг 6. Пересобрать и проверить деплой

1. Vercel → **Deployments** → у последнего деплоя `⋯` → **Redeploy**.
   Это обязательно: `NEXT_PUBLIC_*` встраиваются в сборку на этапе `build`.
2. Дождитесь `Ready`.
3. Откройте сайт:
   - `https://<домен>/ru` — баннера демо-режима нет;
   - `https://<домен>/admin/login` — вход email/паролем Supabase;
   - `https://<домен>/api/customer/lists` → `200`;
   - `https://<домен>/api/chat/state` → `200`.
4. Если баннер демо остался — значит, одна из трёх Supabase-переменных пустая или
   опечатка в имени. Исправьте и сделайте **Redeploy** снова.
5. Создайте тестовый товар с фото, оформите тестовый заказ, проверьте его в админке.
6. Проверьте избранное и «недавно просмотренное» после 5–8 перезагрузок: данные
   должны сохраняться в базе, а не в `/tmp`.

Локальная проверка перед коммитом (значения не печатает):

```powershell
npm run vercel:check
npm run typecheck
npm run lint
npm test
npm run build
```

После деплоя:

```powershell
npm run smoke https://<домен>
npm run smoke:chat https://<домен>
```

Проверка cron вручную (secret не печатается):

```powershell
curl -H "Authorization: Bearer $env:CRON_SECRET" https://<домен>/api/cron/release-expired-reservations
```

`vercel.json` запускает его ежедневно в 03:00 UTC. Таймout резерва по умолчанию —
30 минут, поэтому на Hobby-плане автоматическая уборка может идти раз в сутки.

---

## Частые ошибки

| Симптом | Причина | Что делать |
|---|---|---|
| Баннер демо на сайте | пустая/неверная одна из 3 переменных Supabase | проверить Name/Value, Redeploy |
| Вход в админку отклонён: «нет прав» | нет строки в `admin_roles` | вставить UUID с ролью |
| `VALIDATION:delivery_method` при заказе | пустые `shipping_methods` в `store_settings` | сохранить настройки в админке или применить `seed.sql` |
| Загрузка фото не работает | нет бакета `product-images` | перезапустить `0001_init.sql` только на чистой базе |
| OTP `502 otp_delivery_not_configured` | не задан webhook | задать `CHAT_OTP_WEBHOOK_URL` |
| Cron `401` | нет `CRON_SECRET` | добавить переменную и Redeploy |
| Ошибка при повторном `0001_init.sql` | скрипт не идемпотентен | не запускать повторно на рабочей базе |
