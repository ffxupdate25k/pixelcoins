# Pixel Coins

Telegram Mini App and bot backend. Deploy with Node.js 18+ and PostgreSQL.

## Environment

- `BOT_TOKEN` — Telegram bot token
- `DATABASE_URL` — PostgreSQL connection string
- `PUBLIC_URL` — public HTTPS app URL (or Render's `RENDER_EXTERNAL_URL`)
- `ADMIN_IDS` — comma-separated Telegram numeric IDs allowed into the admin panel
- `PORT` — optional, defaults to 3000

Install dependencies with `npm install`, then start with `npm start`. Database migrations run automatically at startup.

## Recent upgrades

- Premium light-blue UI, glossy custom SVG icon tiles, smoother page transitions, animated mining rig, and slow NOTCOIN tokens drifting over animated water waves.
- Live NOTCOIN/USDT and TON pricing with Binance GRAM/USDT and NOT/USDT pairs first, with CoinGecko fallback. The app pauses conversions and task checkout if both price feeds are unavailable; it does not invent a price.
- ENERGY converts to NOTCOIN. NOTCOIN balance is separate and withdrawals deduct that balance.
- User-created tasks collect 0.003 GRAM per requested user (minimum 50). The live GRAM-to-NOTCOIN estimate is locked into the task at checkout and displayed as a per-user NOTCOIN reward.
- Task setup is a separate two-step screen: name/link, then description/users/type. Supported types: Telegram auto-verification, countdown, and screenshot submission for admin review.
- Admin can search users by Telegram ID, username, or name; adjust ENERGY, Pixel Coins, and NOTCOIN; ban/unban; review screenshot submissions; and manage settings.
- Admin Settings includes the bot welcome message, sent every time a user sends `/start`.

## Important setup notes

- For Telegram auto-verification, make the bot an administrator in the public channel/group being used for the task. Telegram's `getChatMember` verification requires the bot to have permission to inspect membership reliably.
- Configure the PTExchange key and payout settings in the Admin Panel before enabling real deposits or automatic withdrawals.
- Binance and CoinGecko are third-party market feeds. If both are unavailable, live conversion and task checkout are paused for safety.
- Test deposits, screenshot review, conversion, and withdrawals with small/test amounts before enabling production payouts.
