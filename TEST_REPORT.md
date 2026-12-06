# Отчёт о тестировании — CLOTHES

## Phase 1.4 — BEQASAM VODIY production safety

Дата: 6 декабря 2026 г. Рабочая ветка: `fix/production-safety`.

- Private repository: `avaluna-09/beqasam-vodiy`; единственный remote `origin` ведёт на него. CLOTHES не изменялся.
- Source baseline: `3588da08c644b9f3d55ca61a44217f4e3f42325e`. Snapshot commit на клиентском `main`: `a7aabfbb705dd32c92aa51934a737c0583cc5c1a`.
- Runtime явно различает build, development, test и production. Тесты всегда используют demo fixture; production требует три Supabase credentials и не переключается на demo при отсутствии конфигурации или ошибках Supabase.
- Checkout и chat завершаются безопасным `503` без обязательной конфигурации. Demo admin authentication остаётся выключенной в production. Tracking lookup больше не возвращает access token.
- Typecheck PASS; ESLint PASS без ошибок и предупреждений; production build PASS с 49 статическими страницами; Vitest PASS, 25 файлов и 172/172 теста.
- Storefront/order smoke PASS, 43/43 на локальном production build с изолированным demo storage. Chat smoke PASS, 26/26 на локальном development server с изолированными данными.
- Отдельный development smoke дал 42/43: synthetic tracking token обнаруживался в Next Flight script dev-server. В production build эта же privacy-проверка прошла; dev-only результат сохранён как диагностическое ограничение.
- Production readiness в текущем окружении ожидаемо blocked: отсутствуют `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, `CRON_SECRET`. Полная синтетическая конфигурация прошла. Значения не печатались.
- Secret scan: высокоуверенные GitHub, Stripe, Telegram, AWS и private-key patterns не найдены. Scan выводил только filenames. В отчётах email-адреса и телефонные номера не найдены.
- Ранее отмеченный checkout guard timeout не воспроизвёлся: изолированный набор 5/5 и полный Vitest прошли. Первопричина исходного timeout не подтверждена.
- Установка зависимостей сообщила о 16 advisories: 1 low, 9 moderate, 3 high, 3 critical. Автообновления не выполнялись; `package-lock.json` не менялся.
- GitHub rulesets API ответил `403`: для private repository требуется GitHub Pro. Main остаётся без protection; использовать отдельные ветки, PR, review и проверки.
- Production database, CLOTHES services, Vercel, Supabase, платёжные сервисы и deployment не затрагивались.

Дата: 24 ноября 2026 · Next.js 15.5.29 · Node 22.12.0 · Windows

## 1. Статические проверки

| Проверка | Команда | Результат |
|---|---|---|
| Типы | `tsc --noEmit` | ✅ 0 ошибок |
| Линтер | `next lint` | ✅ 0 ошибок, 0 предупреждений |
| Production-сборка | `next build` | ✅ успешно, 47 страниц (SSG + dynamic), middleware 34.2 kB |

## 2. Модульные тесты (Vitest) — 31/31 ✅

`npm run test` · 6 файлов, 31 тест, ~2.8 с

### checkout-validation (7)
- валидный payload принимается, телефон нормализуется к `998XXXXXXXXX`;
- отклоняются не-узбекские номера (+7, короткие, длинные);
- пустая корзина, количество 0 / 21 / дробное — отклоняются;
- обязательно согласие с политикой;
- заполненный honeypot отклоняется;
- неизвестный регион и локаль отклоняются;
- слишком короткие имя и адрес отклоняются.

### demo-store (11) — зеркалят гарантии Supabase `place_order` RPC
- цена берётся из БД, клиентские цены игнорируются; номер `CL-000001`, статусы `new` / `awaiting_confirmation`;
- скидка применяется (пальто 1 290 000 → 1 090 000);
- остаток списывается после покупки;
- заказ сверх остатка отклоняется, остаток не трогается (no overselling);
- **два конкурентных заказа на последнюю единицу: ровно один успешен**;
- повторный `idempotency_key` возвращает тот же заказ, дубликатов нет;
- пустая корзина / неизвестный вариант / неизвестный способ доставки отклоняются;
- **отмена возвращает остаток ровно один раз** (повторная отмена не добавляет);
- последовательные номера заказов;
- скрытый товар исчезает из витрины и не заказывается.

### telegram (3)
- сообщение содержит номер, позиции, количество, телефон, город;
- HTML в клиентских полях экранируется (`<script>` → `&lt;script&gt;`);
- без настроек отправка пропускается и никогда не бросает исключение.

### rate-limit (2)
- 10 запросов в окне проходят, 11-й блокируется с `retryAfterSec`;
- ключи (IP) отслеживаются независимо.

### utils (5)
- формат сум `349 000 so'm`, телефоны +998, slug из кириллицы, номера заказов, effective price / stock.

### chat-store (3)
- диалог создаётся, история хранится, счётчики непрочитанных ведутся раздельно для покупателя и продавца;
- поиск по имени/телефону/товару/последнему сообщению;
- OTP: неверный код не расходуется, верный — одноразовый, новая сессия получает доступ только после привязки;
- статус и назначение продавца обновляются, имя сотрудника подставляется в диалог.

## 3. Смоук-тест production-сервера — 29/29 ✅

`next build` → `next start` → `npm run smoke` (демо-режим, реальные HTTP-запросы)

- `/` → редирект на `/ru`;
- 13 страниц витрины (RU/UZ, women/men, каталог, корзина, checkout, 6 инфо-страниц) → 200;
- страница товара → 200 + JSON-LD; несуществующий товар → 404;
- `sitemap.xml` содержит товары обоих локалей; `robots.txt` закрывает `/admin`;
- `/admin` без сессии → редирект на логин; `/admin/login` → 200;
- `api/cart/validate` возвращает серверную цену;
- checkout с телефоном +7 → 400;
- checkout создаёт заказ `CL-XXXXXX`;
- повтор с тем же idempotency-ключом → тот же номер;
- страница успеха с cookie показывает номер и позиции; без cookie детали скрыты;
- остаток списан ровно один раз, несмотря на два запроса;
- `/api/chat/state` без сессии не раскрывает историю, `/api/admin/chats` без админ-сессии → 401.

### Чат: end-to-end smoke — 26/26 ✅

`npm run smoke:chat http://localhost:3001` (демо-данные в отдельном `DEMO_DATA_DIR`)

- гость получает подписанный `httpOnly`-cookie, телефон в query не открывает историю;
- витрина показывает лаунчер, страница товара — «Спросить у продавца»;
- `/admin/chats` и chat API закрыты для неавторизованных;
- снимок товара (фото, цена, размер, цвет) попадает в диалог;
- сообщение покупателя сохраняется и переживает refresh, счётчики непрочитанных раздельны;
- продавец видит список/историю/телефон, отмечает прочитанным, отвечает, меняет статус и назначает сотрудника;
- ответ продавца появляется у покупателя, OTP восстанавливает историю на новой сессии, старая история остаётся приватной;
- SSE-эндпоинты требуют соответствующих сессий.

Браузерная проверка (две вкладки, демо-сервер): лаунчер → форма «Ваше имя / +998» → диалог; кнопка на странице товара прикрепляет товар; открытый диалог покупателя получил ответ продавца из `/admin/chats` через SSE за ~1.9 с. Консоль — 0 ошибок. Computed Style referenced the previous Dark Luxury theme; the post-redesign palette is verified in section 7 below.

## 4. Что НЕ проверено против реальных сервисов (нужны credentials)

| Интеграция | Статус | Что нужно для проверки |
|---|---|---|
| Supabase `place_order` / `cancel_order` RPC | Код написан, семантика покрыта тестами демо-адаптера | Проект Supabase: выполнить `0001_init.sql` + `seed.sql`, прогнать сценарии checkout/отмены |
| Supabase Auth + `admin_roles` | Код написан | Пользователь в Auth + запись в `admin_roles` |
| Supabase Storage (загрузка фото) | Код написан | Бакет `product-images` из миграции |
| Telegram отправка/ретрай | Сборка сообщения и пропуск без настроек протестированы; реальная отправка — нет | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` |
| Supabase chat `0002_chat.sql` + Realtime → SSE | Демо-репозиторий и серверные SSE-гейты проверены; реальный Realtime — нет | Проект Supabase, выполнить `0002_chat.sql`, подписка service-ролью |
| OTP-доставка в production | Демо-код показан в UI и проверен; вебхук — нет | `CHAT_OTP_WEBHOOK_URL`, `CHAT_OTP_WEBHOOK_TOKEN` |
| Telegram-уведомление о новом чате | Код написан, реальная отправка — нет | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` |
| Click / Payme | Только архитектурные заглушки (намеренно не активны) | Merchant-credentials + реализация callback-потоков |
| Vercel деплой | Сборка совместима | Подключённый Supabase в переменных окружения |

## 5. Найденные и исправленные дефекты в процессе

1. `saveProductAction` обращался к `id`, отсутствующему в типе `ProductInput` → деструктуризация `id` отдельно; проверка уникальности slug теперь учитывает и скрытые товары.
2. ESLint: `prefer-const` в demo-store; `useMemo`-зависимости в purchase-panel → исправлено.
3. Скрипт генерации seed (Node strip-types) исключён из tsconfig — запускается отдельно.
4. Смоук-тест страницы успеха изначально не передавал `?number=` — уточнён под реальный клиентский поток (`checkout-form` делает `router.push(...?number=…)`).
5. `SupabaseChatRepository.getOrCreateThread` возвращал `Promise` без `await` — исправлено на `(await …) ?? existing`.
6. Тест чата ожидал `sellerUnread = 0` сразу после сообщения покупателя — ожидание исправлено на `1`; сброс проверяется отдельно.
7. ESLint: неиспользуемая переменная `thread` и зависимости хуков в `ChatWidget` — устранены.
8. Чат-смоук искал `HttpOnly` в уже обрезанной паре cookie — проверка переведена на исходный `Set-Cookie`.

## 6. Список недостающих внешних данных (перед запуском)

- [ ] `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- [ ] Админ-пользователь Supabase Auth + `insert into admin_roles …`
- [ ] `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`
- [ ] Чат: `supabase/migrations/0002_chat.sql`, записи `chat_operators`, `CHAT_OTP_WEBHOOK_URL` (+ токен)
- [ ] `NEXT_PUBLIC_SITE_URL` — боевой домен
- [ ] Реальные товары/фото/остатки (замена демо через админку)
- [ ] Контакты, тарифы доставки, юридические тексты (Настройки / словари)

Локально всё работает без них: демо-режим, админка `/admin/login` (пароль из `ADMIN_DEMO_PASSWORD`, в `.env.local` — `clothes-admin`).

## 7. Редизайн Pistachio & Bronze — повторные проверки

Повторно после полной замены визуальной системы (24 ноября 2026):

| Проверка | Результат |
|---|---|
| `npm run typecheck` | ✅ 0 ошибок |
| `npm run lint` | ✅ 0 ошибок, 0 предупреждений |
| `npm run test` | ✅ 31/31 |
| `npm run build` | ✅ успешно, 48 страниц (включая `/icon.svg`), middleware 34.2 kB |
| `node scripts/smoke-test.mjs http://localhost:3000` | ✅ 29/29 |
| `node scripts/chat-smoke.mjs http://localhost:3001` | ✅ 26/26 (изолированный `DEMO_DATA_DIR`) |

Исправлено переполнение на 320 px: уменьшены логотип, кнопки и отступы шапки,
а заголовок editorial переведён на адаптивный `clamp()`. Повторная проверка в iframe
320 px: `document.scrollWidth = 310`, `clientWidth = 310`, переполняющих элементов нет
(310 вместо 320 — вертикальный скроллбар фрейма).

Исправлен React #418 (hydration mismatch) при непустой корзине в `localStorage`:
корень — `useSearchParams()` в `Header`, из-за которого шапка попадала в client-only
Suspense-границу и гидратировалась с уже прочитанными из браузера данными корзины.
`cart-context.tsx` переведён на `useSyncExternalStore` (серверный снимок — пустая
корзина), `useSearchParams()` заменён на чтение `window.location.search` после mount,
лишний `Suspense` в layout удалён. Добавлен `src/app/icon.svg` — 404 `/favicon.ico`
больше не возникает.

### Браузерная проверка (Edge 158, реальный Chromium)

| Проверка | Результат |
|---|---|
| 1440×900: `body` / hero / `h1` | `rgb(245,240,230)` / `rgb(187,199,163)` / `rgb(118,81,60)` |
| 390×844 | `scrollWidth = 390`, сетка 2 колонки, бургер виден, навигация скрыта |
| 320×720 | `scrollWidth = 320`, сетка 2 колонки, переполняющих элементов нет |
| 1440×900 | `scrollWidth = 1430`, сетка 4 колонки, навигация видна |
| Точные тексты | `CLOTHES`, `THE ART OF MODERN STYLE`, `Contemporary fashion. Timeless elegance.`, `EXPLORE COLLECTION`, `STYLE IS AN EXPRESSION.` — на 320/390/1440 |
| Каталог, товар, корзина | Фоны `rgb(245,240,230)`, заголовки `rgb(118,81,60)` |
| Чат | Лаунчер открывает виджет; «Спросить у продавца» прикрепляет фото/название/цену/размер/цвет |
| Админка | `/admin/chats` после входа `clothes-admin`: `Чаты — CLOTHES`, фильтры и список переписок |
| Корзина UI | Quick-add → выбор XS → badge `1` → товары и `189 000 so'm` на странице корзины |
| Консоль | 0 ошибок: пустая корзина, 1 товар в `localStorage`, quick-add → переход в корзину, hard reload `/ru/cart`, `/ru/about`, каталог, админка. React #418 и 404 favicon устранены |

Скриншоты: `verification-screenshots/` (8 PNG: home, editorial, catalog, product, cart, chat, admin).
Последние исправления (корзина/иконка) визуально ничего не меняют, поэтому снимки остаются репрезентативными.
Для сравнения сохранён снимок прежней темы: `verification-screenshots/before-home-mobile.png`.

## 8. Исправление hover-swap фотографий товаров (24 ноября 2026)

Причина: в `ProductCard` поверх основного фото рендерился второй `<Image>` с
`opacity-0 ... group-hover:opacity-100`, а глобальный CSS `.group:hover .product-image`
добавлял `scale(1.055)`. При наведении на карточку второе изображение становилось
видимым — казалось, что фотография товара «мигает» и меняется.

Изменено:

- `src/components/products/product-card.tsx` — удалены `hoverImage` и весь второй
  `<Image>`; карточка всегда показывает только `product.images[0]`.
