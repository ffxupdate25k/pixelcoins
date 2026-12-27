# Pixel Coins
Flat folder: `srv-*` = server, `web-*` = Mini App (only these are public).

## Run
1. Create a Postgres database and a bot in @BotFather.
2. Add the variables from `.env.example` on your host.
3. `npm install && npm start` (Node 18+). The webhook and menu button are set from PUBLIC_URL.
4. Open the app, then Admin panel > channels. Make the bot an admin in each channel.

## Admin panel setup
- settings: PTExchange key, payouts (1 on / 0 off), symbol, limits, rewards.
- ads: save Monetag zone ID and Adsgram block ID; copy each reward link into that network's dashboard.
- A new network needs a script defining `window.showAd_<name>(placement, userId)`.
- channels: add them and make the bot an admin in each.

## Before turning payouts on
- Keep payouts enabled at 0. Create one small deposit and check the reply fields in `srv-payments.js`.
- Ask PTExchange whether /pay/jetton supports NOT, then test one small payout.
- Payouts with an unclear result go to "review". Check the wallet before marking paid or refunding.
- Check the live price (CoinGecko) and chart (Binance) load from your host.
- Task visits cannot be verified; a user gets credit 10 seconds after tapping Go.


## Updated Pixel Coins flows
- Bot `/start` replies on every invocation using the **Start message** setting in Admin Panel → Settings.
- User-created tasks require at least 50 users. The creator pays `click_price` GRAM per user (default `0.003` GRAM).
- At order creation, the server snapshots the live TON/NOTCOIN market ratio and calculates a fixed NOTCOIN reward **per completing user**. The total pool is not shown as the user reward.
- Task completion credits the user's NOTCOIN balance.
- Users convert ENERGY to NOTCOIN at the live market-derived rate, then withdraw NOTCOIN to a TON wallet.
- Database startup applies additive migrations for the NOTCOIN balance, task reward fields, order reward snapshots, and withdrawal refunds.
