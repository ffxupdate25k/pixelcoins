# Pixel Coins

Telegram Mini App + Node.js/Express backend.

## Deploy
1. Upload the ZIP contents to your Node.js host.
2. Set `BOT_TOKEN`, `DATABASE_URL`, `PUBLIC_URL`, and `WEBHOOK_SECRET` (plus payment provider credentials required by `srv-payments.js`).
3. Run `npm install` then `npm start`.
4. Keep the bot as an administrator in every required Telegram channel used for task auto-verification.

The server creates/updates the PostgreSQL schema and default settings on startup. Admin settings are editable from the in-app Admin Panel.

## Recent update
- Added a lightweight animated page-switch loader.
- Changed bottom navigation to five items: Mine, Friends, Ads, Tasks, Cash. Ads is the highlighted red center action; Shop is promoted from Mine and remains a separate page.
- Rebuilt Shop cards with custom product artwork and clear mining-yield descriptions.
- Added a bounded in-house NOTCOIN display-rate simulator. The rate stays within the admin-configured `not_price_min` and `not_price_max` values (defaults $0.000210–$0.000294 per NOT) and moves at randomized 15–45 minute intervals. It is a simulated platform rate, not a live exchange quote.
- Added configurable dashboard announcement popup, developer credit link, withdrawal open/close control, min/max withdrawal settings, payout-channel/user notification template, and custom Telegram HTML/emoji support in the `/start` message.
- Added image + caption + inline URL-button broadcast support.
- Added clickable recent withdrawal history entries.
- Preserved the light-blue visual theme and slow water/coin ambience.

## Important checks before production
- Test Telegram webhook delivery and bot permissions.
- Test payment-provider deposit and payout flows with test credentials first.
- Confirm the configured withdrawal wallet network/address validation matches the provider you use.
- The in-house NOTCOIN price is intentionally simulated. Set min/max in Admin Panel → Settings; it does not fetch an exchange market price.