- `src/styles/globals.css` — удалено правило `.group:hover .product-image` и
  `transition-transform`; класс `.product-image` теперь только `object-cover`.
  Никаких `:hover`-правил для изображений больше нет.

Галерея на странице товара не тронута: миниатюры, lightbox и стрелки по-прежнему
переключают фото вручную.

Проверено в браузере после сборки:

| Проверка | Результат |
|---|---|
| `/ru/women`, `/ru/men`, `/ru`, `/ru/catalog` | по 1 `<img>` на карточку, `opacity = 1`, `transform = none`, классы без `opacity-0` / `group-hover` |
| `/ru/catalog?search=платье`, `?category=dresses`, `?gender=men&size=M&sort=price_desc` | то же; 0 ошибок консоли |
| Аудит `document.styleSheets` | правил `:hover` с `img` / `.product-image` — 0 |
| Quick-add → размер S | товар в `localStorage` и на `/ru/cart`, 0 ошибок консоли |
| Избранное | элемент добавлен в `clothes:favorites` |
| Быстрый просмотр | модалка открывается и закрывается кнопкой «Закрыть» |
| Галерея товара | клик по миниатюре (2) меняет main image на `detail-1.jpg`, `aria-current` обновляется |
| Мобильный фрейм 390 px | сетка 2 колонки (`162px 162px`), по 1 статичному изображению на карточку, переполнения нет |

Повторно: `typecheck`, `lint` — 0 ошибок; `test` — 31/31; `build` — 48 страниц.
Инструмент эмуляции `hover` в текущем окружении браузера недоступен (ошибка
`DOM.getNodeForLocation`), поэтому отсутствие смены фото подтверждено аудитом
DOM/CSS: второго изображения и hover-правил для изображений в разметке и стилях нет.

## 9. Этап 1 — безопасность, роли и модель данных (24 ноября 2026)

### Изменённые файлы

- `supabase/migrations/0003_upgrade.sql` — роли, размерные сетки, образы, избранное,
  недавно просмотренное, журнал остатков, резервы, история статусов, платежи,
  RLS-политики и серверные функции. Дополнительно проверено/исправлено:
  - `enforce_active_reservation()` запрещает перевод в активные статусы без живого резерва;
  - `reactivate_order()` перепроверяет остатки и пересоздаёт резерв для отменённого заказа;
  - `release_expired_reservations()` возвращает остаток и отменяет заказ с истёкшим резервом;
  - запись в `product-images` через RLS доступна только `owner`/`manager`.
- `src/lib/security/secrets.ts` — секреты сессий; в production без `SESSION_SECRET` вход запрещён.
- `src/lib/admin/permissions.ts`, `src/lib/admin/auth.ts` — матрица прав:
  `owner`/legacy `admin` — всё, `manager` — всё кроме настроек, `seller` — только чаты.
  `requirePermission()` теперь перенаправляет неавторизованных на `/admin/login`.
- `src/lib/db/repository.ts`, `src/lib/db/demo-store.ts`, `src/lib/db/supabase-store.ts` —
  единый контракт для всех новых сущностей; Supabase-адаптер использует service role
  только на сервере.
- `src/lib/chat/admin.ts`, `src/app/api/admin/chats/**` — доступ к чатам через
  `roleCan(role, "chats")`, а не через один лишь факт входа.
- `src/components/admin/admin-nav.tsx`, `src/app/(admin)/admin/layout.tsx` — навигация
  строится из прав текущей роли; для `seller` остаются только «Чаты».
- `.env.example` — добавлены роли, `SESSION_SECRET`, Click/Payme и OTP-webhook.

### Проверки

| Проверка | Результат |
|---|---|
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 38/38 (после этапа 2) |
| `next build` | ✅ 50 страниц |
| `smoke-test.mjs` | ✅ 29/29 |
| `chat-smoke.mjs` | ✅ 26/26 |

Исправленные ошибки: неавторизованный `/admin/chats` вместо `/admin/login` получал
редирект на `/admin`; смоук не уважал `DEMO_DATA_DIR`; SQL-функции ответа на истёкшие
резервы и реактивации заказа не были связаны с atomic reserve enforcement.

### Дополнительное SQL-усиление после ревью миграций

- `0001_init.sql`: `place_order` теперь проверяет обязательные поля, формат
  `items`, idempotency key и whitelist locale/payment; ключ идемпотентности
  привязан к телефону создателя — угадывание ключа больше не отдаёт чужие
  заказы и токены отслеживания. Повторяющиеся `variant_id` агрегируются, а
  блокировки берутся в стабильном порядке (exclude deadlock/under-count).
- `0002_chat.sql`: `chat_consume_otp` доступен только `service_role`, EXECUTE
  revoked у `anon`/`authenticated` — нельзя пережечь попытки OTP или принять
  чужой код через прямой RPC.
- `0003_upgrade.sql`: возврат остатка при отмене вынесен в идемпотентный AFTER-
  триггер с журналом как источником истины; прямой `DELETE` из `orders` запрещён;
  истёкшие резервы открытых заказов отменяют заказ и возвращают остаток один раз,
  а резервы уже отгруженных заказов остаются выполненными без возврата товара.
  `enforce_active_reservation()` сверяет не только наличие, но и quantity/срок
  резерва; добавлен backfill резервов для до-0003 заказов; admin RLS на заказах
  стал read-only; RLS измерений учитывает активность товара/категории; привилегированные
  RPC явно закрыты от браузерных ролей.
- `seed.sql`: обновление настроек теперь merge, а не затирание ключей,
  добавленных `0003` (`reservation_ttl_minutes`, `low_stock_threshold`).

Эти изменения не проверялись против живого Supabase-проекта: локально нет
PostgreSQL/credentials. Требуется прогон миграций на тестовом проекте.

Внешние настройки остаются ранее перечисленными: Supabase credentials, миграции
должны быть применены к реальному проекту, реальные UUID сотрудников с ролями,
`CHAT_OTP_WEBHOOK_URL`, Click/Payme — не настраивались.

## 10. Этап 2 — подбор размера, отслеживание заказа, остатки (24 ноября 2026)

### Изменённые файлы

- `src/lib/sizing/recommend.ts` — рекомендация на основе измерений изделия и параметров
  покупателя; при отсутствии измерений/параметров возвращается `insufficient_data`,
  а не выдуманный размер.
- `tests/sizing.test.ts` — 3 теста алгоритма (точное попадание, альтернативы, недостаток данных).
- `src/components/products/size-finder.tsx`, `src/components/products/purchase-panel.tsx` —
  UI подбора размера на странице товара; подключение к покупке без автоподмены фото.
- `src/app/(storefront)/[locale]/product/[slug]/page.tsx` — передаёт размерные сетки
  и настройки в панель покупки.
- `src/app/(storefront)/[locale]/order/track/page.tsx` — публичная страница статуса
  только по токену доступа; показывает историю переходов.
- `src/app/(storefront)/[locale]/order/success/page.tsx` — ссылка на отслеживание
  с токеном заказа.
- `src/app/(admin)/admin/orders/[id]/page.tsx`, `src/app/(admin)/admin/inventory/page.tsx` —
  админские карточки заказа и остатков: история статусов, резервы, движения SKU.
- `src/lib/admin/actions.ts` — действия для размерных сеток, образов, остатков и статусов;
  ошибки `INSUFFICIENT_STOCK` / `RESERVATION_EXPIRED` переводятся в понятные сообщения.
- `src/lib/db/demo-store.ts` — журнал движений, резервы, история статусов, токены
  и backfill для старых демо-заказов; истёкшие резервы отменяют открытый заказ.
- `src/lib/db/supabase-store.ts` — заказ после отмены реактивируется только через RPC
  с повторной проверкой остатка.
- `tests/demo-store.test.ts` — 4 новых теста: журнал/резерв/история/платёж, токен,
  реактивация, истечение резерва.
- `scripts/smoke-test.mjs` — читает `.data/demo-db.json` из `DEMO_DATA_DIR`.

### Проверки

| Проверка | Результат |
|---|---|
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 38/38 (7 файлов) |
| `next build` | ✅ успешно, 50 страниц |
| `smoke-test.mjs` (изолированный `DEMO_DATA_DIR`) | ✅ 29/29 |
| `chat-smoke.mjs` | ✅ 26/26 |

Примеры реально проверенного поведения: повторный `idempotency_key` не меняет остаток;
отмена возвращает ровно одну единицу и пишет событие в историю; реактивация при нулевом остатке
даёт `INSUFFICIENT_STOCK`; после истечения TTL заказ переходит в `cancelled` с отметкой
`reservation_expired`; страница `/ru/order/track?token=...` показывает тот же заказ,
а неверный токен — пустое состояние без утечки данных.

Браузерная проверка новых экранов выполнена позже на том же production-сервере
(демо-данные в отдельном `DEMO_DATA_DIR`):

| Проверка | Результат |
|---|---|
| `/ru/order/track?token=…` | показывает реальный заказ `CL-000001`, состав, итог и историю «Новый» с датой; по неверному токену — «Заказ по этому токену не найден», без утечки данных |
| `/admin/inventory` | реальные SKU, остатки, кнопки корректировки, заголовок о журнале изменений |
| `/admin/orders/<order id>` | карточка заказа: состав, SKU, клиент, оплата, история статусов, резервы SKU, Telegram-статус и повторная отправка |
| `/admin/settings` | честная надпись, что онлайн-оплата подключается отдельно; включена только «По подтверждению менеджера» |

Size finder на странице товара в этом запуске остался скрытым: в изолированных
смок-данных `size_guide_enabled = false`. После включения настройки через админку
значение сохранилось в файле данных, но production Full Route Cache продолжал
отдавать ранее сгенерированную страницу до перезапуска/пересборки. Повторная
проверка предупреждения «Недостаточно данных» запланирована после финальной
сборки.

Ошибки, найденные и исправленные в ходе этапа: типизация `measurementId` в демо-хранилище,
server-action form wrappers на странице остатков, несовместимость `reactivate_order` с
первым проходом триггера, missing `is_supabase_configured` banner state. Онлайн-платежи по-прежнему отключены: neither Click nor Payme credentials/merchant documentation
were provided, so no payment confirmation is simulated.

## 11. Этап 3 — панель продавца (24 ноября 2026)

- `src/lib/admin/role-matrix.ts`, `src/lib/admin/permissions.ts`, `src/lib/admin/navigation.ts`,
  `src/components/admin/admin-nav.tsx` — единая клиентобезопасная матрица прав, landing по роли,
  у продавца в меню только «Панель продавца» и «Чаты».
- `src/app/(admin)/admin/seller/page.tsx`, `src/lib/admin/seller-dashboard.ts` — реальные диалоги,
  назначения, `sellerUnread`, статусы, max `lastMessageAt` и последние сообщения; пустые состояния с нулями.
- `src/app/(admin)/admin/page.tsx`, `src/lib/admin/actions.ts`, `src/app/(admin)/admin/login/page.tsx` —
  `/admin` с метриками недоступен продавцу, вход уводит на страницу по роли.
- `src/app/api/admin/chats/route.ts`, `src/components/chat/admin-chats-view.tsx` — сводка считается из
  всех реальных тредов и обновляется вместе со списком после SSE.
- `src/app/(admin)/admin/looks/page.tsx` — минимальная защищённая страница вместо 404 по ссылке меню.
- `tests/seller-dashboard.test.ts` — права, landing/навигация, выборка продавца и сводка (6 тестов).

### Проверки

| Проверка | Результат |
|---|---|
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 44/44 (8 файлов) |
| `next build` | ✅ успешно, 50 страниц |
| `smoke-test.mjs` (изолированный `DEMO_DATA_DIR`) | ✅ 32/32 (добавлены гейт `/admin/seller`, реальная панель и `/admin/looks`) |
| `chat-smoke.mjs` | ✅ 26/26 |

Браузерная проверка новых экранов (Edge, демо-сервер, авторизованная админ-сессия):

| Проверка | Результат |
|---|---|
| `/admin/seller` | заголовок «Панель продавца», 1 назначенный диалог, 0 ожидающих, 0 непрочитанных, сводка «Всего диалогов: 1», последняя активность из реального тредов; слов «онлайн/в сети» нет |
| `/admin/chats` | сводка Derived из всех реальных тредов: всего 1, ожидают 1, с ответственным 1, последняя активность совпадает с панелью продавца |
| `/admin/looks` | страница открывается (вместо 404), показывает честное «Образов пока нет» |
| Ширина 990 px | `scrollWidth = clientWidth`, переполнения нет; консоль — 0 ошибок |

Продавец перенаправляется с `/admin` на `/admin/seller`; при входе landing считается по роли. В демо-режиме роль — `owner`, поэтому ограничения продавца проверены юнит-тестами матрицы, а не живым аккаунтом `seller`.

## 12. Этап 4 — избранное, недавно просмотренное и «Complete the look» (25 ноября 2026)

### Изменённые файлы

- Новые: `src/lib/customer/{token,session,server,types}.ts` — подписанный HMAC-ключ,
  httpOnly-cookie `clothes_customer_key`, серверные проверки и DTO; `src/app/api/customer/{lists,favorites,recent}/route.ts` —
  реальные серверные API; `src/components/customer/customer-lists-context.tsx` — SSR-безопасное
  хранилище с пустым начальным состоянием и загрузкой после mount.
- Новые: `src/lib/looks/recommend.ts`, `src/components/products/complete-look.tsx`,
  `src/components/products/product-view-tracker.tsx`, `src/components/admin/looks-manager.tsx`.
- Изменены: `src/components/layout/header.tsx`, `src/components/products/product-card.tsx`,
  `src/app/(storefront)/[locale]/layout.tsx`, `src/app/(storefront)/[locale]/product/[slug]/page.tsx`,
  `src/app/(admin)/admin/looks/page.tsx`, оба словаря RU/UZ, `tests/demo-store.test.ts`;
  добавлены `tests/customer-token.test.ts` и `tests/complete-look.test.ts`.
- `src/lib/db/demo-store.ts` — исправлена актуальная ошибка этапа 4: Next.js загружает модуль
  отдельно для страниц, route handlers и server actions, из-за чего созданный образ попадал
  в файл, но не отображался в списке. Добавлен контроль штампа файла и атомарная замена
  `demo-db.json`; регресс покрыт новым тестом.

### Проверки

| Проверка | Результат |
|---|---|
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 53/53 (10 файлов) |
| `next build` | ✅ успешно, 50 страниц, новые `/api/customer/*` присутствуют в route table |
| `smoke-test.mjs` (изолированный `DEMO_DATA_DIR`) | ✅ 32/32 |
| `chat-smoke.mjs` | ✅ 26/26 |

