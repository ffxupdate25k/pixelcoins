# NOTCOIN Rewards

Telegram Mini App + Node.js/Express backend. The former mining interface has been converted into a NOTCOIN rewards app.

## Rewards
- Each successfully referred new user earns the inviter **100 NOTCOIN** once.
- Each completed ad earns **5 NOTCOIN** by default.
- Completed tasks pay their configured NOTCOIN reward; tasks without a specific reward use the admin-configured default (5 NOTCOIN).
- NOTCOIN is credited directly to the in-app wallet. There is no mining or ENERGY conversion flow in the user interface.

## Deploy
1. Upload the ZIP contents to your Node.js host.
2. Set `BOT_TOKEN`, `DATABASE_URL`, `PUBLIC_URL`, and `WEBHOOK_SECRET` (plus payment provider credentials required by `srv-payments.js`).
3. Run `npm install` then `npm start`.
4. Keep the bot as an administrator in every required Telegram channel used for task auto-verification.

The server creates/updates the PostgreSQL schema and default settings on startup. Referral rewards are recorded once per referred account. Admin can adjust referral, ad and task rewards from Admin Panel → Settings.

## Design
The interface uses a Notcoin-inspired black, warm-yellow and cream palette, sharper cards and controls, and an animated bouncing NOT token emblem.

## Important checks before production
- Test Telegram webhook delivery and bot permissions.
- Test payment-provider deposit and payout flows with test credentials first.
- Confirm the configured withdrawal wallet network/address validation matches the provider you use.


## Custom NOT rate

The app uses an admin-controlled NOT/USD rate stored in the database. The default limits are $0.000210 (low) and $0.000292 (high), with a starting rate of $0.000251. Admins can update the current rate from Admin → Settings; the server rejects values outside the configured limits. Rate snapshots are stored in `not_rate_history` and used to render the in-app chart. No Binance or CoinGecko API access is required.
