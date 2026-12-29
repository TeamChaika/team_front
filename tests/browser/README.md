# Проверка собранного кабинета компании

```sh
npm run build
BROWSER_CHANNEL=chrome node tests/browser/tenantDashboard.smoke.mjs
BROWSER_CHANNEL=chrome node tests/browser/dashboardInsights.mjs
BROWSER_CHANNEL=chrome node tests/browser/timewebSettings.mjs
BROWSER_CHANNEL=chrome node tests/browser/warehousePrices.mjs
BROWSER_CHANNEL=chrome node tests/browser/purchaseDigest.mjs
BROWSER_CHANNEL=chrome node tests/browser/profitLoss.mjs
```

Нужен доступный пакет `playwright` и установленный Chrome. При необходимости
укажите абсолютный путь к пакету через `PLAYWRIGHT_MODULE`. Без
`BROWSER_CHANNEL` используется Chromium, установленный Playwright.

`dashboardInsights.mjs` проверяет основной Dashboard на синтетических данных. Сценарий охватывает сравнение с прошлым годом в карточках и графике, отсутствие фактической выручки, разные права по складам, переходы к планам и настройкам оповещений, незагруженный день в ABC/XYZ и выгрузку Excel. Любой запрос на изменение данных блокируется.

`warehousePrices.mjs` проверяет в основном Dashboard сравнение с предыдущей поставкой на тот же склад, цену остатка, остаток в 09:00 МСК, обновление открытой страницы после задержки снимка, выбор более ранней накладной и мобильный экран. `tenantDashboard.smoke.mjs` проверяет сохранение прежнего режима для кабинета компании.

`purchaseDigest.mjs` проверяет вкладку рассылки в основной сборке: выбор канала по ссылке на сообщение, включение, отключение, конфликт версий и доступность по признаку из `/me`.

`timewebSettings.mjs` проверяет доступ владельца, сохранение ключа и ID по отдельности, конфликт версий и мобильную форму. Все запросы перехватываются.

`profitLoss.mjs` проверяет роли владельца, бухгалтерии и менеджера, мобильную форму, повтор после потери ответа, правку, аннулирование и историю расходов.

Проверка читает production-файлы `dist`; `DASHBOARD_DIST` меняет этот путь.
Для SaaS entrypoint используйте `DASHBOARD_DIST=dist-saas-admin` и
`DASHBOARD_HTML=saas-admin.html` после сборки `npm run build -- --mode saas-admin`.
Тот же сценарий проверяет восстановление и гостевую оплату, включая отсутствие
ошибок провайдера компонентов и запрет восстановления на платёжной поверхности.

Снимки сохраняются в `/tmp/restcontrol-browser`; `BROWSER_ARTIFACTS` меняет каталог.

Все компании, аккаунты, домены и ответы API синтетические. Неожиданные запросы
блокируются, реальная сеть, авторизация, Telegram, iiko и деньги не используются.
Проверяются полный dashboard, собственный бренд, глобальный владелец, сохранённая
доступность истории, мобильный экран, режим первичной настройки терминалов и
восстановление пароля. Доступность реальных модулей проверяется отдельно.