### Браузерная проверка (демо-сервер, production-сборка)

| Проверка | Результат |
|---|---|
| `Set-Cookie` `/api/customer/lists` | `clothes_customer_key=…; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`; `document.cookie` пуст — ключ недоступен JS |
| Избранное | клик по сердечку → `aria-pressed=true`, API возвращает реальный `silk-slip-dress`; после hard reload состояние сохраняется; удаление из ящика убирает товар из API |
| Недавно просмотренное | открытие страницы товара добавляет только этот товар; каталог не пишет историю; ящик шапки показывает раздел «Вы недавно смотрели», «Очистить историю» очищает API-список |
| Size finder | после включения настройки и пересборки блок «Подобрать размер» виден; без Measurements честно показывает «Недостаточно данных…» |
| `/admin/looks` | создан реальный активный образ из 3 активных товаров и появился в списке; после подтверждения удаления список снова показывает «Образов пока нет» |
| Витрина образа | на товаре из образа показан «ОБРАЗ СТИЛИСТА» → «QA образ» с реальными товарами; общий автоматический блок уступает ручному |
| «Добавить образ в корзину» | добавлены 3 реальных варианта, badge корзины стал `3`, кнопка показала «Добавлено в корзину» |
| Консоль | 0 ошибок во всех проверенных сценариях |

Тестовый образ удалён после проверки: в демо-данных снова `outfits: []`, `outfitItems: []`.

### Найденные ошибки и исправления

- После создания образа server action писала данные в файл, а страница админки продолжала
  показывать устаревший список из-за отдельного in-memory кэша модуля. Исправлено проверкой
  `mtimeMs`/`size` и атомарной перезаписью файла; добавлен юнит-тест.
- Начальная версия теста алгоритма ожидала неверный порядок ценовых кандидатов; исправлено
  ожидание (105 000 сум ближе к 100 000, чем к 95 000), сам алгоритм не менялся.

### Внешние настройки

- `SESSION_SECRET` в production (тот же секрет теперь защищает и customer-key).
- Supabase + применённая `0003_upgrade.sql` (таблицы избранного/истории/образов уже описаны).
- Реальные образы и размерные сетки в админке; без них подборка/подбор размера честно пустые.
- Click/Payme остаются отключёнными: документация и merchant credentials не предоставлены.

## 13. Этап 5 — безопасность и fail-closed платежи (25 ноября 2026)

### Изменённые файлы

- Новые: `src/lib/payments/registry.ts`, `src/lib/order/access.ts`,
  `src/app/api/order/track-access/route.ts`, `src/components/order/order-access.tsx`,
  `tests/payment-methods.test.ts`, `tests/order-access.test.ts`.
- Изменены: `src/lib/payments/index.ts`, `src/lib/admin/actions.ts`,
  `src/app/api/checkout/route.ts`, `src/app/(storefront)/[locale]/order/track/page.tsx`,
  `src/app/(storefront)/[locale]/order/success/page.tsx`, оба словаря RU/UZ,
  `next.config.ts`, `scripts/smoke-test.mjs`, `README.md`.
- Аудит этапа 5 выполнялся только для чтения: отдельные файлы аудита не создавались.

### Как работает доступ к заказу

- `POST /api/order/track-access` проверяет `Origin`, лимит запросов по IP и формат токена,
  затем ищет реальный заказ и выдаёт `clothes_order_access` (httpOnly, SameSite=Lax,
  Secure в production, 30 минут).
- Legacy `/ru/order/track?token=...` перенаправляется на GET того же route handler,
  который меняет токен на cookie **до рендера страницы** и возвращает 303 на чистый адрес.
  Поэтому секрет не попадает в Server Component, HTML, RSC-скрипты, историю браузера
  или клиентский JS.
- Ручная форма и кнопка на странице подтверждения используют тот же POST-обмен;
  неверный токен не создаёт cookie и показывает локализованную ошибку.
- Заголовки: глобальные `nosniff`, `DENY`, `strict-origin-when-cross-origin`,
  `Permissions-Policy`, CSP; для `/:locale/order/*` и `/api/order/*` — `no-store` и `no-referrer`.

### Проверки

| Проверка | Результат |
|---|---|
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 57/57 (12 файлов) |
| `next build` | ✅ успешно, 50 страниц, `/api/order/track-access` в route table |
| `smoke-test.mjs` (изолированный `DEMO_DATA_DIR`) | ✅ 41/41 |
| `chat-smoke.mjs` | ✅ 26/26 |

### Браузерная проверка (production-сборка)

| Проверка | Результат |
|---|---|
| Переход по legacy `?token=` | итоговый URL `/ru/order/track`, `location.search` без токена |
| Токен в DOM | `tokenInHtml=false`, `tokenInScripts=false`, `document.cookie` пуст |
| Данные заказа | отображаются реальный номер, состав, сумма и история статусов |
| Консоль | 0 ошибок |
| Переполнение | `scrollWidth = clientWidth` при ширине окна 902 px |

### Найденные ошибки и исправления

- Первоначальная версия обменивала legacy-токен в клиентском компоненте и очищала URL
  через `router.replace`. Браузерная проверка показала, что токен остаётся в сериализованных
  RSC-данных страницы. Исправлено переносом обмена в GET route handler до рендера; добавлен
  smoke-тест «legacy ?token link redirects cleanly without serializing the token».
- Первый параллельный запуск Vitest дал один timeout хука копирования демо-данных из-за
  конкуренции с `next lint` и `next build`; повторный последовательный запуск — 57/57.
  Код теста и хранилища не менялись.

### Внешние настройки

- `SESSION_SECRET` и HTTPS в production — для безопасных cookie.
- `NEXT_PUBLIC_SITE_URL` — корректный `Origin` и абсолютные URL в перенаправлениях.
- При нескольких инстансах — общий rate-limit store вместо in-memory.
- Click/Payme: официальная документация, merchant credentials и протестированные callback-ы;
  до этого в реестре только `on_confirmation`, фиктивной оплаты нет.

## 14. Этап 6 — надёжность, i18n и доступность (25 ноября 2026)

### Изменённые файлы

- Новые: `src/lib/a11y/use-focus-trap.ts`,
  `src/app/api/cron/release-expired-reservations/route.ts`, `vercel.json`,
  `tests/i18n-dictionaries.test.ts`.
- Изменены: `src/lib/db/demo-store.ts`, `src/components/products/size-finder.tsx`,
  оба словаря RU/UZ, `src/styles/globals.css`, `src/components/ui/reveal.tsx`,
  `src/components/ui/modal.tsx`, `src/components/products/product-card.tsx`,
  `src/components/chat/chat-widget.tsx`, `src/components/products/product-gallery.tsx`,
  `src/app/(storefront)/[locale]/product/[slug]/page.tsx`,
  `src/components/layout/header.tsx`, `src/components/products/catalog-view.tsx`,
  `.env.example`, `scripts/smoke-test.mjs`, `tests/demo-store.test.ts`, `README.md`.
- `package.json` не менялся: новый планировщик не добавлялся, используется платформенный cron.

### Проверки

| Проверка | Результат |
|---|---|
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 63/63 (13 файлов) |
| `next build` | ✅ успешно, 50 страниц, `/api/cron/release-expired-reservations` присутствует в route table |
| `smoke-test.mjs` (изолированный `DEMO_DATA_DIR`, `CRON_SECRET`) | ✅ 43/43 |
| `chat-smoke.mjs` | ✅ 26/26 |
| Cron без секрета / с bearer-секретом | ✅ 401 / 200 `{"ok":true,"released":N}`, `Cache-Control: no-store` |
| Ширина 320 px (headless Chromium, CDP `Emulation.setDeviceMetricsOverride`) | ✅ `scrollWidth = clientWidth = 320` на `/ru`, `/ru/catalog`, `/ru/women`, карточке товара, `/ru/cart`, `/ru/checkout`, `/ru/order/track`, `/admin/login` |
| `prefers-reduced-motion: reduce` | ✅ Computed `transition-delay`/`animation-delay` = `0s` даже для элементов с inline-задержкой; `Reveal` сразу видим |
| Фокус в dialog | ✅ фокус внутри окна, Tab/Shift+Tab не выходят наружу, Escape закрывает и возвращает фокус на кнопку-источник (проверено реальным кликом), `body.overflow` восстанавливается |
| Локализация dialog | ✅ RU «Закрыть», UZ «Yopish»; lightbox и стрелки галереи тоже локализованы |
| Заголовки размерной сетки UZ | ✅ `Oʻlcham / Koʻkrak aylanasi / Bel aylanasi / Son aylanasi / Boʻy`, без `, sm`; в полях ввода единицы измерения остаются намеренно |

### Браузерная проверка (production-сборка, изолированные демо-данные)

| Проверка | Результат |
|---|---|
| RU quick view | открывается, фокус на кнопке закрытия, label «Закрыть», Tab/Shift+Tab удерживаются внутри, Escape возвращает фокус на «Быстрый просмотр: …», 0 ошибок консоли |
| UZ quick view | label кнопки закрытия «Yopish», фокус внутри dialog, 0 ошибок консоли |
| Size finder UZ | после добавления реальной размерной сетки заголовки таблицы не содержат единиц; предупреждение «Maʼlumot yetarli emas» появляется только когда измерений нет |
| 320 px | после исправления панели фильтров горизонтальное переполнение отсутствует; таблица размеров прокручивается внутри собственного `overflow-x-auto` и не расширяет страницу |

### Найденные ошибки и исправления

- На ширине 320 px панель фильтров каталога имела `-mx-5` при padding контейнера `px-4`,
  из-за чего `documentElement.scrollWidth` был 324 при `clientWidth` 320. Заменено на
  `-mx-4 px-4 sm:-mx-8 sm:px-8 lg:-mx-12 lg:px-12`; повторная проверка на 8 страницах — без переполнения.
- Демо-реализация освобождения резервов возвращала остаток даже для уже отгруженных/отменённых
  заказов и разрешала перевод статуса после истечения TTL. Приведена к семантике SQL RPC:
  отгруженные заказы сохраняют списание, открытые отменяются с записью `reservation_expired`,
  неактивные резервы не удваивают возврат.
- В UZ заголовки таблицы размеров пытались вырезать русский суффикс `", см"`, поэтому `", sm"` оставался.
  Добавлены отдельные ключи без единиц, тест симметрии RU/UZ защищает ключи и плейсхолдеры.
- Модальные окна, lightbox, поиск, избранное, мобильное меню и фильтры не удерживали фокус
  и использовали жёстко заданные английские/русские подписи. Добавлен общий `useFocusTrap`
  и локализованные `aria-label`.
- Глобальный `prefers-reduced-motion` обнулял длительность, но не inline-задержки анимаций;
  добавлены сбросы `animation-delay`/`transition-delay` и немедленный показ `Reveal`.
- В ходе QA выяснилось, что размерная сетка фильтруется по `product_id` **и** `category_id`,
  а тестовая запись была только с `product_id`; это было ошибкой подготовленных демо-данных QA,
  не кода. Запись исправлена, заголовки проверены в серверном HTML и браузере.

### Внешние настройки

- `CRON_SECRET` в Vercel/окружении и включённый `vercel.json` cron. Базовое расписание Hobby —
  раз в сутки; для TTL 30 минут нужен более частый план или внешний планировщик, иначе возврат
  остатка может занять до 24 часов. Ручная кнопка в `/admin/inventory` остаётся резервным вариантом.
- Применённая Supabase-миграция `0003_upgrade.sql`: RPC `release_expired_reservations` доступен
  только `service_role`; HTTP cron использует server-side service key и не открывает RPC наружу.
- При нескольких инстансах — общий rate-limit store; текущий in-memory лимитер защищает только один процесс.
- Supabase/реальные товары, размерные сетки, образы и продавцы по-прежнему не подключены;
  все проверки этапа 6 выполнялись на явно помеченном демо-наборе в отдельном `DEMO_DATA_DIR`.
- Click/Payme остаются незарегистрированными заглушками: без официальной документации,
  merchant credentials и протестированных callback-ов фиктивной оплаты нет.

## 15. Этап 7 — финальный QA и готовность к деплою (25 ноября 2026)

### Изменённые файлы

- `src/lib/chat/otp.ts` — демо-код OTP в production возвращается только при изолированном
  `DEMO_DATA_DIR`; публичная production-сборка без Supabase/вебхука fail-closed.
- `next.config.ts` — добавлен `Strict-Transport-Security`.
- `.env.example` — задокументирован тестовый `DEMO_DATA_DIR`, уточнено поведение OTP.
- Новый `tests/otp-delivery.test.ts` — 3 регрессионных теста гейта OTP.
- `README.md`, `TEST_REPORT.md` — финальные числа, чеклист деплоя, известные ограничения.

### Проверки

| Проверка | Результат |
|---|---|
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 66/66 (14 файлов) |
| `next build` | ✅ успешно, 50 страниц |
| `smoke-test.mjs` (изолированный `DEMO_DATA_DIR`, `CRON_SECRET`) | ✅ 43/43 |
| `chat-smoke.mjs` (изолированный `DEMO_DATA_DIR`) | ✅ 26/26 |
| `Strict-Transport-Security` в ответе | ✅ `max-age=31536000; includeSubDomains; preload` |
| Гейт OTP | ✅ unit-тесты: production без изоляции → `otp_delivery_not_configured`; local/QA → демонстрационный код |
| Переменные окружения | ✅ все используемые `process.env.*` либо описаны в `.env.example`, либо системные (`NODE_ENV`); Click/Payme placeholders остаются неиспользуемыми заглушками |
| Резервная копия | ✅ `clothes-backup-20261124-221857.zip`, 6 220 003 байт, создана до работ |
| `.data` проекта | ✅ не изменялась финальными QA (использовался отдельный `DEMO_DATA_DIR`) |

### Готовность к деплою

- **Supabase — жёсткое prerequisite.** Порядок миграций: `0001_init.sql` → `0002_chat.sql` →
  `0003_upgrade.sql`; `0003` добавляет constraint без предварительного `DROP`, поэтому применяется один раз.
  Затем нужны записи `admin_roles` и `chat_operators` с реальными UUID.
- **OTP.** В Supabase-режиме нужен `CHAT_OTP_WEBHOOK_URL` (и `CHAT_OTP_WEBHOOK_TOKEN`, если
  шлюз авторизуется bearer-токеном). Без него восстановление переписки честно отключено.
  В публичном демо-режиме код больше не показывается.
- **Cron.** `CRON_SECRET` отсутствует в локальном `.env.local`, поэтому без настройки endpoint
  fail-closed. На Hobby cron запускается раз в сутки — для короткого TTL нужен Pro/внешний планировщик.
