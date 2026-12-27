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
