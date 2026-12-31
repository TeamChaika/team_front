# Карта frontend Chaika Team

[Инвентаризации](../src/InventoryPage.tsx) в группе «Документы и склад» доступны владельцу основной сети со складскими правами. Период до 366 дней хранится в URL отдельно от коротких периодов продаж. [Модель](../src/inventoryModel.ts) отвечает за фильтры, долю от товарного расхода и контекст ИИ. Суммы от API в копейках, количества в тысячных, сверка движений в исходных единицах. Сценарий браузера в [tests/browser/inventories.mjs](../tests/browser/inventories.mjs).

Срез исходников: **2026-10-03**, commit `547b503580ddde131e47ba655ce3087d9fb0fa5f`. Это навигация по frontend; серверные контракты и состояние публикации здесь не проверяются. API-пути в тематических картах относительны к базе из [api.ts](../src/api.ts).

## Где искать

| Задача | Начать с |
| --- | --- |
| Маршруты, меню, доступ к разделам, сессия | [App.tsx](../src/App.tsx), [interface.md](CODEMAPS/interface.md) |
| Смена сейчас | [ShiftNowPage.tsx](../src/ShiftNowPage.tsx), [shiftNowModel.ts](../src/shiftNowModel.ts), [interface.md](CODEMAPS/interface.md): при холодном `waiting` короткая ограниченная проверка без ручного обновления; при сбое общего запроса последний ответ показан как исторический без текущих итогов и заказов |
| Telegram Mini App «Смена сейчас» | [main.tsx](../src/main.tsx), [TelegramShiftNow.tsx](../src/TelegramShiftNow.tsx), [telegramShiftModel.ts](../src/telegramShiftModel.ts), [telegramShift.css](../src/telegramShift.css), [interface.md](CODEMAPS/interface.md). Точный маршрут `/telegram/shift-now` на `https://dashboard.chaika.team` открывает отдельную сводку. |
| Личный кабинет, пароль и Telegram | [ProfilePage.tsx](../src/ProfilePage.tsx), [PasswordForm.tsx](../src/PasswordForm.tsx), [App.tsx](../src/App.tsx), [api.ts](../src/api.ts) |
| Tenant: восстановление до входа | `main.tsx`, `TenantPasswordRecovery.tsx`, `tenantRecoveryRequest.ts`; только точные `/forgot-password` и `/reset-password` после company context + full readiness, свои API/бот, запросы без cookies, бренд компании |
| Забытый пароль через Telegram | [PasswordRecovery.tsx](../src/PasswordRecovery.tsx), [passwordRecoveryRules.ts](../src/passwordRecoveryRules.ts); публичные `/forgot-password`, `/reset-password`, API `/auth/recovery/*` |
| Общие фильтры заведений и дат | [App.tsx](../src/App.tsx), [RestaurantPicker.tsx](../src/RestaurantPicker.tsx) |
| Прибыли и убытки, ручные расходы заведений | [ProfitLoss.tsx](../src/ProfitLoss.tsx), [ExpenseEditor.tsx](../src/ExpenseEditor.tsx), [ExpenseFields.tsx](../src/ExpenseFields.tsx), [карта интерфейса](CODEMAPS/interface.md). Менеджеры ведут свои прямые расходы, бухгалтер и владелец выбирают одно или несколько заведений в той же форме, владелец видит финансовый результат. |
| Обзор и карточки | [Overview.tsx](../src/Overview.tsx), [interface.md](CODEMAPS/interface.md). Для периода, включающего сегодня, фильтр использует видимые заведения с включённой синхронизацией из `GET /me`. Состав заведений общий для карточек, сравнения, графика, закупочных цен и расшифровок. |
| Сравнение с прошлым годом и центр действий | [Overview.tsx](../src/Overview.tsx), [overviewModel.ts](../src/overviewModel.ts), [ActionCenter.tsx](../src/ActionCenter.tsx). Основной Dashboard передаёт `compare=yoy` в оба запроса `GET /overview`, включая `view=trend`. `GET /action-center` использует фильтр заведений. Ссылки на заявки учитывают доступные виды документов. |
| Анализ меню ABC/XYZ | [MenuEngineeringPage.tsx](../src/MenuEngineeringPage.tsx), [menuEngineeringModel.ts](../src/menuEngineeringModel.ts). Страница `/menu-engineering` и `GET /menu-engineering` доступны в основном Dashboard с доступом к продажам, без ограничения по отдельным складам. При неполной загрузке виден охват периода, экспорт помечен как частичный. XYZ отображается за три и более полностью загруженных дня. |
| Планы по заведениям | [PlanFactCard.tsx](../src/PlanFactCard.tsx), [MonthlyPlansSettings.tsx](../src/MonthlyPlansSettings.tsx). Основной Dashboard с правом на обзор, без ограничения по отдельным складам. `GET /plans?month=YYYY-MM` использует выбранные заведения в обзоре. У администратора ссылка открывает соответствующий месяц в `/management?tab=plans&month=YYYY-MM`. Изменения каждого заведения сохраняются отдельно через `POST /management/plans`. |
| Настройки оповещений Telegram | [AnomalyAlertsSettings.tsx](../src/AnomalyAlertsSettings.tsx). Вкладка `/management?tab=anomaly-alerts` требует `can_manage` и отдельного `anomaly_alerts_enabled` в основном Dashboard. Чтение через `GET /management/anomaly-alerts`, изменение с ревизией через `POST /management/anomaly-alerts/{department_id}`. Проверка через `POST /management/anomaly-alerts/{department_id}/preview` использует сохранённые пороги. |
| Доступ к новым отчётам и режимам чата | [dashboardRuntime.ts](../src/dashboardRuntime.ts) и [App.tsx](../src/App.tsx) используют доступные после всех ограничений разделы. [assistantModel.ts](../src/assistantModel.ts) сохраняет контекст истории и фильтры закупок. В основном Dashboard доступны режимы `analytics` и `purchases` по правам. Кабинет компании сохраняет прежний формат запроса. |
| Сводка владельца и вопросы о бизнесе | [OwnerBriefing.tsx](../src/OwnerBriefing.tsx) получает `GET /api/assistant/briefing` при открытии пустого чата «Весь бизнес» владельцем с правом «Обзор», при смене дня по Москве и вручную. [PurchaseAssistant.tsx](../src/PurchaseAssistant.tsx) отправляет запрос модели только по действию пользователя. Финансовая аналитика доступна владельцу. Смена, официанты и документы зависят от прав. |
| Проверка ответа по первоисточнику | Вопрос о списаниях за последние семь дней виден при праве «Списания». Ссылки на отчёты с периодом открываются в отдельной вкладке с датами из ответа. Для актов и перемещений iiko используется `view=analytics`. |
| Складской контекст чата | При `warehouse_purchases_enabled` в основном Dashboard новый чат использует `kind=warehouse`. На странице цен обе кнопки используют `priceAssistantContext` из [assistantModel.ts](../src/assistantModel.ts) и фильтры отчёта. Явно выбранный сетевой режим и история диалогов сохраняются. [Проверка в браузере](../tests/browser/assistantBusiness.mjs) использует локальную сборку с имитацией API. |
| Выгрузка Excel | [xlsxExport.ts](../src/xlsxExport.ts), [tableColumns.ts](../src/tableColumns.ts). Клиент формирует XLSX для обзора, анализа меню и таблиц с `ExportButton`. Денежные значения и количества записываются числами, коды документов сохраняются текстом. |
| Показатели и периоды сравнения | [Indicators.tsx](../src/Indicators.tsx), [indicatorPeriods.ts](../src/indicatorPeriods.ts), [indicatorErrors.ts](../src/indicatorErrors.ts), [indicatorRefresh.ts](../src/indicatorRefresh.ts): один POST `/indicators/query` на все видимые карточки за цикл и повтор этого POST при `loading`; серверный кеш, фоновая проверка и сохранение последних данных при обновлении; реальные причины ошибок карточек; «Вся сеть» считает заведения с включённой синхронизацией, явный выбор отключённого заведения объясняет ограничение |
| Ручной запуск синхронизации | [ScheduledSync.tsx](../src/ScheduledSync.tsx), [scheduledSyncModel.ts](../src/scheduledSyncModel.ts); `GET /status`, `POST /status/sync/{job}/run`. При `manual.failure_resolved` скрывается устаревшая ошибка. История и таймер повторного запуска сохраняются. |
| Тепловая карта цехов по сервисной печати, суммы и планирование смены | [KitchenHeatmapPage.tsx](../src/KitchenHeatmapPage.tsx), [kitchenHeatmap.ts](../src/kitchenHeatmap.ts), [interface.md](CODEMAPS/interface.md) |
| Продажи, ресурсы, детали, статус данных | [pages.tsx](../src/pages.tsx), [interface.md](CODEMAPS/interface.md). Для периода с сегодняшним днём [salesScope.ts](../src/salesScope.ts) определяет выбор по умолчанию из `GET /me` и признака `departments[].sync_enabled`. Запрос продаж передаёт выбранные `department_id`, а при автоматическом выборе более 100 заведений — `sync_only=true`. |
| Приходные накладные, реализация и счёт PDF | [CommercialInvoices.tsx](../src/CommercialInvoices.tsx), [commercialInvoiceModel.ts](../src/commercialInvoiceModel.ts); `/invoices`, `/outgoing`, [контракт](CODEMAPS/documents.md#приходные-накладные-и-реализация) |
| Технологические карты | [ChartCatalog.tsx](../src/ChartCatalog.tsx), [chartFolders.ts](../src/chartFolders.ts), [ChartRecipe.tsx](../src/ChartRecipe.tsx). На `/charts` размещены папки iiko, номенклатура и выбранная версия техкарты. На мобильном они переключаются вкладками. Адрес сохраняет `folder`, `q`, `offset` и `chart`. [Запросы каталога](CODEMAPS/interface.md) и отдельная карточка `/charts/:id` в [pages.tsx](../src/pages.tsx). |
| Перемещения/списания: заявки, согласование | [DocumentsPage.tsx](../src/DocumentsPage.tsx), [documents.md](CODEMAPS/documents.md) |
| Срок автоприёмки перемещения | [documentModel.ts](../src/documentModel.ts) форматирует `auto_receipt_due_at` для списка и карточки по московскому времени |
| Статус списания в iiko, расхождения даты и количества | [WriteoffReconciliation.tsx](../src/WriteoffReconciliation.tsx), поле `iiko_reconciliation` в списке и карточке |
| Форма документа и проверки данных | [DocumentEditor.tsx](../src/DocumentEditor.tsx), [documentModel.ts](../src/documentModel.ts); мобильный подбор — [MobileDocumentItems.tsx](../src/MobileDocumentItems.tsx) |
| Оценка стоимости списания | [WriteoffCosts.tsx](../src/WriteoffCosts.tsx), [writeoffCostModel.ts](../src/writeoffCostModel.ts); сумма после создания заявки |
| Кеш карточек документов и обновление | [DocumentData.tsx](../src/DocumentData.tsx), [documentCache.ts](../src/documentCache.ts) |
| Права на документы | [DocumentAccess.tsx](../src/DocumentAccess.tsx), [CommercialInvoiceAccess.tsx](../src/CommercialInvoiceAccess.tsx), [documents.md](CODEMAPS/documents.md) |
| Создание контрагентов в iiko и восстановление операции | [CommercialCounterpartyCreate.tsx](../src/CommercialCounterpartyCreate.tsx), [commercialCounterpartyModel.ts](../src/commercialCounterpartyModel.ts), [CounterpartyPermission.tsx](../src/CounterpartyPermission.tsx); [контракт](CODEMAPS/documents.md#создание-контрагентов-в-iiko) |
| Ограничение всех данных выбранными складами | [ManagementPage.tsx](../src/ManagementPage.tsx), [App.tsx](../src/App.tsx), [api.ts](../src/api.ts); [границы](CODEMAPS/interface.md#ограничение-по-складам) |
| Закупочные цены по складам, остатки в 09:00 МСК, история и недельное влияние | [PurchasePrices.tsx](../src/PurchasePrices.tsx), [WarehousePrices.tsx](../src/WarehousePrices.tsx), [purchaseInvoiceHistory.ts](../src/purchaseInvoiceHistory.ts), [purchasePriceChart.ts](../src/purchasePriceChart.ts), [purchasePriceReport.ts](../src/purchasePriceReport.ts), [PurchaseImpact.tsx](../src/PurchaseImpact.tsx), [контракт закупок](CODEMAPS/integrations.md) |
| Помощник и его источники | [PurchaseAssistant.tsx](../src/PurchaseAssistant.tsx), [integrations.md](CODEMAPS/integrations.md) |
| Управление → Интеграции → ИИ-помощник | [TimewebSettings.tsx](../src/TimewebSettings.tsx) и [timewebSettingsModel.ts](../src/timewebSettingsModel.ts). Основной Dashboard, владелец сети с `can_manage_timeweb`. Вкладка `/management?tab=integrations`. Настройки компаний по-прежнему открывает `CompanyIntegrations`. |
| Остатки и поиск товара | [BalancesPage.tsx](../src/BalancesPage.tsx), [BalanceSearch.tsx](../src/BalanceSearch.tsx) |
| Сотрудники iiko | [EmployeeEditor.tsx](../src/EmployeeEditor.tsx), [interface.md](CODEMAPS/interface.md) |
| Депозиты и создание | [DepositsPage.tsx](../src/DepositsPage.tsx), [CreateDeposit.tsx](../src/CreateDeposit.tsx) |
| Общие настройки синхронизации и складов новых документов | [OperationSettings.tsx](../src/OperationSettings.tsx), [operationSettingsModel.ts](../src/operationSettingsModel.ts); GET/POST `/management/operation-settings`, revision и явные `all` / `selected` (пустой список отключает всё). Вкладка обычного управления, отдельно от прав сотрудников. |
| Аккаунты dashboard, заведения, терминалы и сброс пароля сотрудника владельцем | [ManagementPage.tsx](../src/ManagementPage.tsx), [accountPasswordReset.ts](../src/accountPasswordReset.ts), [api.ts](../src/api.ts), [integrations.md](CODEMAPS/integrations.md) |
| Статьи расходов и согласующие | [ExpenseCatalog.tsx](../src/ExpenseCatalog.tsx), «Управление → Справочники расходов» (`/management?tab=expense-catalogs`). В основном Dashboard права владельца и бухгалтерии определяет `/me.profit_loss_access`. Без общего `can_manage` открывается только финансовый справочник. `GET /profit-loss/catalog` возвращает записи и доступные заведения, `POST/PATCH` создают, изменяют, архивируют и восстанавливают их с проверкой версии. |
| Рассылка закупок в Telegram | [ReportDeliverySettings.tsx](../src/ReportDeliverySettings.tsx) в основном Dashboard, «Управление → Рассылка закупок» (`/management?tab=purchase-digest`). Администратору с `/me.purchase_digest_enabled` доступны каналы заведений и статус отправки Excel. Чтение через GET `/management/purchase-digest`, изменение канала и подписки через PUT `/management/purchase-digest/{department_id}` с revision. |
| Отчёты по наценкам в Telegram | В основном Dashboard откройте «Управление → Отчёты по наценкам» (`/management?tab=low-markup-reports`). [ReportDeliverySettings.tsx](../src/ReportDeliverySettings.tsx) использует флаг `/me.low_markup_reports_enabled`, GET `/management/low-markup-reports` и POST `/management/low-markup-reports/{department_id}` с ревизией. Администратор выбирает чат для каждого заведения и включает ежедневный Excel за предыдущий день. При наличии доступа к закупкам можно подставить чат закупок того же заведения. |
| Мобильный UI и стили | [styles.css](../src/styles.css), [interface.md](CODEMAPS/interface.md) |
| Сборка и проверки | [package.json](../package.json), [integrations.md](CODEMAPS/integrations.md) |
| Сжатие JS/CSS, кеш браузера и SPA fallback | [static-delivery.md](static-delivery.md), [Nginx в Coolify](../ops/coolify-nginx.conf), [прежняя конфигурация Timeweb](../ops/timeweb-reverse-proxy.json) |

## Точки входа и границы

- [index.html](../index.html) → [main.tsx](../src/main.tsx) (React, Mantine, Router) → [App.tsx](../src/App.tsx) (сессия, контекст рабочего пространства, маршруты).
- [api.ts](../src/api.ts) — общий клиент запросов и обновление cookie-сессии; [useData.ts](../src/useData.ts) — обычная загрузка GET. Документы используют отдельный кеш, описанный в [documents.md](CODEMAPS/documents.md).
- При `meta.user.password_change_required` [App.tsx](../src/App.tsx) показывает только отдельную форму [PasswordForm.tsx](../src/PasswordForm.tsx). [passwordChangeFlow.ts](../src/passwordChangeFlow.ts) предотвращает повторный `POST` после успешного сохранения при ошибке проверки; [foregroundPasswordCheck.ts](../src/foregroundPasswordCheck.ts) отбрасывает устаревшую фоновую проверку. `api.ts` распознаёт `403 detail.code=password_change_required`, уведомляет другие вкладки и не обновляет сессию по такому ответу. Рабочие маршруты открываются лишь после нового `GET /me` с ложным признаком.
- [interface.md](CODEMAPS/interface.md) — маршруты, обзор, показатели, продажи, ресурсы, стили; [integrations.md](CODEMAPS/integrations.md) — закупки, помощник, депозиты, управление, тесты.
- Начните с строки нужной задачи в таблице, затем откройте тематическую карту; кода в ней достаточно для выбора первого файла.
- Разделы «Сотрудники iiko» и «Управление аккаунтами dashboard» имеют разные модели и API. При `meta.documents_enabled` перемещения и списания переключаются с аналитики iiko на заявки с отдельной вкладкой аналитики.
- Связи между frontend и backend приведены по реально вызываемым URL, без предположений о внутренней реализации сервера.
- Права, расчёты, статус синхронизации и фактический деплой подтверждаются в backend/операционной документации. Эта карта фиксирует только вызовы и переходы, видимые в frontend.

Дополнение 07.10.2026: складская область доступа и создание контрагентов реализованы в локальной release-копии `.local/commercial-release/frontend`; это описание исходников, подтверждение production-деплоя ещё требуется.

## Отдельная панель управления SaaS (08.10.2026)

- [saas-admin.html](../saas-admin.html) → [SaasAdminMain.tsx](../src/SaasAdminMain.tsx) → [SaasAdmin.tsx](../src/SaasAdmin.tsx): отдельная точка входа RestControl, реестр компаний, подписки и история выбранной компании. Рабочий dashboard через `index.html` не меняется.
- [SaasAdminForm.tsx](../src/SaasAdminForm.tsx): создание/изменение компании, контакта администратора, Chain/RMS, модулей и параметров подписки. Это регистрационные данные; DNS, аккаунты и подключения автоматически не создаются и не проверяются.
- [saasAdminApi.ts](../src/saasAdminApi.ts): исключительно `/api/saas-admin/auth/*`, `/companies`, `/companies/{id}`, `/companies/{id}/events`; cookie-сессия и CSRF в заголовке `X-CSRF-Token`. PATCH/архивация используют `expected_version`; архив сохраняет серверную историю.
- [saasAdminModel.ts](../src/saasAdminModel.ts), [saasAdmin.css](../src/saasAdmin.css): контракт, нормализация, вспомогательная валидация и изолированные стили. Служебные статусы регистрации отличаются от фактической работоспособности; статус подписки вычисляет сервер.
- Сборка `npm run build -- --mode saas-admin` → `dist-saas-admin/saas-admin.html`; Локальная проверка — только через backend `http://127.0.0.1:8210`, который раздаёт собранный frontend и API с одного origin. Vite dev/preview для полноценной сессии SaaS не поддерживаются: backend проверяет Host/Origin, SaaS API proxy отключён. Адрес отдельного production-сервиса — `https://rc.chaika.team`: API и статические файлы должны обслуживаться с одного origin. Этот код подготовлен к выпуску; успешный деплой подтверждается отдельно.
- [saasAdminModel.test.mjs](../tests/saasAdminModel.test.mjs): пустая регистрация, нормализация и проверки входных данных.

### Проверка соединений iiko в SaaS

- [SaasAdminConnection.tsx](../src/SaasAdminConnection.tsx): логин/пароль Chain и каждого RMS в редакторе, ручная проверка черновика, сохранённый статус с временем в карточке компании и повторная проверка сохранённого подключения.
- `connection_credentials` — write-only часть POST/PATCH компании (`chain` или UUID RMS → логин и необязательный пароль). Пустой пароль означает сохранить существующий только при прежнем адресе/логине; для нового или изменённого подключения нужен пароль. Пароль не возвращается API и не записывается в браузерное хранилище.
- GET `/companies/{id}/connections` возвращает адрес, логин, признак сохранённого пароля и результат проверки. POST `/connections/test` проверяет черновик; POST `/companies/{id}/connections/{connection_id}/test` — сохранённое подключение с `expected_version`. Возвращённая версия обновляет карточку перед последующим редактированием.
- Проверка запускается только кнопкой, подтверждает соединение/авторизацию, не гарантирует доступ к модулям. Изменение адреса/логина/пароля отменяет проверку и её старый результат. Во время проверки сохранение блокируется. После сохранения черновика серверный статус подключения снова «Не проверено» до отдельной проверки карточки.

### Доступ администратора компании (08.10.2026)

- [SaasAdminAccess.tsx](../src/SaasAdminAccess.tsx): отдельная секция карточки «Доступ администратора». GET `/companies/{id}/admin-access`, явный POST создания по сохранённому контакту, POST `/reset` с подтверждением завершения прежних сеансов. Обе записи используют `expected_version`, новая версия обновляет карточку/историю; сохранение контакта само по себе аккаунт не создаёт.
- [SaasCompanyModuleSettings.tsx](../src/SaasCompanyModuleSettings.tsx): настройки собственного продавца, Telegram-бота и ИИ в карточке компании. Owner-only GET/PATCH `/companies/{id}/module-settings`, оптимистичная версия; секреты вводятся для замены, пустое поле сохраняет прежний секрет, отдельная команда удаляет его. Ключи не возвращаются и не сохраняются браузером; смена провайдера удаляет старый ключ. Сохранение требует повторной проверки запуска компании.
- Временный пароль возвращается только после создания/сброса, показывается в закрываемом диалоге вместе с логином, ссылкой входа и копированием. Он хранится только в состоянии компонента; закрытие диалога, смена компании и выход уничтожают это состояние. В браузерные хранилища пароль не записывается. Срок 72 часа, при первом входе обязательна смена.
- [SaasAdminMain.tsx](../src/SaasAdminMain.tsx) выбирает отдельный [SaasTenant.tsx](../src/SaasTenant.tsx) для `/tenant/{slug}`. Ссылка владельца открывает вход в новой вкладке на текущем origin сервиса; зарегистрированный удалённый домен не считается готовым tenant-сервисом.
- [saasTenantApi.ts](../src/saasTenantApi.ts): только `/api/saas-tenant/{slug}/auth/{login,me,password,logout}` и `/workspace`, свой CSRF и отдельная серверная cookie. API владельца для tenant-входа не вызывается. `must_change_password` допускает только смену пароля или выход; постоянный пароль от 8 символов, с подтверждением. Workspace получает только имя/идентификатор своей компании и выбранные модули, показывает ожидающее подключение данных. Production dashboard и учебные бизнес-данные не подключаются.
- [saasTenant.test.mjs](../tests/saasTenant.test.mjs): границы маршрута, пароль, отдельные slug/CSRF, сохранение запрета обязательной смены. Проверки: `npm test`, `npm run build -- --mode saas-admin`; серверная изоляция и реальные cookie проверяются отдельно в backend.
- Восстановление после потерянного ответа создания/сброса: `loadAdminAccessSnapshot` читает метаданные доступа и при расхождении версии — полную актуальную компанию. Повторная запись автоматически не выполняется; следующий сброс требует отдельного подтверждения. Пока версии доступа и карточки не совпадают, создание/сброс блокируются. Это также обновляет slug, контакт и статус после параллельного редактирования.
- Tenant CSRF обновляется только последним начатым запросом сессии; запоздавший `/auth/me` не подменяет токен после смены пароля. Logout с истёкшей сессией (401) очищает состояние входа и CSRF. Регрессии проверяются в тестах потерянного ответа, движущейся версии, запоздавшего me и истёкшего logout.

- Production SaaS: адрес входа компании формируется из текущего `window.location.origin` и `/tenant/{slug}`, поэтому локальная проверка и `https://rc.chaika.team` используют одну сборку. Все запросы остаются относительными `/api/saas-admin/*` и `/api/saas-tenant/{slug}/*`; API зарегистрированных доменов компаний не вызывается. Workspace возвращает `mode: "local" | "production"`, `business_modules_ready: false` и прежние `company`/`admin`. Значение production подтверждает среду сервиса, но не готовность аналитики, документов или других бизнес-модулей: интерфейс сохраняет состояние ожидающего подключения.

### Домен компании и единая учётная запись (08.10.2026, локальная подготовка)

- `SaasAdminMain.tsx` сначала один раз получает относительный `GET /api/saas-context`: `{surface: "platform" | "tenant", company: null | {id, slug, name}}`. Компания определяется сервером по проверенному Host и реестру, не по произвольному slug браузера. Ошибка или некорректный ответ закрывают вход без перехода в owner-panel.
- На служебном origin `surface=platform` сохраняются панель владельца и `/tenant/{slug}`. На клиентском origin `surface=tenant` корень и путь своей компании открывают `SaasTenant`; чужие slug и служебные пути закрыты. Сервер дополнительно проверяет домен/компанию каждого запроса. Опубликованный обычный dashboard не является этим tenant-входом; его API `xx.chaika.team` сюда не подключается.
- `SaasTenant.tsx` показывает имя компании из context до входа, email служит логином единой учётной записи. `saasTenantApi.ts` сохраняет относительные запросы, отдельную cookie-сессию компании, CSRF и обязательную смену временного пароля. Проверка Supabase Auth выполняется backend; ключи и пароли не хранятся frontend.
- `SaasAdminAccess.tsx` принимает `existing_account: true, temporary_password: null`: подключение компании к существующей учётной записи показывает инструкцию использовать прежний пароль, без выдуманного временного пароля и срока его действия. Статус `activation_required` означает требуемую активацию. Бизнес-модули остаются ожидающими подключения до отдельного серверного контракта и проверки изоляции данных.
- `tests/saasTenant.test.mjs` проверяет разрешение домена, отказ чужому slug/owner пути, ошибку bootstrap, относительные API и выдачу доступа существующей учётной записи. Изменение frontend не подтверждает настройку DNS/прокси, публикацию или готовность модулей.
- Сброс пароля в карточке доступен только при явном `can_reset_password: true` от backend; отсутствие признака запрещает действие. Пустой пароль выдачи без `existing_account: true` считается ошибкой активации, а не готовым доступом. Перенос клиентского frontend сейчас относится только к `iiko.tdpay.ru`; домен оплаты требует отдельного договора изоляции депозитов.

### Dashboard компании с собственным iiko (08.10.2026)

- `SaasTenant.tsx` после своей сессии и `/workspace` лениво открывает `TenantDashboard.tsx`: тот же `App.tsx`, Mantine theme (`dashboardTheme.ts`), RestaurantPicker, Overview и SalesPage. На домене компании работают `/` и `/sales`; служебный вход сохраняет basename `/tenant/{slug}`. Название компании используется вместо логотипа и в заголовке вкладки; бренд обычного dashboard сохранён.
- `dashboardRuntime.ts` устанавливает адаптер перед монтированием dashboard и удаляет его при выходе. `api.ts` делегирует запросы этому адаптеру; tenant не использует `VITE_API_BASE_URL`, `xx.chaika.team`, обычные `/auth/refresh` или `/auth/logout`. Адаптер `saasTenantApi.ts` допускает только GET `/api/saas-tenant/{slug}/dashboard/{me,overview,sales/daily,sales/dishes}`, сохраняет AbortSignal и обрабатывает потерю сессии/обязательную смену через собственный tenant auth.
- Разделы определяет серверный `/dashboard/me`; tenant дополнительно ограничен overview/sales. `supported_sales_kinds` ограничивает вкладки продаж. Закупочные цены, помощник, профиль, документы, управление, footer бренда и ссылки статуса не показываются; пустые `sales_dates` не создают кнопку фиктивного последнего дня. Неподключённые модули не выполняют запросов; дополнительные рабочие страницы обычного dashboard загружаются лениво.
- `tests/tenantDashboard.test.mjs`: same-origin allowlist, запрет неподключённых маршрутов, AbortSignal, tenant session loss/renew, cleanup/replacement адаптера и reload продаж на клиентском домене. Это проверки frontend; реальные данные/серверная изоляция/публикация проверяются отдельно.

### Общая публикация frontend в Timeweb Apps 254029

- Общий `index.html` → `main.tsx` сначала выбирает поверхность через `sharedDashboardEntry.ts`. Только точные HTTPS origin из build-переменной `VITE_PRIMARY_ORIGINS` открывают прежний Chaika App; localhost допускается лишь в Vite development. Для production сборки требуется `VITE_PRIMARY_ORIGINS=https://dashboard.chaika.team,https://teamchaika-team-front-204d.twc1.net`.
- На остальных HTTPS доменах API использует текущий `window.location.origin` и `/api` через edge-прокси; отдельный `api.<hostname>` не требуется. GET `/api/saas-context` на этом же origin обязан вернуть tenant и собственную компанию. Ошибка, platform-ответ или запрещённый путь закрывают вход без переключения на Chaika API. Список клиентских доменов frontend не хранит: подключение/изоляцию определяет реестр backend.
- Этот же `SaasTenant.tsx` получает явный `apiOrigin`; публичный context, auth, workspace и dashboard обращаются только к нему с `credentials: include`. Клиентский домен обслуживается общей Apps-сборкой, а backend компании — API-поддоменом с TLS и точным credentialed CORS для зарегистрированного frontend origin. Для `rc.chaika.team` отдельный SaasAdmin entry сохраняет относительные same-origin API. Это уточнение заменяет same-origin транспорт tenant из предыдущего раздела только для общей Apps-публикации.
- `tests/tenantDashboard.test.mjs` дополнительно проверяет точное совпадение служебных origin, недопустимые элементы конфигурации, вывод API-поддомена для произвольной новой компании, отказ чужой API-базе, закрытие при ошибке context и все cookie/CSRF запросы к явному API компании. Сборка не подтверждает DNS/TLS/CORS и реальную авторизацию: эти проверки выполняются на опубликованном origin.
- Публичная `.env.production` содержит оба прежних primary origin, поэтому обычный `npm run build` сохраняет служебные dashboard; build environment может явно переопределить список. Ошибка tenant logout передаётся в App и видна в рабочем пространстве, сессия остаётся доступной для повторного выхода. Все ссылки статуса используют права раздела; tenant не получает переходов в неподключённый статус.
- `DataSourceNotice.tsx` в Overview и SalesPage показывает серверные `data_status.observed_at` и `expires_at` как время обновления iiko и срок кеша. Отсутствие этого поля в прежнем dashboard не добавляет уведомления и не меняет представление данных.
- Стили light SaaS из `saasAdmin.css` ограничены собственными `.sa-auth`, `.sa-app` (корень owner shell), `.sa-overlay` и историческим `.sa-tenant-workspace`. Базовые заголовки, controls, таблицы и media-правила не затрагивают общий тёмный App после входа; body margin меняется только при непосредственном SaaS-корне. `tests/saasStyleIsolation.test.mjs` запрещает глобальные SaaS-селекторы и проверяет owner theme root.
- Tenant runtime последовательно отправляет GET overview/sales одной компании, чтобы параллельные текущий обзор и 30-дневный тренд не конкурировали за iiko connection lock. Очередь принадлежит конкретному runtime; auth не ожидает отчётов, отменённые ожидающие запросы не выполняются, ошибка одного отчёта не блокирует следующий. Это локальная очередь браузера; backend остаётся ответственным за кеш и конкуренцию между вкладками.
- Для tenant Overview сначала получает выбранный период; 30-дневный тренд запрашивается лишь после успешного ответа, совпадающего с текущими датами. Ошибка или смена периода не запускают тренд по старому ответу. Обычный dashboard сохраняет параллельную загрузку, совпадение выбранного и трендового периода по-прежнему использует один запрос.

### Подписка и возможности (локальная основа, 08.10.2026)

`SaasEntitlements.tsx` — редактор подписки для служебной карточки компании:
серверный каталог `/api/saas-admin/entitlements/catalog`, выбор именованного плана,
статус, даты/часовой пояс и раскрываемые исключения возможностей с UTC сроком.
Сохраняется через существующий versioned save карточки, без клиентского каталога
или прямой записи в БД. `saasEntitlementsModel.ts` формирует изменения;
`saasAdminModel.ts` сохраняет дополнительные поля при normalizeCompany.
Старые карточки сохраняют legacy до явного выбора плана; новая форма предлагает
analytics. Пять модульных переключателей остаются верхней границей доступа.
`tests/saasEntitlements.test.mjs` проверяет сохранение политики и исключений,
удаление исключения при inherit и отсутствие скрытого перехода legacy.

### Глобальный владелец SaaS (локальная подготовка)

- `platformSso.ts`: target-side state/nonce/PKCE, временный browser proof, очистка fragment до обмена, одноразовый POST своему API. Пароль/JWT/refresh/code в storage не записываются.
- `PlatformSsoAuthorize.tsx` → `/sso/authorize` на центральном origin: подтверждение owner session либо единый вход владельца, авторизация по CSRF, возврат только на server-derived зарегистрированный origin.
- `SaasAdminAccess.tsx`: «Открыть кабинет клиента» запускает вход через frontend клиента. `SaasTenant.tsx`: кнопка центрального входа, обмен callback и постоянный видимый company/owner context + возврат в SaaS. `main.tsx`/`SaasAdminMain.tsx` передают company UUID и platform origin из проверенного context.
- `tests/platformSso.test.mjs`: proof uniqueness, StrictMode single start/exchange, state/nonce/company rejection, own API + credentials, очистка URL. Это локальная проверка; полный business runtime и реальный cross-domain переход проверяются отдельно.

### Полный tenant adapter — локальная интеграция 08.10.2026

Серверный context `full_dashboard_ready` включает полный адаптер в
`saasTenantApi.ts`/`SaasTenant.tsx`; `full_dashboard_available` сохраняет тот же
интерфейс истории после изменения настроек, когда новая готовность ещё не
подтверждена. `setup_available` открывает platform owner только «Управление» и
профиль для первоначальной настройки. Эти значения передают обе точки входа:
`main.tsx` и `SaasAdminMain.tsx`. Без них остаётся ограниченный Overview/Sales.
Полный адаптер направляет существующий `api.ts`
в свой `/api/*`, сохраняет body/AbortSignal, принудительно использует точный API
origin компании, credentials, собственный текущий CSRF для изменений и запрещает
redirect. `dashboardRuntime.ts` закрывает SaaS/чужой tenant/auth namespaces,
неизвестные API roots и обход пути. Сервер обязан независимо проверить те же
границы, сотрудника/склады и купленные возможности.

`TenantDashboard.tsx` подключает тот же App. В полном режиме App использует
разделы/права `/me`, включает существующие профиль/помощник и проверку сессии;
старый ограниченный режим сохраняется. Компания отображается вместо бренда
Чайки, provider/page keys включают компанию и пользователя. Ошибки tenant
транспорта переводятся `api.ts` в прежний ApiError с detail/employee_pending,
чтобы экраны документов/сотрудников сохраняли прежние проверки. Tests:
`tenantFullDashboard.test.mjs`, прежний `tenantDashboard.test.mjs`.

В `SaasAdminForm.tsx` редактор SaasEntitlements встроен в третью вкладку после
модульных переключателей. Новый POST компании требует `plans_v1`/существующий
server plan; прежние записи допускают legacy при изменении. Каталог требует
входа владельца. Наличие UI полного adapter не доказывает готовность серверных
модулей/реальных подключений и не включает production readiness автоматически.

SaaS onboarding status in company card: `SaasProvisioning.tsx` →
`saasAdminApi.ts` → owner GET `companies/{id}/provisioning`, versioned POST
`…/start` / `…/retry`. Shows durable stage progress, safe error, operator-configured
DNS records and explicit terminal readiness; polls while pending/running.

Tenant управление терминалами: `ManagementPage.tsx` содержит проверку сохранённого ключа через `/payment-settings/venues/{uuid}/terminals/{uuid}/validate` без создания платежа. Тестовый/рабочий режим обозначен отдельно; основной терминал не означает подтверждённую готовность реального платежа.

`ManagementPage setupOnly` показывает только свои заведения и терминалы;
`App` ограничивает меню и прямые маршруты, сервер повторяет ограничения независимо.
Постоянный banner глобального владельца учитывается при позиционировании sidebar
и на мобильном экране. Собранный frontend проверяется в
`tests/browser/tenantDashboard.smoke.mjs`; запуск и границы синтетической проверки
описаны в `tests/browser/README.md`.

### Доступный рабочий кабинет и готовность отдельных возможностей (09.10.2026)

`working_dashboard_available` в проверенном context и authenticated `/workspace`
включает общий App после готовности основного runtime, не ожидая всех необязательных
интеграций. `full_dashboard_ready` продолжает означать полную проверку; прежний
`full_dashboard_available` сохраняет историю. Обе точки входа передают новый контракт
в `SaasTenant.tsx`; authenticated snapshot имеет приоритет. До готовности рабочего
runtime первоначальная настройка остаётся отдельным режимом владельца.

`feature_readiness` → `tenantFeatureReadiness.ts`: меню пересекает назначенные
разделы и готовность чтения, помощник требует свой ready read/write. Отсутствующий
признак конкретной возможности закрывает её; отсутствие всей карты сохраняет
совместимость со старым контрактом, но новый working режим использует пустую карту
и закрывает неизвестные возможности. `saasTenantApi.ts` проверяет feature.write
перед изменением, обновляет карту после `/me`; согласование/отправка и создание
контрагента требуют также своих возможностей. Сервер сохраняет независимую
проверку подписки, сотрудников/складов и текущих прав записи. Tests:
`tenantFeatureReadiness.test.mjs`, `tenantFullDashboard.test.mjs`.

Исторический binding с `full_dashboard_available=true`, но ещё не подтверждённым
`working_dashboard_available` сохраняет прежние читаемые разделы через
`preserveHistoryReads`; центральный adapter запрещает все новые изменения, даже
при отсутствии карты. Помощник в таком режиме не запускается.

В рабочем режиме владелец сервиса сохраняет доступ к первоначальной настройке
при `setup_available`, даже пока проверки управления отсутствуют. Только
подтверждённый `session.actor.kind=platform_owner` включает исключение: меню
управления открывает ограниченные заведения/терминалы, центральный adapter
разрешает лишь точные маршруты прежнего `setup_route`. Обычный сотрудник этого
исключения не получает. POST аналитических запросов (`discount-details`,
`indicators/query`, `indicators/metric/*`, `indicators/options/*`) использует
готовность чтения, включая исторический режим, по правилу gateway `history_request`.

Внутри управления готовность `management.users.read` проверяется отдельно от
`management.settings.read`: настройки не открывают вкладки пользователей и прав.
Ограниченный `ManagementPage setupOnly` запрашивает только заведения/терминалы,
не вызывает неподключённый каталог пользователей; смена режима сбрасывает вкладку.

### Интеграции руководителя компании (09.10.2026, локальная подготовка)

- `ManagementPage.tsx` → `CompanyIntegrations.tsx`: собственный Telegram-бот и ИИ-помощник во вкладке «Интеграции». Показывается только в tenant dashboard при серверном `GET /me.can_manage_integrations === true`; обычные права управления сотрудниками не дают доступ. Настройки доступны отдельно даже при недоступности других данных управления.
- `saasTenantApi.ts` / `DashboardRuntime` отправляют GET/POST `/api/saas-tenant/{slug}/integrations` с tenant cookie и собственным CSRF, независимо от готовности бизнес-модулей. Команда содержит `expected_version` и `expected_revision`; реквизиты продавца отсутствуют.
- `companyIntegrationsModel.ts`: пустые секреты не отправляются, удаление задаётся явно; хранящиеся ключи показаны только маской/признаком наличия. ID агента передаётся только для Timeweb. Секреты живут в состоянии формы и очищаются после успешного сохранения/закрытия; ошибка записи сохраняет введённый секрет для исправления. Статус применения обновляется автоматически отдельно от черновика формы и не подменяет несохранённые поля; ответ другой версии не применяется. Сохранение запускает автоматическое применение сервером; публикация и фактическая работа внешних сервисов проверяются отдельно.
- `tests/companyIntegrations.test.mjs`: строгая capability, границы self-service, сохранение/удаление секретов, версии и tenant CSRF при незавершённой готовности модулей.

### Отдельный гостевой домен и короткие ссылки (09.10.2026)

- `main.tsx` → `sharedDashboardEntry.ts` определяет компанию публичным `GET /api/saas-context` на текущем `window.location.origin` без cookies и Referer. Контекст `surface: payment` принимается только при совпадении серверного `payment_origin` с текущим адресом; `api_origin` должен точно совпасть с текущим платёжным origin; все гостевые запросы остаются на нём. Оба entrypoint (`main.tsx` и `SaasAdminMain.tsx`) применяют те же проверки и открывают гостевой компонент. В SaaS entrypoint прямые гостевой и recovery-компоненты получают собственный `MantineProvider` с dashboard theme/styles; рабочий кабинет сохраняет provider внутри `TenantDashboard`. На такой поверхности открываются исключительно валидные гостевые ссылки; вход, восстановление пароля и рабочие маршруты закрыты.
- `tenantGuestPayment.ts` / `TenantGuestDeposit.tsx` поддерживают `/d/<32 символа base64url>` и прежний `/deposit/<UUID>?token=...`. Короткий адрес обращается напрямую к GET `/api/guest-links/{code}` или POST `/{prepare,reconcile}` с `request_id`; исходный токен не возвращается в браузер. Все гостевые запросы используют `credentials: omit` и `referrerPolicy: no-referrer`. Просмотр и проверка состояния не создают оплату.
- При отказе подготовки гостю показывается ошибка создания, а не истечение ссылки. Явная повторная подготовка разрешена только для неоплаченного `pending` депозита с `failed` + `creation_rejected`/`terminal_merchant_mismatch`, без URL/QR; действие повторно проверяет последний снимок. Сетевой сбой сохраняет UUID запроса; новый UUID появляется лишь после ответа самого `prepare` с подтверждённым отказом, а не после GET/reconcile. `unknown`, `creating`, `pending`, `paid` и истёкшая попытка не запускают создание автоматически. Для несовпадения продавца гостевой текст сообщает о настройке терминала без его идентификаторов. В управлении терминалами поле merchant ID поясняет формат QR Manager и проверку по ключу при пустом значении.
- `DepositsPage.tsx` / `CreateDeposit.tsx` используют серверные `guest_url` и `guest_origin`: ссылка на отдельном домене допустима только при точном совпадении origin, корректном гостевом маршруте и отсутствии fragment. Старые ссылки на домене кабинета сохраняются. Произвольный домен или отсутствие серверного подтверждения закрывают ссылку.
- Проверки: `tests/tenantGuestPayment.test.mjs` проверяет границы короткого кода, разрешённый origin, запросы без cookies/Referer и запрет dashboard/auth на платёжной поверхности. Настройка DNS/TLS и публикация проверяются отдельно.
- `CompanyIntegrations.tsx` → `CompanyPaymentDomain.tsx`: руководитель/owner сохраняет свой домен отдельно через GET/POST `/api/saas-tenant/{slug}/payment-domain` с `expected_version` и отдельным `expected_revision`. Ответ `domain`, `status`, `payment_origin` различает «Не настроен», «Ожидает подключения» и «Подключён»; frontend сам не активирует домен. Изменение домена требует обновить интеграции перед последующим сохранением Telegram/ИИ, несохранённый черновик не перезаписывается.

Подбор товаров в документах (09.10.2026, локальная подготовка): `useProductSearch.ts` / `productSearchModel.ts` сохраняют серверные fuzzy-результаты для перемещений, списаний, прихода и реализации; отменяют старые запросы, отображают реальные артикул/единицу. Контракт и проверки — [documents.md](CODEMAPS/documents.md#общий-подбор-товаров-09102026-локальная-подготовка).

### Первоначальный запуск и права (10.10.2026, локальная проверка)

`SaasTenant.tsx` берёт режим первоначальной настройки из authenticated workspace
с приоритетом над публичным context и передаёт `runtimePending` через
`TenantDashboard.tsx` в `App.tsx`. Пустое меню различает незавершённый запуск,
непроверенные назначенные разделы и отсутствие назначенных прав. В setupOnly
существующее исключение `ownerSetupAvailable` открывает только ограниченное
управление владельцу с подтверждённым `actor.kind=platform_owner`; готовность
бизнес-разделов, права сотрудника/складов и серверные проверки сохраняются.
Browser smoke покрывает setup owner с `can_manage=false`, пустые реальные права
и переход назначенного раздела от отсутствующей readiness к готовому чтению.

Настройки операций (16.10.2026): `ManagementPage` открывает «Синхронизация и склады» в полном управлении. Каталоги и сохранённые настройки приходят с сервера; конфликт revision 409 сохраняет черновик и требует явного обновления. `DocumentOptions.create_stores/create_recipients` ограничивают создание и копии вместе с прежними grants, явный пустой каталог запрещает новые документы; отсутствие поля сохраняет старый контракт. Редактирование и история используют исходные stores/recipients. Проверки: `tests/operationSettings.test.mjs`.

### Поддержка и безопасные ошибки (16.10.2026, локальная подготовка)

- `Support.tsx` в authenticated `App` добавляет «Сообщить о проблеме» в основной dashboard и tenant (включая ограниченный/setup режим). `SaasTenant` также монтирует поддержку в authenticated ожидании/ошибке загрузки workspace через явный tenant client и отдельный light MantineProvider; при активном App дублирования нет; ошибка загрузки tenant `/me` также сохраняет кнопку поддержки. `SaasSupport` использует свой light MantineProvider в отдельном SaaS entrypoint. Краткое описание, явная отправка с UUID для защиты от дублей (после неопределённого результата весь payload и исходный экран заморожены до подтверждения или редактирования), номер и собственные обращения со статусами и пагинацией. `supportModel.ts` ограничивает экраны фиксированными значениями; сбор `error`/`unhandledrejection`/API 5xx передаёт только структурный код, экран, HTTP-статус и UUID `X-Request-ID`, без текста ошибки, URL, query, stack, тел запросов/ответов. Повторы подавляются на минуту; максимум 20 событий за скользящие 10 минут. Ошибки отправки не ломают интерфейс и не собираются повторно.
- Основной `/api/support/{tickets,events}` использует текущую сессию через `api.ts`; tenant `DashboardRuntime.support` отправляет на собственный `/api/saas-tenant/{slug}/support/*` с tenant cookie/CSRF независимо от readiness бизнес-модулей. Клиент не передаёт company/user и не запрашивает общую выдачу. Гостевая оплата и восстановление не монтируют компонент поддержки.
- `SaasAdmin.tsx` → `SaasSupport.tsx` → `saasAdminApi.ts`: отдельная вкладка «Поддержка», обращения и технические ошибки, фильтр компании (поиск по реестру) и статуса, пагинация, детали/структурный контекст, история и явная смена статуса с `expected_revision`. Конфликт 409 требует открыть свежие детали. API `/api/saas-admin/support/{tickets,events}`, POST `/tickets/{id}/status`; сервер определяет scope и права.
- `tests/support.test.mjs` проверяет закрытый список экранов, отсутствие секретных полей, дедупликацию/лимиты и изолированный tenant транспорт с CSRF. Реальная доставка и доступы проверяются с backend отдельно.

### Архив заведений (19.10.2026, локальная подготовка)

`ManagementPage.tsx` → `VenueArchive.tsx` / `venueArchiveModel.ts`: вкладка «Заведения», GET/POST `/management/venue-archives` с отдельной revision; архив независимо от синхронизации, прав и платёжных заведений/терминалов. После сохранения перечитывается `/me`. Конфликт 409 оставляет черновик и требует обновления. «Обзор», «Показатели» и «Продажи» по умолчанию скрывают заведения с признаком `/me.departments[].archived`. Переключатель «Показать архивные» возвращает их в выбор для просмотра истории. «Продажи» за текущий день учитывают настройку синхронизации видимых заведений. Tenant dashboard использует тот же App. Проверки области и запросов находятся в `tests/venueArchive.test.mjs` и `tests/browser/salesScope.mjs`.

Переходы из обзора в продажи (KPI, график периода, список ресторанов, блюда и уведомления) фиксируют UUID эффективной выборки перед навигацией: `Workspace.preserveDepartmentScope` / `drilldownDepartments`. Неявная вся сеть не расширяется архивом на странице продаж. Пустая область «Показателей» приостанавливает запросы и сохраняет период/фильтры компонента.

В обзоре `Workspace.query()` включает эффективные UUID для графика, закупочных цен и `PriceDetails`. В основном Dashboard с `warehouse_purchases_enabled: true` страница закупочных цен по умолчанию показывает закупки по складам выбранных заведений. Сравнение по всей доступной сети открывается отдельным фильтром. Кабинеты компаний и сборки с прежним API сохраняют сетевой режим.