- **Масштаб.** Rate limiter in-memory; при нескольких инстансах нужен общий store.
- **Git/Vercel.** Рабочая папка не является git-репозиторием; перед импортом в Vercel нужно
  создать репозиторий и запушить код. `.gitignore` уже исключает `.env*`, `.data`, `.next`, `node_modules`.
- **Платежи.** Click/Payme не зарегистрированы, provider-заглушки бросают ошибки, callback-роутов
  нет; в реестре только `on_confirmation`. Единственный рабочий сценарий — ручное подтверждение продавцом.
- **Контент.** Реальные фото/товары/остатки/размерные сетки/образы не предоставлялись; витрина
  явно помечена демо. Генерация новых изображений не выполнялась, используются только локальные ассеты.
- **Согласованность чисел.** Числа в разделах 7–14 — исторические на момент соответствующих этапов;
  финальные значения — 66/66 тестов, 50 страниц, 43/43 и 26/26 смоуков (этот раздел).

### Найденные ошибки и исправления

- Аудит нашёл расхождение между комментарием «код никогда не в production» и реальным поведением:
  при production-сборке без Supabase демо-код OTP всё ещё возвращался в UI. Добавлен гейт на
  `NODE_ENV` + `DEMO_DATA_DIR` и покрыт тестами.
- Не хватало app-level HSTS; заголовок добавлен и проверен на запущенном сервере.
- `.env.example` не описывал `DEMO_DATA_DIR`; переменная добавлена с предупреждением, что это не публичная настройка.
- Чеклист деплоя не упоминал `CHAT_OTP_WEBHOOK_TOKEN` и отсутствующий git-репозиторий; добавлено.

### Внешние настройки

- Supabase URL/anon/service key, применённые миграции, реальные `admin_roles` и `chat_operators`.
- `SESSION_SECRET`, `CHAT_OTP_SECRET` (опционально), `CHAT_OTP_WEBHOOK_URL`/`TOKEN`, `CRON_SECRET`,
  `NEXT_PUBLIC_SITE_URL`, HTTPS/HSTS на уровне платформы.
- Общий rate-limit store, платный/внешний cron для TTL 30 минут.
- Click/Payme: официальная документация, merchant credentials и протестированные callback-ы;
  до этого включение провайдеров отклоняется и настройками, и checkout.

## 16. Подготовка к загрузке на Vercel (25 ноября 2026)

### Изменённые файлы

- Новые: `.vercelignore`, `scripts/vercel-check.mjs`.
- `vercel.json` — добавлены `$schema`, `framework: nextjs`, `installCommand: npm ci`,
  `buildCommand: npm run build`; cron сохранён.
- `package.json` — добавлены `engines.node >= 20` и `npm run vercel:check`.
- `src/app/sitemap.ts` — недоступная БД больше не ломает сборку: остаются статические URL.
- `src/app/api/cron/release-expired-reservations/route.ts`,
  `src/app/api/chat/otp/request/route.ts` — явный `runtime = "nodejs"` для Vercel.
- `README.md` — раздел «Деплой на Vercel» с порядком импорта, переменными и миграциями.

### Проверки

| Проверка | Результат |
|---|---|
| `npm run vercel:check` без боевых переменных | ✅ корректно сообщает о 4 недостающих и завершается кодом 1 |
| `npm run vercel:check` с тестовыми значениями | ✅ код 0; значения переменных не печатаются |
| `.vercelignore` | ✅ исключает `.env.local`, `.data`, `.next`, `node_modules`, логи, бэкап и скриншоты |
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 66/66 (14 файлов) |
| `next build` | ✅ успешно; cron-роут присутствует в route table |
| `smoke-test.mjs` (изолированный `DEMO_DATA_DIR`) | ✅ 43/43 |
| `chat-smoke.mjs` | ✅ 26/26 |

### Внешние настройки

- Git-репозиторий ещё не создан, `git.exe` не найден в `PATH`; без этого импорт в Vercel невозможен.
- В Vercel нужны боевые значения `NEXT_PUBLIC_SITE_URL`, Supabase URL/anon/service,
  `SESSION_SECRET`, `CRON_SECRET`, OTP-вебхук; `.env.local` в деплой не попадает.
- Supabase-миграции и реальные роли/товары должны быть готовы до первого успешного production-сбора.
- Click/Payme остаются выключенными; публичный демо-режим не является боевым деплоем.

## 17. Исправление периодического `Application error` на Vercel (25 ноября 2026)

### Причина

Публичные проверки показали, что страницы отвечают `200`, но
`/api/customer/lists`, `/api/customer/recent` и `/api/customer/favorites`
стабильно возвращали пустой `500`. В деплое отсутствует `SESSION_SECRET`;
`getSessionSecret()` в production бросает исключение, а `customerIdentity()`
не перехватывал его. Клиентский `CustomerListsProvider` получал не JSON, что и
проявлялось как периодический `Application error: a server-side exception has occurred`.

Вторая потенциальная причина — демо-репозиторий писал в `.data` рабочей папки,
тогда как файловая система Vercel доступна только для чтения (кроме `/tmp`).

### Изменённые файлы

- `src/lib/customer/server.ts` — `customerIdentity()` возвращает дискриминированный
  результат и управляемый `503 {"error":"session_unavailable"}` без исключения.
- `src/app/api/customer/{lists,favorites,recent}/route.ts` — проверка `identity.ok`.
- `src/app/api/chat/threads/route.ts`, `src/app/api/chat/otp/{request,verify}/route.ts` —
  те же ошибки больше не вызывают unhandled exception.
- `src/lib/db/demo-store.ts`, `src/lib/chat/demo-chat-store.ts` — на Vercel данные
  пишутся в `/tmp`; при неудачной записи хранилище остаётся в памяти.
- Новый `tests/customer-identity.test.ts` — регрессия для отсутствующего/валидного секрета.
- `README.md` — объяснение причины и действие для владельца деплоя.

### Проверки

| Проверка | Результат |
|---|---|
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 68/68 (15 файлов) |
| `next build` | ✅ успешно |
| Локальный production-сервер с коротким `SESSION_SECRET` | ✅ `/api/customer/*` → `503 {"error":"session_unavailable"}`, главная → `200` |
| Чат с коротким `SESSION_SECRET` | ✅ `/api/chat/threads` и `/api/chat/otp/request` → `503`, не пустой `500` |
| `smoke-test.mjs` с валидным секретом | ✅ 43/43 |
| `chat-smoke.mjs` | ✅ 26/26 |

### Внешние настройки

- **Обязательно** задать `SESSION_SECRET` (≥16 символов) в Vercel и сделать redeploy.
  Без него избранное, недавние просмотры и чат будут честно отвечать `503`.
- Для реального деплоя подключить Supabase; демонстрационный режим хранит данные
  в `/tmp` отдельной инстанции и не является постоянным хранилищем.

## 18. Проверка после установки `SESSION_SECRET` (25 ноября 2026)

### Результаты по запрошенным функциям (production, до исправления списков)

| Функция | Результат |
|---|---|
| Избранное: добавление/удаление, `GET /api/customer/lists` | ✅ `200`, данные возвращаются |
| История просмотров: событие с карточки товара, очистка | ✅ `200`, данные возвращаются |
| Анонимный customer-cookie `clothes_customer_key` | ✅ `httpOnly`, `secure`, `SameSite=Lax`, 365 дней, не ротируется |
| Чат покупателя: создание треда, сообщение, чтение | ✅ `200`, cookie `clothes_chat_session` с теми же атрибутами |
| Ошибки `500`/`503` на страницах и customer/chat API | ✅ не обнаружены |
| OTP-восстановление в публичном демо | ⚠️ `502 otp_delivery_not_configured` — ожидаемое fail-closed поведение без вебхука |
| Чат продавца без админ-сессии | ✅ `401`, утечек нет |

### Найденная проблема сохранения

При повторных перезагрузках в браузере избранное и история чата иногда исчезали,
хотя API отвечали `200`. Причина: демо-репозиторий хранит данные в `/tmp` каждой
serverless-инстанции Vercel; разные запросы попадают в разные инстанции с разным
`/tmp`. Это не было вызвано отсутствием `SESSION_SECRET`.

### Исправление

- Добавлен `src/lib/customer/demo-lists.ts`: в демо-режиме избранное и недавние
  просмотры хранятся в подписанном HMAC httpOnly-cookie `clothes_demo_lists`
  (только ID товаров). Названия, фото и цены всегда резолвятся через каталог сервера.
- В режиме Supabase поведение не изменилось: источник данных — база.
- Best-effort запись в файловый репозиторий сохранена для совместимости; cookie
  является авторитетным источником в демо-режиме.
- Добавлен `tests/demo-lists.test.ts` (подпись, tampering, лимиты, атрибуты cookie).

### Проверки после исправления

| Проверка | Результат |
|---|---|
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 72/72 (16 файлов) |
| `next build` | ✅ успешно, 0 предупреждений Next.js |
| `smoke-test.mjs` | ✅ 43/43 |
| `chat-smoke.mjs` | ✅ 26/26 |
| Локальный сквозной тест чата покупатель↔продавец | ✅ 9/9 (создание, ответ, статус, чтение, получение ответа клиентом) |

### Предупреждения Build Logs

Локальная сборка Next.js не воспроизводит предупреждений сборки. `npm install` на локальном
Node 22.12 выдаёт один блок `EBADENGINE` (4 строки) для транзитивного dev-пакета
`eslint-visitor-keys@5.0.1`, которому нужен Node `^20.19 || ^22.13 || >=24`. На Vercel
следует использовать Node 22.x не ниже 22.13; тогда этот блок исчезает. Также `npm audit`
показывает 3 advisory (`next`, `postcss`, `zod`), исправление которых требует мажорных
апгрейдов; они сознательно не применены в этом изменении, чтобы не сломать рабочий дизайн
и функциональность. Точные строки из Vercel Build Logs нужны, если предупреждения не совпадают
с блоком `EBADENGINE`.

### Проверка на production после деплоя `f30afb6`

| Проверка | Результат |
|---|---|
| API-прогон на `clothes-store-eight.vercel.app` | ✅ 29/29 |
| Customer-cookie + новый подписанный `clothes_demo_lists` | ✅ `httpOnly`, `secure`, `SameSite=Lax` |
| Избранное в браузере после 8 перезагрузок с `ignoreCache` | ✅ сохранялось во всех 8 загрузках |
| История просмотров после 5 перезагрузок карточки товара | ✅ сохранялась во всех 5 загрузках |
| Страницы `/ru`, `/ru/catalog`, карточка товара, `/uz/catalog`, `/admin/login` | ✅ `200` |
| Консоль браузера / сетевые ответы `>=500` | ✅ ошибок нет |

### Ограничение, которое требует Supabase

Демо-чат на Vercel использует `/tmp` отдельной инстанции, поэтому история переписки
покупателя и продавца может расходиться между инстансами. После деплоя это подтверждено
в браузере: cookie чата остаётся валидной, но из 6 перезагрузок сообщение было видно
только на одной. Для стабильной работы чата, OTP и продавца необходимо подключить
Supabase и выполнить миграции. Это не регрессия последнего изменения и не обходится
подменой ответов или выдуманными данными.

## 19. Подготовка к реальному Supabase-деплою (25 ноября 2026)

### Аудит миграций и RLS

- Прочитаны `0001_init.sql`, `0002_chat.sql`, `0003_upgrade.sql`, `seed.sql`.
- Создаётся 25 таблиц `public`: 8 + 5 + 12. `public.users` нет; сотрудники живут
  в `auth.users` и ссылках из `admin_roles`, `chat_operators`, `staff_profiles`.
- Это обычные SQL-скрипты для SQL Editor, не CLI-миграции с историей. `0001_init.sql`
  **не идемпотентен**; `0002` и `0003` в основном идемпотентны.
- RLS включён на всех 25 таблицах. Публично читаются активные категории, товары,
  изображения, варианты, размерные сетки, образы и настройки. Заказы публично
  не читаются. Чаты доступны только через серверные сервисные ключи.
- `place_order(jsonb)` — единственный публичный путь создания заказа; сервис-роль
  используется для привилегированных операций после серверной проверки роли.
- `chat_consume_otp`, `cancel_order`, `reactivate_order`, `adjust_inventory`,
  `release_expired_reservations` имеют `revoke ... from public, anon, authenticated`
  и `grant ... to service_role`.
- Важно: SQL `is_admin()` означает «есть любая строка в `admin_roles`», а не только
  `owner`. Разделение ролей `owner`/`manager`/`seller` реально обеспечивается
  серверными проверками `assertPermission`, а не RLS.
- `favorites_self_all` / `recent_self_all` не совпадают с реальным `customer_key`
  (он SHA-256 подписанной cookie), но списки пишутся сервис-ролью, поэтому
  рабочий путь не зависит от этих политик.
- `orders` нельзя удалить даже сервис-ролью: тригер `orders_prevent_delete`
  выбрасывает `ORDER_DELETE_FORBIDDEN`. Отмена — через `cancel_order`.
- Живой Supabase-проект отсутствует, поэтому миграции на живой базе ещё не применялись
  и не могут считаться проверенными.

### Аудит env и интеграции

- Мастер-переключатель — три переменные: `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. При отсутствии любой
  из них приложение переходит в демо-режим.
- Установленный `@supabase/supabase-js` 2.119.2 поддерживает новые ключи
  `sb_publishable_...` и `sb_secret_...`. Publishable key корректно вставляется
  в переменную с именем `...ANON_KEY`; secret key — только в серверную переменную.
- Обязательные для Vercel: три Supabase-переменные, `NEXT_PUBLIC_SITE_URL`,
  `SESSION_SECRET`, `CRON_SECRET`.
- Дополнительные: `CHAT_OTP_WEBHOOK_URL`, `CHAT_OTP_WEBHOOK_TOKEN`,
  `CHAT_OTP_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.
- Запрещены на публичном деплое: `DEMO_DATA_DIR`, `ADMIN_DEMO_PASSWORD`,
  переменные Click/Payme.
- Supabase Auth требует подтверждённого пользователя и строки в `admin_roles`;
  для чата нужна строка в `chat_operators`.
- OTP в production без вебхука остаётся отключённым по дизайну (`502`).
- Создан пошаговый документ `SUPABASE_VERCEL_SETUP.md` с точными кнопками,
  полями, SQL-проверками и таблицей env.

### Мобильная адаптивность

- Найден реальный горизонтальный overflow на 320px: кнопка «Добавить образ в корзину»
  в `CompleteLook` была шириной 300px при доступных 278px.
- Исправление: добавлен класс `btn-wrap` (`max-w-full whitespace-normal text-center
  leading-tight`) и применён к этой кнопке. Дизайн, палитра и остальные кнопки
  не изменены.
- После исправления в браузере на 320px: `/ru/product/silk-slip-dress`,
  `/uz/product/silk-slip-dress`, `/ru/product/tailored-trouser-suit`, `/ru/catalog`
  имеют `scrollWidth == clientWidth == 310` и 0 выходящих за экран элементов.
  Ранее проверенные `/ru`, `/ru/cart`, `/ru/checkout`, `/ru/account`, `/uz`,
  `/admin/login` также остаются без overflow.
- Автоматического responsive-теста в `npm test` нет; проверка выполнена в браузере.

### `npm audit`

- `npm audit --omit=dev`: 3 узла — `next` (moderate, через вложенный `postcss`),
  вложенный `postcss` (1 moderate + 2 high advisory), `zod` (high).
- `postcss` входит в Next 15.5.29 и используется только при сборке статического CSS;
  пользовательский CSS приложение не парсит. Прямой путь exploitation на витрине
  отсутствует.
- `zod` — только ошибки availability на очень больших массивах. В checkout/cart
  стоят лимиты `.max()`, но `/api/cart/validate` не имеет rate limiter.
- Полное исправление требует мажорных апгрейдов (`next@16.4.6`, `zod@4.6.7`),
  поэтому в этой фазе сознательно не применялось. Безопасный отдельный шаг —
  пробросить `postcss@8.5.33` через `overrides` и прогнать весь QA.
- Dev-only advisory (`vitest`, `vite`, `esbuild`, `tinypool`) в production-бандл
  не попадают.

### Проверки после исправления 320px

| Проверка | Результат |
|---|---|
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений (есть только deprecation `next lint`) |
| `vitest run` | ✅ 72/72 (16 файлов) |
| `next build` | ✅ успешно, 49 сгенерированных страниц |
| `smoke-test.mjs` с общим `DEMO_DATA_DIR` | ✅ 42 passed, 0 failed, 1 skip (cron без secret) |
| `chat-smoke.mjs` | ✅ 26/26 |
| Браузерная проверка 320px после фикса | ✅ 0 overflow на ключевых страницах |

Повторный запуск smoke подряд уперся в существующий rate limiter checkout
(10 запросов/10 минут с IP): два чека получили `429`. Это ограничение тестового
окружения, а не регрессия; первый прогон с тем же кодом прошёл без ошибок.

## 20. Исправление сохранения товара с несколькими вариантами (26 ноября 2026)

### Точная причина

В production-админке `/admin/products/new` пользователь добавил размеры S, M, L
как отдельные строки с одним цветом `#D5C2A3` и оставил поле SKU пустым —
интерфейс явно предлагает «авто» и подсказывает, что пустой SKU сгенерируется
сервером. Клиентская проверка это допускала, но серверная Zod-схема требовала
`sku: z.string().trim().min(1).max(60)`. Поэтому `saveProductAction` возвращал
«Проверьте варианты (размер / цвет / артикул)» **до** вызова генератора SKU.
Никакой запроса в Supabase при этом не отправлялось.

Дополнительно были найдены две скрытые ошибки самого генератора:

- SKU строился только из `name_ru`, размера и первых трёх символов HEX. Два
  товара с одинаковым названием получали бы одинаковый SKU, а `product_variants.sku`
  в Supabase уникален глобально.
- Сгенерированный SKU не проверялся на длину и мог конфликтовать с ручным SKU
  другого товара.

### Что исправлено

- `sku` в серверной схеме теперь `z.string().trim().max(60).default("")`: пустое
  значение разрешено только как команда «сгенерировать», максимальная длина
  и все остальные проверки сохранены.
- Новый модуль `src/lib/admin/product-variants.ts` генерирует читаемый SKU,
  включающий реальный slug товара, размер, **полный HEX** и короткий id товара,
  ограничивает длину 60 символами и добавляет суффикс при коллизии.
- Ручные SKU не перезаписываются. Дубль ручного SKU внутри формы или SKU,
  уже занятый другим товаром, отклоняется до записи в базу.
- `assertPermission("products")` не изменён; права, RLS и структура таблиц
  `product_variants` не ослаблены. Данные из базы не удалялись.

### Проверки

| Проверка | Результат |
|---|---|
| генерация SKU для S / M / L одного цвета | ✅ 3 разных SKU, длина ≤ 60 |
| автоматический SKU при занятом таком же SKU другим товаром | ✅ добавлен суффикс, уникальность сохранена |
| ручные SKU `MANUAL-S` / `MANUAL-M` | ✅ переданы без изменений |
| дубль ручного SKU в форме | ✅ отклонён до `replaceVariants` |
| ручной SKU, занятый другим товаром | ✅ отклонён до `replaceVariants` |
| некорректный HEX / SKU длиннее 60 | ✅ по-прежнему «Проверьте варианты…» |
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 82/82 (18 файлов; +10 новых тестов) |
| `next build` | ✅ успешно, 49 страниц |

Дизайн админки и витрины, палитра и рабочие функции магазина не изменены.
Для проверки на production после деплоя достаточно открыть уже созданный товар
или создать новый с S/M/L и пустыми SKU: форма должна сохраниться без ошибки.

## 21. Исправление нестабильности чатов `/admin/chats` (26 ноября 2026)

### Точная причина

Нестабильность была клиентской, серверные данные при этом не терялись:

- каждый SSE-тик вызывал `loadConversation`, который ставил `loadingChat = true`
  и заменял весь список сообщений спиннером — отсюда «исчезновение», мерцание
  и задержка;
- `EventSource` пересоздавался при смене фильтров, а Realtime-событие и
  страховочный polling могли прийти одновременно и запустить несколько
  загрузок подряд;
- фоновое обновление переписки делало `setThreads(prev => mergeThreads(prev, [body.thread]))`,
  то есть заменяло **весь список диалогов** одним диалогом. E2E подтвердил:
  после сообщения второго покупателя в списке оставался только он;
- сервер создавал отдельный service-role Realtime-клиент на каждый SDK-запрос;
- при обновлении страницы и переключении диалогов не сохранялись выбранная
  переписка, набранный текст и позиция внутренней прокрутки.

### Что исправлено

- `src/lib/chat/client-sync.ts`: `mergeMessages` объединяет сообщения по id без
  дублей, `mergeThreads`/`mergeThreadPatch` точечно обновляют список, новый
  `upsertThread` добавляет/обновляет один диалог, **не удаляя остальные**, и
  игнорирует устаревший ответ по `updatedAt`.
- `src/components/chat/admin-chats-view.tsx`: один стабильный `EventSource` на
  страницу, coalescing обновлений за 120 мс, sequence guards, фоновые загрузки
  без спиннера, сохранение выбранного диалога/черновика/прокрутки в
  `sessionStorage`, фиксированная высота панели `h-[70vh]` для внутренней
  прокрутки, `upsertThread` вместо замены списка.
- `src/components/chat/chat-widget.tsx`: такие же merge/дедупликация, стабильный
  SSE и сохранение open/draft/scroll покупателя.
- `src/lib/chat/sse.ts`: переиспользование service-role Realtime-клиента,
  coalescing, страховочный polling и корректная очистка слушателей.
- `tests/chat-client-sync.test.ts`: 7 регрессионных тестов (de-dupe, stale
  thread, сохранение всех диалогов при обновлении переписки).

Права, RLS, схема Supabase, платежные заглушки, палитра и дизайн не изменены.

### Проверки

E2E выполнялся на локальном `next build` + `next start` в двух независимых
браузерных сессиях: покупатель `localhost`, продавец `/admin/chats`, второй
покупатель на отдельном origin `127.0.0.1` (изолированные cookie).
Локальный `.env.local` имеет пустые Supabase-ключи, поэтому этот прогон идёт
через file-backed demo repository; живой Supabase-чат в данном сегменте не
проверен.

| Проверка | Результат |
|---|---|
| 20 сообщений `QA-01`…`QA-20`, повторная отправка `QA-03` | ✅ 20 уникальных в API и DOM, дублей 0 |
| 6 замеров каждые 5 с | ✅ 20 уникальных, `dupes: 0`, спиннера нет |
| 10 замеров по 30 с (5 минут) с новым сообщением на 4-й минуте | ✅ 20 уникальных + новое сообщение, спиннера нет, выбранный диалог не сбрасывается |
| 3 последовательных перезагрузки админки | ✅ выбранный диалог, черновик `ФИНАЛ-CHECK`, `scrollTop = 500`, 20 сообщений и оба диалога в списке сохранены |
| черновики разных диалогов | ✅ `DRAFT-QA-X` и `DRAFT-SECOND-Y` не смешиваются при переключении |
| список диалогов после сообщения второго покупателя | ✅ оба диалога остаются, переключение работает |
| непрочитанные | ✅ счётчик 1 → 0 после прочтения открытого диалога |
| статус и ответственный | ✅ `open → pending` отображается у покупателя как «Ожидает», назначение `demo-operator` сохраняется |
| потеря сети: сервер остановлен на 12 с | ✅ сообщения, список, черновик и прокрутка остаются, спиннера нет |
| восстановление сети | ✅ новое сообщение покупателя появилось у продавца без перезагрузки, старые 20 сообщений и второй диалог сохранены |
| чужая переписка | ✅ у второго покупателя `/api/admin/chats` и `/api/admin/chats/<id>` → `401`, `/api/chat/state` возвращает только его диалог; на production без сессии все admin-chat endpoints → `401` |
| мобильная версия 320 px | ✅ витрина и открытый чат: `documentElement.scrollWidth = 310`, панель чата 296 px, горизонтального переполнения нет; у админки горизонтально прокручивается только служебная навигация |
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 89/89 (19 файлов; +7 тестов чата) |
| `next build` | ✅ успешно, 49 страниц |

### Ограничения проверки

- Живой Supabase-прогон чата не выполнен: нет ключей/учетных данных и нет
  production-доступа к админке. Проверены демо-репозиторий, контракты API,
  RLS-политики и production-ответы `401` без сессии.
- Нет тестовых аккаунтов `manager`/`seller`, поэтому матрица ролей проверена
  кодом и модульными тестами, а не живым входом.
- `CHAT_OTP_WEBHOOK_URL` не задан, поэтому production OTP по-прежнему ожидаемо
  отвечает `502 {"error":"otp_delivery_not_configured"}`.
- Логи Vercel недоступны; production-деплой проверяется по публичным URL.

### Production после публикации

- Коммит `2a03b3a` отправлен в `main`; GitHub status `Vercel` — `success`
  ([деплой](https://vercel.com/avaluna-09/clothes-store/Fnrn7FYPZe6sEi7BEVGNZUXqFs7z)).
- `GET https://clothes-store-eight.vercel.app/api/chat/state` → `200`,
  `demoMode: false` (реальная Supabase-база подключена).
- `/api/admin/chats`, `/api/admin/chats/<id>`, `/api/admin/chats/events`
  и `/api/chat/events` без сессии → `401`.
- `/admin/chats` без сессии → `307` на `/admin/login`.
- `/ru` отдаёт витрину без демо-баннера.

## 22. Восстановление «Подобрать размер» и «Таблица размеров» (26 ноября 2026)

### Точная причина

Размерная сетка в `/admin/size-guides` сохраняется **либо** с `product_id`,
**либо** с `category_id` (`size_guides_owner_check` требует хотя бы одно поле,
второе остаётся `NULL`). Страница товара вызывала
`store.listSizeGuides(product.id, product.category_id)`, а оба репозитория
(`SupabaseRepository` и `DemoRepository`) накладывали два фильтра одновременно:

```sql
WHERE is_active = true
  AND product_id = <product.id>
  AND category_id = <category.id>
```

Так как ни одна сохранённая строка не имеет обоих ID, запрос всегда возвращал
пустой список. `hasUsableMeasurements([])` давал `false`, форма подбора и
таблица измерений не рендерились. Дополнительно:

- глобальный `settings.size_guide_enabled` по умолчанию `false` скрывал блоки
  целиком даже при наличии данных;
- отдельный `<details>` «Таблица размеров» зависел ещё и от непустого текста
  `size_guide_ru/uz` в настройках;
- `sortJoined()` в Supabase сортировал варианты через `localeCompare`, то есть
  получался алфавитный порядок `L, M, S, XL, XS, XXL`;
- рекомендация не учитывала остатки и могла предложить отсутствующий размер.

RLS не был причиной: публичная политика разрешает чтение активных guide и
measurement; товары с `is_active = false` на витрину всё равно не попадают.

### Что исправлено

- `src/lib/sizing/guides.ts`: единая проверка `matchesSizeGuide()` — активный
  guide подходит по **.product_id ИЛИ .category_id**, а не по обоим полям.
- `src/lib/db/supabase-store.ts`: публичный запрос использует
  `.or("product_id.eq.<id>,category_id.eq.<id>")`, когда переданы оба ID;
  демо-репозиторий использует ту же функцию. RLS, service-role и схемы таблиц
  не изменены.
- `src/app/(storefront)/[locale]/product/[slug]/page.tsx`: страница передаёт
  оба ID, но блоки подбора больше не зависят от глобального выключателя — кнопки
  находятся рядом с выбором размера.
- `src/components/products/purchase-panel.tsx`: размеры и доступные для подбора
  размеры сортируются по `XS → S → M → L → XL → XXL`; посадка по умолчанию
  берётся из guide/category; в рекомендацию передаются остатки выбранного цвета.
- `src/components/products/size-finder.tsx`: две отдельные кнопки —
  «Подобрать размер» и «Таблица размеров». Форма запрашивает рост, обхват
  груди, талии и бёдер, показывает объяснение, реальные измерения изделия и
  предупреждение при недостаточных данных.
- `src/lib/sizing/recommend.ts`: recommendation учитывает measurements,
  выбранную посадку, рост и наличие на складе; если лучший по measurements
  размер недоступен, выбирается ближайший доступный и это прямо объясняется;
  если доступного нет — рекомендация не выдаётся.
- `src/lib/sizing/sort.ts`: общая сортировка размеров для витрины, каталога,
  админки и строк таблицы.
- `src/components/admin/size-guide-manager.tsx`, `src/lib/admin/actions.ts`,
  `repository.ts`, оба store: новое поле посадки по умолчанию.
- `supabase/migrations/0004_size_guide_fit.sql`: добавлен опциональный
  `size_guides.fit_preference` с CHECK; существующие данные не меняются.
- RU/UZ-словари обновлены; палитра Pistachio & Bronze и адаптивная вёрстка
  сохранены. Корзина, чат, заказы и складской учёт не затронуты.

### Проверки

Локальный E2E выполнялся на `next build` + `next start` в демо-режиме
(`.env.local` без Supabase-ключей): через `/admin/size-guides` сохранена сетка
XS/M/XXL с реальными мерками, затем проверены `/ru` и `/uz` страницы товара.

| Проверка | Результат |
|---|---|
| кнопки «Подобрать размер» и «Таблица размеров» рядом с размером | ✅ RU и UZ |
| сохранённые measurements в таблице | ✅ `XS 92/74/90 155–165`, `M 104/88/106`, `XXL 118/104/120` |
| сортировка строк таблицы | ✅ `XS → M → XXL`, несмотря на ввод `XXL → XS → M` |
| сортировка кнопок размеров на витрине и в каталоге | ✅ `XS, S, M, L, XL` (для товара с XS–XL) |
| recommendation по 160 см / 89 / 71 / 88 | ✅ `XS`, объяснение содержит использованные мерки, посадку и наличие |
| recommendation, когда лучший размер XXL отсутствует | ✅ выбран доступный `M`, reason явно сообщает, что XXL отсутствует |
| нет доступного размера | ✅ рекомендация не показывается, warning «Недостаточно данных» |
| подстановка рекомендованного размера | ✅ кнопка «Выбрать этот размер» активирует «ADD TO BAG» |
| UZ reason/table | ✅ `koʻkrak/bel/son/boʻy`, `Oʻlcham mavjud` |
| мобильная версия 320 px | ✅ `innerWidth=320`, `scrollWidth=310`, кнопки переносятся, таблица прокручивается внутри блока, горизонтального переполнения страницы нет |
| консоль RU/UZ после перезагрузки | ✅ 0 ошибок |
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 94/94 (19 файлов; +5 тестов подбора/сортировки/поиска guide) |
| `next build` | ✅ успешно, 49 страниц |

### Ограничения проверки

- Локальный прогон использует file-backed demo repository: локальные ключи
  Supabase пусты. Живой запрос к production Supabase будет проверен после
  деплоя по URL `elegantnoe-bezhevoe-plate-test`.
- Нет production-доступа к админке и service-role ключа, поэтому миграция
  `0004` и сохранение нового поля вручную в Supabase не выполнялись; код
  работает и без него (`fit_preference` опционален).
- Точная проверка в браузере 320 px выполнена через `window.resizeTo` и
  замер `matchMedia`/`scrollWidth`; визуальный скриншот не прикреплён.
- Логи Vercel недоступны; деплой проверяется по публичным URL и GitHub status.

### Production после публикации

- Коммит `6b02476` отправлен в `main`; GitHub status `Vercel` — `success`
  ([деплой](https://vercel.com/avaluna-09/clothes-store/GMoWZ2Fq2LsLWJ3Pmsp2vzhXWvAu)).
- `GET https://clothes-store-eight.vercel.app/ru/product/elegantnoe-bezhevoe-plate-test`
  → две кнопки «Подобрать размер» и «Таблица размеров» рядом с S/M/L;
  в таблице **реальные данные Supabase**:
  `S 88/72/96 155–165`, `M 94/78/102 160–170`, `L 100/84/108 165–175`.
- Recommendation на реальных данных (`165 см`, грудь `86`, талия `70`, бёдра `94`)
  → `S`, reason содержит использованные поля, measurements, посадку и наличие.
- `/uz/product/...` → `OʻLCHAMNI TOPISH`, `OʻLCHAMLAR JADVALI`, та же таблица;
  UZ reason → `Mezonlar: koʻkrak, bel, son, boʻy … Oʻlcham mavjud`.
- Консоль браузера RU/UZ на production: 0 ошибок.
- `/api/chat/state` → `demoMode: false` (production по-прежнему на живом Supabase).
- Production 320 px отдельно не эмулировался: встроенный браузер заблокировал
  `window.resizeTo` для внешнего origin. Адаптивность проверена на той же сборке
  локально (320 px, без переполнения); CSS/компоненты идентичны.

### Ограничения production-проверки

- Миграция `0004_size_guide_fit.sql` не применялась вручную: нет доступа к
  Supabase SQL Editor. Поле опционально, поэтому подбор работает с посадкой
  «обычная»; чтобы использовать посадку из админки, нужно применить миграцию
  и заново сохранить таблицу размеров.
- Нет production-админской сессии, поэтому ручное сохранение/удаление guide
  в живой базе не проверялось; проверен только публичный read-путь.

> Примечание: строки таблицы выше про «ближайший доступный размер» описывают
> поведение на момент раздела 22. В разделе 23 логика изменена: неподходящий
> размер больше никогда не подменяется доступным.

## 23. Исправление критической логики подбора размера (26 ноября 2026)

### Точная первопричина

В `src/lib/sizing/recommend.ts` все строки таблицы размеров попадали в один
список кандидатов и оценивались числом:

```ts
const target = body + EASE[fit]; // regular = body + 3
score += Math.abs(garment - target) + (garment < target ? штраф : 0);
```

Рост и складывались в тот же `score`, а наличие учитывалось только **после**
ранжирования сортировкой `inStock → score`. То есть физическая совместимость
никогда не проверялась: для `180 см / 120 / 110 / 130` у `L` (`100 / 84 / 108`)
сумма расстояний была минимальной, поэтому `L` и побеждал, хотя все обхваты
были больше измерений изделия на 12–26 см.

Вторая ошибка — «запас 3 см» в объяснении. `EASE.regular = 3` использовался
только как центр ожидаемого значения для скоринга, а фактическая разница `изделие − тело` нигде
не вычислялась. В рабочих тестах она составляла 2 см, но текст неизменно
сообщал «запас 3 см».

### Новая математическая модель

Функция разделена на две фазы.

1. **Compatibility gate** — размер отбраковывается до расчёта рейтинга:
   - нечисловые, нулевые, отрицательные и неправдоподобные значения игнорируются
     или блокируют подбор: рост `120–230 см`, обхваты `40–250 см`, measurements
     изделия `30–250 см`;
   - требуемый запас (`гармент − тело`) зависит от посадки:
     `плотная 0–3 см`, `обычная 2–6 см`, `свободная 5–10 см`;
   - тип изделия добавляет поправку: верхняя одежда `+2 см`, низ и костюм
     `+1 см`; обязательные измерения выбираются по типу: платье — грудь/талия/
     бёдра, верх — грудь, низ — талия/бёдра, костюм — грудь/талия;
   - эластичность применяется **только если она явно сохранена** в guide:
     `эффективное измерение = измерение × (1 + stretch_percent / 100)`.
     Отсутствующее значение означает 0%, а не «эластично»;
   - рост должен попадать в сохранённый диапазон `height_min–height_max`;
   - несовместимый обхват блокирует размер, даже если это необязательное поле;
   - если обязательные измерения отсутствуют — размер не рассматривается.
2. **Ranking** — участвуют только прошедшие фильтр размеры. Сначала
   применяется наличие выбранного цвета, затем сортировка по близости к середине
   допустимого запаса и стабильная сортировка `XS → S → M → L → XL → XXL`.

Результат теперь имеет статусы `recommended`, `approximate`, `no_fit` и
`out_of_stock`. Для `no_fit` возвращается точный текст:
«К сожалению, для ваших параметров подходящего размера нет. Обратитесь к консультанту».
Для `out_of_stock` сообщается, что подходящий размер есть, но отсутствует
в наличии; неподходящий размер не подставляется.

Объяснение печатает реальные measurements, **фактический запас по каждому
обхвату**, требуемый диапазон, тип изделия, посадку и источник эластичности.
Например: `грудь 88 см; запас 2 см … Требуемый запас при посадке «обычная»:
2–6 см. Эластичность ткани не указана — не учитывалась`.

### Изменённые файлы

- `src/lib/sizing/recommend.ts` — двухфазный алгоритм, валидация, профили
  типов одежды, явная эластичность, статусы, RU/UZ-объяснения.
- `src/components/products/size-finder.tsx` — сброс устаревшей рекомендации
  при любом изменении полей/посадки, проверка диапазонов, отдельные блоки
  `no_fit` / `out_of_stock` без кнопки выбора размера.
- `src/types/index.ts` — `SizeRecommendationStatus`, `stretch_percent`.
- `src/components/admin/size-guide-manager.tsx`, `src/lib/admin/actions.ts`,
  `src/lib/db/repository.ts`, `src/lib/db/demo-store.ts`,
  `src/lib/db/supabase-store.ts` — сохранение эластичности в админке и обоих
  репозиториях; RLS, политики и Service Role не изменялись.
- `supabase/migrations/0005_size_guide_stretch.sql` — опциональная колонка
  `stretch_percent` с CHECK `0–50`; существующие строки не трогает.
- `src/lib/i18n/dictionaries/{ru,uz}.ts` — предупреждение о некорректных
  значениях; все сообщения и объяснения доступны на RU/UZ.
- `tests/sizing.test.ts` — 20 регрессионных тестов подбора и сортировки.
- `SUPABASE_VERCEL_SETUP.md` — обновлён порядок миграций.

### Проверки

| Проверка | Результат |
|---|---|
| Подходящие параметры → S (160 / 86 / 70 / 94) | ✅ S, фактический запас 2/2/2 см |
| Подходящие параметры → M (165 / 92 / 76 / 100) | ✅ M |
| Подходящие параметры → L (170 / 98 / 82 / 106) | ✅ L |
| Параметры больше максимума (180 / 120 / 110 / 130) | ✅ точное сообщение «К сожалению…», размера нет |
| Параметры меньше минимума | ✅ `no_fit` |
| Один обхват существенно больше изделия | ✅ `no_fit` |
| Подходящий размер отсутствует на складе | ✅ `out_of_stock`, неподходящий размер не выбран |
| Отсутствуют обязательные измерения | ✅ `no_fit` |
| Изменение параметров после рекомендации | ✅ блок исчезает немедленно, без повторного сабмита |
| Все посадки | ✅ плотная 0–3, обычная 2–6, свободная 5–10; на production: `свободная → M (запас 8)`, `обычная → S (запас 2)`, `плотная → S (запас 2)` |
| Пустые / 0 / отрицательные / NaN / Infinity / 999 | ✅ рекомендация не выдаётся |
| Эластичность | ✅ без данных — 0%; при явно указанных 5% измерение 90 см принимает тело 92 см |
| Тип изделия | ✅ платье требует три обхвата; верх — грудь; низ — талия/бёдра |
| RU/UZ | ✅ точное сообщение и объяснение на обоих языках |
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 106/106, 19 файлов (было 94; +12 новых) |
| `next build` | ✅ успешно, 49 страниц |
| Консоль RU/UZ на production | ✅ 0 ошибок |

### Production после публикации

- Коммит `ed08ec3` отправлен в `main`; GitHub status `Vercel` — `success`
  ([деплой](https://vercel.com/avaluna-09/clothes-store/FGaEGcGZWn4XAdHmpqnjcC2UTSJT)).
- На реальном товаре
  `https://clothes-store-eight.vercel.app/ru/product/elegantnoe-bezhevoe-plate-test`
  сохранённые Supabase-мерки те же: `S 88/72/96`, `M 94/78/102`, `L 100/84/108`.
- Четыре ручных теста на живом сайте:
  `160/86/70/94 → S`, `165/92/76/100 → M`, `170/98/82/106 → L`,
  `180/120/110/130 → «К сожалению, для ваших параметров подходящего размера нет. Обратитесь к консультанту»`.
- Объяснение на production печатает фактический запас 2 см и требуемый
  диапазон 2–6 см; тип изделия определён как `платье`.
- UZ: `160/86/70/94 → S` с объяснением `zaxira 2 sm`; для запредельных
  параметров — `Afsuski, sizning parametrlaringizga mos oʻlcham yoʻq…`.
- После изменения одного поля рекомендация исчезает до повторной отправки формы.
- `/api/chat/state` → `demoMode: false`; `/api/admin/chats` и
  `/api/admin/chats/events` без сессии → `401`; демо-баннера на витрине нет.
- Корзина, чат, заказы, складской учёт и RLS не изменялись. Секреты не
  запрашивались и не печатались.

### Ограничения

- Миграции `0004` и `0005` не применялись вручную: нет доступа к Supabase SQL
  Editor. Оба поля опциональны; production-подбор работает с посадкой по
  умолчанию и нулевой эластичностью. Для сохранения новых полей в живой базе
  нужно применить миграции и заново сохранить таблицу размеров.
- Production-админской сессии нет, поэтому ручное изменение складских остатков
  не выполнялось. Сценарий «подходящий размер есть, но его нет в наличии»
  проверен в локальном E2E и модульных тестах.
- Production 320 px не эмулировался во встроенном браузере для внешнего origin;
  адаптивность той же сборки проверена локально (`innerWidth=320`,
  `scrollWidth=310`, таблица прокручивается внутри блока).
- Логи Vercel недоступны; статус деплоя проверен через GitHub API и публичные
  URL.

---

## Исправление эластичности и редактирование таблиц размеров (26.11.2026)

### Первопричина

В `src/lib/sizing/recommend.ts` эластичность трактовалась как обязательное
растяжение: измерение изделия заменялось на `garment × (1 + stretch/100)`, после
чего запас сравнивался с верхней границей допустимого запаса. Для категорийной
таблицы чёрного платья (`stretch_percent = 5`, `fit_preference = regular`,
мерки `S 88/72/96`, `M 94/78/102`, `L 100/84/108`) это отбраковывало корректные
размеры: у M «эффективный» запас груди стал 6.7 см вместо фактических 2 см,
у L — 9 см вместо 4 см, что выходило за границы `2–6 см` обычной посадки.
Результат — `no_fit` для обоих production-сценариев.

### Фактические изменения

- `src/lib/sizing/recommend.ts`: эластичность моделируется как максимально
  возможное увеличение, а не обязательное растяжение. Размер совместим, если
  интервал изделия `[garment, garment × (1 + stretch/100)]` пересекается с
  интервалом требуемого запаса `[body + minEase, body + maxEase]`. Слишком
  свободное изделие отбраковывается по исходной мерке; слишком тесное —
  только если даже полное растяжение не достигает `minEase`. Для ранжирования
  используется честный запас `max(garment − body, minEase)`; текст объяснения
  дополнительно указывает максимальное измерение при растяжении. Тексты RU/UZ
  прямо говорят, что эластичность не является обязательным растяжением.
- `src/lib/sizing/guides.ts` + `src/app/(storefront)/[locale]/product/[slug]/page.tsx`:
  добавлен `pickEffectiveGuides(guides, productId)`; витрина, подбор и таблица
  размеров используют либо только индивидуальную таблицу товара, либо только
  категорийную — смешивание двух сеток исключено.
- `src/components/admin/size-guide-manager.tsx`: кнопка «Редактировать» у
  сохранённых таблиц предзаполняет все поля и мерки, блокирует изменение
  привязки, передаёт `id` в `saveSizeGuideAction`, показывает ID и позволяет
  отменить редактирование. Удаление не требуется и не используется.
- `src/lib/db/supabase-store.ts`: UPDATE по `id` проверяет, что строка действительно
  обновлена (`.select("id")`), иначе ошибка; после сохранения таблица
  перечитывается и проверяется по ID. Создание второй таблицы для того же
  товара/категории запрещено.
- `src/lib/db/demo-store.ts`: та же проверка целостности в демо-репозитории.
- `tests/sizing.test.ts`, `tests/demo-store.test.ts`: регрессионные тесты.

### Результаты тестов

| Проверка | Результат |
| --- | --- |
| `165 / 92 / 76 / 100 → M` (запас 2 см, stretch 5%) | ✅ M, `no_fit` устранён |
| `165 / 96 / 80 / 104 → L` (запас 4 см, stretch 5%) | ✅ L, `no_fit` устранён |
| Эластичность `NULL / 0 / 5 / 10%` | ✅ размер M во всех четырёх случаях |
| Индивидуальная таблица перекрывает категорийную | ✅ юнит + локальный E2E: витрина показывает только XL из индивидуальной таблицы |
| Обе таблицы одновременно | ✅ используется только индивидуальная |
| Все посадки (`fitted`, `regular`, `relaxed`) | ✅ `fitted/regular → M`, `relaxed → L` (ближайшая свободная посадка) |
| Слишком большие параметры | ✅ `no_fit`, неподходящий размер не продаётся |
| Нет размера на складе | ✅ `out_of_stock`, сообщение «M есть, но отсутствует в наличии» |
| Сохранение, редактирование по ID, повторное открытие страницы | ✅ ID и привязка сохраняются, дубликатов нет |
| RU/UZ объяснения | ✅ `запас 2 см` / `zaxira 2 sm` + оговорка о максимальном растяжении |
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 125/125, 19 файлов (было 106; +19 новых) |
| `next build` | ✅ успешно, 49 страниц |
| Локальный E2E (RU и UZ) | ✅ оба сценария, все посадки, `no_fit`, `out_of_stock`, редактирование, приоритет таблицы, 0 ошибок консоли |
| Регрессии витрины/админки | ✅ `/ru`, `/uz`, каталог, women/men, карточка, корзина, checkout, contact, about, delivery, order/track — `200`; `/api/chat/state` — `200`; `/api/admin/chats` без сессии — `401`; `/admin/login` — `200` |
| Демо-данные | ✅ исходный `.data/demo-db.json` восстановлен из резервной копии после E2E |

### Публикация и проверка живого сайта

- Коммит `55eeef1` отправлен в `main` (212 файлов); GitHub status `Vercel` —
  `success` ([деплой](https://vercel.com/avaluna-09/clothes-store/HghBR7cgknDiKNaDUitSZ81h47NH)).
- На реальной странице
  `https://clothes-store-eight.vercel.app/ru/product/chyornoe-klassicheskoe-plate-test`
  после деплоя: `165/92/76/100 → M` (запас 2 см) и `165/96/80/104 → L`
  (запас 4 см); прежний `no_fit` исчез. Объяснение содержит фразу
  «Эластичность ткани 5% учтена как максимально возможное увеличение измерений;
  обязательным растяжением не является».
- На той же странице: `плотная → M`, `свободная → L`,
  `180/120/110/130 → «К сожалению…»`, повторный возврат к обычной посадке
  снова даёт M.
- UZ на живом сайте: оба сценария дают `M` и `L`, текст содержит
  `zaxira 2 sm / 4 sm` и `majburiy choʻzilish emas`.
- `/ru`, `/uz`, `/ru/catalog`, карточка товара — `200`; `/api/chat/state` —
  `200`, `demoMode:false`; `/api/admin/chats` и `/api/admin/chats/events` без
  сессии — `401`; ошибок в консоли браузера на RU/UZ-страницах нет.
- Корзина, чат, заказы, склад, RLS и права доступа не изменялись; секреты не
  запрашивались и не печатались.

### Ограничения

- Миграции `0004`/`0005` повторно не применялись (по запросу пользователя);
  данные категорийной таблицы и RLS не изменялись.
- Production-админской сессии нет: редактирование проверено в локальном E2E
  с демо-репозиторием и модульными тестами, не на живом сайте.
- Логи Vercel недоступны; статус проверяется через GitHub API и публичные URL.

---

## 24. Исправление «Complete the Look» / «Собери образ» (29.11.2026)

### Первопричина

В `src/lib/db/supabase-store.ts` все три запроса образов использовали join
`items:outfit_items(*, product:products(*))`. PostgREST возвращает по такому
запросу только скалярные колонки товара: вложенные `product_images` и
`product_variants` не подгружаются. Это подтверждено RSC-данными production:
у товаров образа `classic-elegance-test` было `"images":[],"variants":[]`,
тогда как у основного товара варианты и фото присутствовали.

Следствия на живом сайте:

- карточки образа показывали `NEW / НЕТ В НАЛИЧИИ` и не имели фотографий;
- `addWholeLook()` не находил ни одного варианта и сообщал
  «Не добавлено: нет в наличии (2)»;
- окно выбора размера/цвета отсутствовало, размеры подставлялись автоматически;
- невалидная позиция затем удалялась валидацией корзины.

### Фактические изменения

- `src/lib/db/supabase-store.ts`: добавлен `OUTFIT_SELECT` с явными вложенными
  `category`, `images:product_images(*)` и `variants:product_variants(*)`;
  применяется в `loadOutfits`, `listOutfits`, `getOutfitBySlug`. Вложенные товары
  проходят через `sortJoined()`, поэтому фото и варианты упорядочены так же, как
  в основном каталоге.
- `src/lib/looks/cart.ts` (новый): чистые хелперы `lookVariantOptions`,
  `lookProductAvailable`, `lookBundleTotal`, `cartItemFromVariant`. Варианты
  берутся только из `product_variants`; SKU не выдумывается; цена — серверная
  (`effectivePrice`); наличие — только `stock_quantity > 0`.
- `src/components/products/complete-look.tsx`: единый UI для ручных и
  автоматических образов. Открывается модальное окно, где покупатель сам
  выбирает размер и цвет каждого изделия; недоступные варианты `disabled`;
  товар без остатка помечается «Нет в наличии» и предлагает «Исключить из
  комплекта». Показывается сумма комплекта «без доставки/без скидок». Добавление
  идёт только через `addItem()` — существующие позиции корзины сохраняются,
  повторные нажатия блокируются защёлкой до повторного открытия окна.
- `src/types/index.ts` и `src/components/products/product-card.tsx`: в `CartItem`
  добавлен необязательный `sku`, заполняется из реального варианта.
- `src/components/ui/modal.tsx`: параметр `wide` для расширенного диалога выбора.
- `src/lib/i18n/dictionaries/ru.ts`, `uz.ts`: полный набор новых строк RU/UZ.
- `tests/complete-look.test.ts`: регрессионные тесты доступности, суммы
  `450 000 + 350 000 = 800 000 сум`, исключения, разных размеров, SKU и цены.

### Результаты тестов

| Проверка | Результат |
| --- | --- |
| Первопричина в RSC production | ✅ `"images":[],"variants":[]` у товаров образа до исправления |
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 129/129, 19 файлов |
| `next build` | ✅ успешно, 49 страниц |
| `npm run smoke` | ✅ 42 passed, 0 failed (1 skip: `CRON_SECRET` не задан) |
| Локальный E2E, ручной образ | ✅ 2 товара с фото, сумма `1 388 000 so‘m`, разные размеры, реальные variantId/SKU/цены |
| Сохранение корзины | ✅ сторонний товар (`quantity: 2`) остался; добавлены только выбранные варианты |
| Тройное нажатие «Добавить» | ✅ количество каждой позиции осталось `1` (дубликата нет) |
| Перезагрузка страницы | ✅ корзина и все позиции сохранились |
| `/api/cart/validate` | ✅ все добавленные варианты прошли проверку остатков и серверных цен |
| Один товар без остатка | ✅ «Нет в наличии», кнопка «Исключить», сумма после исключения `489 000 so‘m` |
| Оба товара без остатка | ✅ «Все изделия образа недоступны», кнопка добавления `disabled`, счётчик `(0)` |
| Автоматическая подборка | ✅ на мужском товаре (ручного образа нет) окно выбора работает с реальными вариантами |
| RU/UZ | ✅ диалог, сумма, остатки, исключение и названия товаров в корзине переведены |
| Адаптивность | ✅ на 320 px: `docScroll=320`, панель диалога `279 px` с отступом `20 px`, горизонтального скролла нет; 375/430 используют тот же диапазон до `md` и ту же сетку, проверены CSS-аудитом |
| Консоль браузера | ✅ ошибок нет |

### Публикация и проверка живого сайта

- Коммит `98e3370` отправлен в `main` (213 файлов); GitHub status `Vercel` —
  `success` ([деплой](https://vercel.com/avaluna-09/clothes-store/2SoxPN8rKoGcatGTYEKrW91MD449)).
- На реальной странице
  `https://clothes-store-eight.vercel.app/ru/product/chyornoe-klassicheskoe-plate-test`
  блок «COMPLETE THE LOOK / ОБРАЗ СТИЛИСТА» показывает обе карточки с
  фотографиями из Supabase Storage, цены `450 000` и `350 000 so‘m`, сумму
  `800 000 so‘m · без доставки`. Оверлея «НЕТ В НАЛИЧИИ» и сообщения
  «Не добавлено: нет в наличии (2)» в отображаемом тексте больше нет.
- Модальное окно на живом сайте содержит реальные варианты `S/M/L` с остатками
  по 5 шт. и отключённые недоступные варианты; добавление создаёт позиции с
  настоящими `variantId`, SKU, ценами `450 000` / `350 000` и количеством `1`.
- UZ-версия на живом сайте: «Har bir buyum uchun oʻlcham va rangni tanlang»,
  «TOʻPLAM NARXI 800 000 so‘m», «Qoldiq: 5 dona»,
  «TANLANGANLARNI QOʻSHISH (2)»; ошибок консоли нет.
- Корзина, чат, заказы, склад, подбор размеров, RLS и доступы не изменялись;
  секреты не запрашивались и не печатались.

### Ограничения

- В доступном in-app браузере удалось принудительно зафиксировать viewport только
  на 320 px; интерактивные клики на 375/430 px не выполнялись. Оба размера
  попадают в один Tailwind-диапазон до `md` (768 px), поэтому используют ту же
  сетку и тот же диалог; дополнительно проверены вычисленные CSS-правила.
- Production-админской сессии нет: ручной образ проверен локально на демо-данных,
  а на живом сайте проверяются загруженные стилистом данные через публичную
  страницу.
- Логи Vercel недоступны; статус деплоя проверяется через GitHub API.
- Секреты не запрашивались и не печатались; RLS и миграции не изменялись.
- Демо-данные `.data/demo-db.json` восстановлены из резервной копии после E2E.

---

## 25. Защита корзины и оформления от превышения остатков (29.11.2026)

### Первопричина

- `CartItem` не хранил подтверждённый остаток; `cart-context` ограничивал количество
  только константой `20`, а ответ `/api/cart/validate` никуда не сохранялся. Поэтому
  кнопка «+», быстрый «В корзину» и чек-аут не знали реального наличия.
- Демо-репозиторий обрабатывал повторяющиеся `variant_id` как отдельные строки и
  проверял остаток по каждой из них: две строки по 2 шт. при остатке 2 шт. создавали
  заказ с заниженным резервом.
- Быстрый add на карточке товара и «Купить сейчас» могли молча взять другой цвет
  того же размера, если выбранный цвет закончился.

### Фактические изменения

- `src/lib/cart/stock.ts` (новый единый источник правил): `MAX_CART_QUANTITY = 20`,
  `normalizedStock`, `cartQuantityLimit`, `clampCartQuantity`, `mergeKnownStock`,
  `remainingStock`, `variantChoices`, `quickVariantChoice`, `cartWithinStock`,
  `applyCartSnapshots`. Неизвестный остаток означает «не увеличивать и не оформлять».
- `src/lib/cart/use-cart-stock.ts` (новый): общая проверка остатков для корзины и
  чек-аута, повтор запроса, статусы `checking/done/error`.
- `src/components/cart/cart-context.tsx`: в `CartItem` добавлен `stock`; `addItem`
  и `setQuantity` учитывают серверный лимит; `applySnapshots` сохраняет ответ
  валидации и возвращает счётчики `removed`/`limited`.
- `src/components/cart/cart-view.tsx`: показываются «Доступно: N шт.» и
  «Достигнут лимит…», «+» блокируется, оформление недоступно до подтверждения
  остатков; предупреждения об уменьшении/удалении позиций.
- `src/components/checkout/checkout-form.tsx`: `checkoutReady` требует
  `stockStatus === "done"` и `cartWithinStock(items)`; при ошибке проверки —
  «Не удалось проверить наличие» и заблокированная кнопка заказа; до отправки
  показываются те же предупреждения об изменении корзины.
- `src/components/products/product-card.tsx`, `purchase-panel.tsx`,
  `complete-look.tsx`, `src/lib/looks/cart.ts`: все точки добавления передают
  реальный `stock`, учитывают уже добавленное количество этого Variant ID и
  требуют явного выбора цвета, если у размера несколько цветов. Автоматической
  подмены варианта нет.
- `src/lib/db/demo-store.ts`: перед проверкой и резервированием повторяющиеся
  `variant_id` агрегируются, лимит суммы — 20; заказ создаётся атомарно.
- RU/UZ-строки `cartLimitReached`, `quantityAdjusted`, `unavailableRemoved`,
  `available`, `stockCheckFailed` синхронизированы и покрыты тестом словарей.
- `tests/checkout-server-guard.test.ts` (новый, 5 тестов) и расширенный
  `tests/cart-stock.test.ts`: прямые запросы к `/api/checkout`, агрегация строк,
  отсутствие частичного заказа, конкуренция двух покупателей, возврат остатка,
  явный выбор цвета.

### Проверки

| Проверка | Результат |
| --- | --- |
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ **145/145**, 21 файл |
| `next build` | ✅ успешно, 49 страниц |
| `tests/i18n-dictionaries.test.ts` | ✅ RU/UZ-ключи синхронны |
| Прямой POST `/api/checkout`, `quantity: 5` при остатке 4 | ✅ `409 {"error":"unavailable",…}`, заказа и резерва нет |
| Прямой POST с двумя строками `2+2` при остатке 2 | ✅ `409`, заказов 7→7, остаток 2→2, активных резервов 0 |
| Два одновременных покупателя | ✅ в тесте создаётся только 1 заказ, второй получает отказ |
| Частичный заказ при нехватке | ✅ не создаётся ни одна позиция |
| Выбор точного варианта + отмена | ✅ списывается и возвращается ровно выбранный Variant ID; повторная отмена остаток не удваивает |
| Корзина: `6` при остатке `4` | ✅ после валидации `4`, «Количество некоторых товаров уменьшено по остаткам.» |
| Другая валидная позиция | ✅ осталась `1` без изменений |
| Перезагрузка корзины | ✅ `4` и `1` сохраняются; «+» заблокирован, «Доступно: 4 шт.» |
| UZ-корзина | ✅ `Baʼzi mahsulotlar soni qoldiqlarga qarab kamaytirildi.`, `Mavjud: 4 dona`, `Chegaraga yetdi` |
| Карточка / «Купить сейчас» | ✅ при известном insufficient stock добавление и покупка заблокированы |
| Быстрый add / быстрый просмотр | ✅ размер M с двумя цветами требует явного выбора; исчерпанный «Графит» disabled, добавлен только явно выбранный «Чёрный» |
| Complete Look (автоподборка) | ✅ недоступные варианты disabled, ни один не выбран заранее; добавлены точные `p-w-coat-v2`, `p-w-knit-v8`, `p-w-dress-v3`; при остатке 4 в корзине вариант M/Шампань disabled и подмены на M/Графит нет |
| Отказ `/api/cart/validate` | ✅ на корзине показывается «Не удалось проверить наличие», ссылка на чек-аут `aria-disabled="true"`; на чек-ауте та же ошибка и `disabled` у кнопки заказа |

### SQL

Новая миграция не потребовалась: `supabase/migrations/0001_init.sql` уже
агрегирует повторяющиеся `variant_id`, блокирует строки
`product_variants … for update`, повторно проверяет `stock_quantity < v_qty`
перед decrement и возвращает остаток в `cancel_order` идемпотентно. Файл
перечитан, но не изменялся; RLS и данные Supabase не трогались.

### Публикация и проверка живого сайта

- Код и результаты проверок зафиксированы коммитом `a5f127a` в `main`
  (217 файлов); GitHub status `Vercel` — `success`, «Deployment has completed»
  ([деплой](https://vercel.com/avaluna-09/clothes-store/456JDdGP9Y9Fe4FdEygVHfoWYTYU)).
- После деплоя публичные URL вернули `200`: `/ru`, `/uz`, `/ru/cart`,
  `/ru/catalog`, RU/UZ-страница товара
  `chyornoe-klassicheskoe-plate-test`, `/api/chat/state`, `/api/cart/validate`.
  Демо-товар `tailored-trouser-suit` на production отсутствует (`404`) — на живом
  сайте используются товары из Supabase, подборка проверялась локально.
- Секреты не запрашивались и не печатались; RLS, миграции и данные Supabase
  не изменялись.

### Ограничения

- Прямые HTTP-проверки oversell выполнялись на production-сборке с демо-репозиторием;
  реальная БД Supabase не изменялась. Параллельный доступ покрыт модульным тестом
  на уровне обработчика, а не двумя настоящими HTTP-клиентами к Supabase.
- Логи Vercel недоступны; статус деплоя проверяется через GitHub API и публичные URL.
- Демо-данные `.data/demo-db.json` восстановлены из резервной копии после E2E.

---

## 26. Разделение дополняющих и похожих товаров в Complete the Look (29.11.2026)

### Проблема

На production-странице чёрного платья автоматическая подборка предлагала
бежевый жакет **и другое платье**. Жакет действительно дополняет образ, а второе
платье — альтернативный товар того же типа и в комплект к платью не годится.

### Изменения

- `src/lib/looks/recommend.ts`: введено определение типа изделия (`lookRole`) по
  категории (slug/RU/UZ-название) с fallback на название товара, и жёсткая карта
  совместимости. Платье получает только жакеты/кардиганы, обувь, сумки и
  аксессуары; альтернативные платья, костюмы и неопознанные категории
  отсекаются, а не добавляются «для количества». Пол и активность товара/
  категории — жёсткие фильтры, наличие остатка обязательно.
- Стиль и сезон учитываются, когда данные есть: у `Product` добавлены
  необязательные `style`, `season`, `color`; у активных образов `Outfit` эти
  значения и совместное присутствие товаров используются как сигнал при
  ранжировании. Цвет сравнивается по доступным вариантам, нейтральные оттенки
  совместимы с любыми; цена остаётся мягким сигналом.
- Честное пустое состояние: если подходит только один реальный товар, он
  показывается; если совместимых нет — подборка не рисуется.
- `recommendSimilarProducts()` (новый): товары той же категории/роли/стиля/сезона
  уходят в уже существующий блок «Похожие товары», не попадая в образ; товары из
  образа исключаются из обоих блоков. Старый список того же пола сохранён как
  fallback, чтобы блок похожих не исчезал при отсутствии метаданных.
- Приоритет активного ручного образа в `src/app/(storefront)/[locale]/product/[slug]/page.tsx`
  не менялся: образ с текущим товаром, затем образ той же категории, иначе
  автоматический комплект.
- `tests/complete-look.test.ts`: 11 тестов вместо 8 — отсекаются неактивные,
  разнополые, товары без остатка и альтернативные платья; разрешённые категории;
  один совместимый товар; стиль/сезон из активного образа; дедупликация;
  разделение «дополняющие / похожие». RU/UZ-строки и дизайн не тронуты.

### Проверки

| Проверка | Результат |
| --- | --- |
| `tsc --noEmit` | ✅ 0 ошибок |
| `next lint` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ **148/148**, 21 файл |
| `next build` | ✅ успешно, 49 страниц |
| Локальный E2E, товар-топ (`essential-cotton-tee`) | ✅ авто-образ: брюки, кардиган, пальто; второго топа нет |
| Локальный E2E, платье с ручным образом | ✅ «Образ стилиста», заголовок `E2E Собери образ`, приоритет сохранён |
| RU/UZ | ✅ «Автоматическая подборка» / `Avtomatik tanlov`, «Похожие товары» / `Oʻxshash mahsulotlar` |
| Похожие товары | ✅ того же пола, недоступные исключены, fallback работает |

### Публикация и проверка живого сайта

- Коммит `7f33586` отправлен в `main`; GitHub status `Vercel` — `success`,
  «Deployment has completed»
  ([деплой](https://vercel.com/avaluna-09/clothes-store/FynX5j8AGJ119nPYq57ASb2JXe19)).
- На живом сайте
  `https://clothes-store-eight.vercel.app/ru/product/chyornoe-klassicheskoe-plate-test`
  блок «Автоматическая подборка» содержит только
  `/ru/product/bezhevyy-klassicheskiy-zhaket-test`; другое платье оттуда удалено.
  Блок «Похожие товары» показывает
  `/ru/product/elegantnoe-bezhevoe-plate-test`.
- UZ-страница даёт тот же результат: `Avtomatik tanlov` → жакет,
  `Oʻxshash mahsulotlar` → бежевое платье; ошибок консоли нет.
- RU/UZ-словари, дизайн Pistachio & Bronze, RLS, миграции и данные Supabase
  не изменялись.

### Ограничения

- В production-каталоге пока только платья и жакеты, поэтому реальная проверка
  покрывает жакет как дополнение и платье как похожий товар; обувь, сумки и
  аксессуары проверены модульными тестами на синтетических товарах.
- Стиль/сезон у товаров в БД отсутствуют; когда метаданных нет, они не влияют
  на результат. Единственный доступный источник — активные образы
  (`Outfit.style`/`Outfit.season`), он используется как сигнал ранжирования,
  а не как жёсткий фильтр.

---

## 27. Избранное и история: чат, узбекский заголовок, регрессии (29.11.2026)

### Изменения

- `src/lib/i18n/dictionaries/uz.ts`: `Yaqqol koʻrganlaringiz` →
  `Yaqinda koʻrganlaringiz` (символ `ʻ` сохранён; заголовок отображается
  заглавным благодаря существующему CSS `uppercase`). RU-строка и остальные
  ключи не тронуты.
- Новый `src/lib/customer/ui-events.ts`: событие `clothes:favorites-drawer`
  с хелперами `broadcastFavoritesDrawer()` / `watchFavoritesDrawer()`.
  Панель живёт в `Header`, лаунчер чата — в глобально смонтированном
  `ChatWidget`, поэтому координация сделана через window-событие, а не через
  общий React-контекст.
- `src/components/layout/header.tsx`: событие отправляется при открытии панели
  и при всех путях закрытия (крестик, Escape, подложка, смена маршрута);
  в обеих секциях добавлен бейдж `dict.product.outOfStock` для товаров с
  нулевым остатком.
- `src/components/chat/chat-widget.tsx`: лаунчер рендерится только когда
  панель закрыта. Состояние чата, `sessionStorage` и уже открытая панель чата
  не сбрасываются: скрывается только плавающая кнопка.
- `src/lib/customer/types.ts`: у `CustomerListProduct` появилось поле
  `available`, вычисляемое как `totalStock(product) > 0`; цена и имя всегда
  берутся из актуального каталога, а не из клиентского payload.
- `src/components/customer/customer-lists-context.tsx`: DTO-валидация теперь
  требует `available: boolean`, чтобы не доверять клиентским данным.
- Регресс-тесты: `tests/i18n-dictionaries.test.ts` (точная UZ-строка),
  новые `tests/customer-lists-dto.test.ts` и `tests/customer-ui-events.test.ts`,
  расширены `tests/demo-store.test.ts` и `tests/demo-lists.test.ts`.

### Проверки

| Проверка | Результат |
| --- | --- |
| `npm run typecheck` | ✅ 0 ошибок |
| `npm run lint` | ✅ 0 ошибок, 0 предупреждений |
| `npm run test` | ✅ **162/162**, 23 файла |
| `npm run build` | ✅ успешно, 49 страниц |
| HTTP E2E `/api/customer/*` (демо-режим) | ✅ 8/8 проверок |
| Браузерный E2E, production-сборка | ✅ все перечисленные ниже сценарии |
| Консоль браузера | ✅ 0 ошибок, 0 предупреждений |

#### HTTP E2E (реальные запросы к локальному серверу)

- демо-режим отдаёт подписанный httpOnly-cookie `clothes_demo_lists`;
- повторное сохранение товара не создаёт дубликат в избранном;
- повторный просмотр перемещает товар на первое место без дубликатов
  (`p-w-dress|p-w-tee`);
- `DELETE /api/customer/recent` очищает только историю — избранное остаётся;
- после изменения цены в локальном демо-каталоге API вернул новую цену
  `777 000` без client-supplied данных;
- неактивный товар исчезает из обоих списков;
- товар с нулевым остатком остаётся в списке с актуальной ценой и
  `available: false`;
- `.data/demo-db.json` восстановлен байт-в-байт после проверки.

#### Браузерный E2E (реальный Chromium)

| Сценарий | Результат |
| --- | --- |
| Открытие панели избранного | `.chat-launcher` исчезает, `[role="dialog"]` виден |
| Закрытие крестиком / Escape / кликом вне | кнопка чата возвращается во всех трёх случаях |
| Чат после закрытия панели | лаунчер открывает чат, заголовок «Чат с CLOTHES»; закрытие чата возвращает лаунчер |
| Открытие чата событием `clothes:open-chat` | панель чата открывается, лаунчер скрыт; после закрытия чата лаунчер снова виден |
| RU/UZ | «Вы недавно смотрели» / `Yaqinda koʻrganlaringiz`; `textTransform: uppercase`; избранное сохраняется при переключении локали |
| Дубликаты | в панели по одной записи на товар, порядок истории — от нового к старому |
| Hard reload | избранное сохраняется (`Избранное (1)`), лаунчер виден при закрытой панели |
| Очистка истории | история пуста, избранное (1 товар) и корзина (5 позиций, 2 SKU в `localStorage`) не изменились |
| Изменённая цена | API вернул обновлённую цену из каталога (`777 000`); после восстановления демо-данных в панели снова актуальные `489 000` |
| Неактивный товар | исчезает из обоих списков |
| Нет в наличии | в избранном показан бейдж «НЕТ В НАЛИЧИИ», цена сохранена |
| 320 / 375 / 390 / 430 px | `document.scrollWidth == window.innerWidth`, ящик занимает всю ширину, ссылка «ПЕРЕЙТИ В КАТАЛОГ» видна и не выходит за экран, лаунчер скрыт |

Адаптивность проверялась через CDP `Emulation.setDeviceMetricsOverride`
(встроенный iframe нельзя использовать из-за `frame-ancestors 'none'`).

### Найденное в процессе

- Первая версия теста ожидала, что повторное сохранение существующего товара
  в демо-репозитории поднимет его наверх. Репозиторий сохраняет порядок,
  а «newest first» обеспечивает API/cookie-слой; ожидание теста исправлено,
  код хранилища не менялся.
- Клик по кнопке в шапке через snapshot иногда падал с `DOM.getNodeForLocation`
  из-за прокрученной страницы. Проверки продолжены программным `.click()` и
  CDP; это ограничение инструмента, не дефект приложения.

### Ограничения

- Vitest настроен с `environment: "node"`; jsdom/RTL/Playwright в проекте нет,
  поэтому React-поведение проверено реальным браузером, а чистая логика —
  модульными тестами.
- Проверки выполнялись в демо-режиме. Supabase/RLS, секреты и production-данные
  не изменялись; живые таблицы `favorites` / `recently_viewed` не проверялись.
- Визуальный luxury-стиль не переписывался: изменены только видимость лаунчера,
  одна строка словаря и бейджи недоступности.

### Публикация и проверка живого сайта

- Коммит `bcf4b2f` отправлен в `main`; GitHub status `Vercel` — `success`,
  «Deployment has completed»
  ([деплой](https://vercel.com/avaluna-09/clothes-store/7fSV8h6jGFUYm6VnThutRJKdavPb)).
- На живом сайте проверены RU/UZ-каталоги: панель открывается, лаунчер чата
  скрыт, после Escape возвращается; заголовки — «Вы недавно смотрели» и
  `Yaqinda koʻrganlaringiz` (uppercase). Ошибок консоли нет.
- Секреты, RLS, миграции и production-данные не изменялись; локальный
  `.data/demo-db.json` после E2E восстановлен.
