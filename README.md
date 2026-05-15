# 🛍️ CrownStore AutoBuy Discord Bot

## Files
- `bot.js` — Main Discord bot + Express API
- `dashboard.html` — Admin dashboard (open in browser)
- `package.json` — Dependencies
- `config.json` — Auto-generated on first run
- `products.json` — Auto-generated on first run

---

## ⚙️ Setup (Step by Step)

### 1. Install Node.js
Download from https://nodejs.org (v18+)

### 2. Install dependencies
```bash
npm install
```

### 3. Create Discord Bot
- Go to https://discord.com/developers/applications
- New Application → Bot → Copy Token
- Enable: MESSAGE CONTENT INTENT, SERVER MEMBERS INTENT
- Invite bot with: `applications.commands` + `bot` permissions (Administrator recommended)

### 4. Edit config.json (auto-created on first run)
```json
{
  "token": "YOUR_BOT_TOKEN_HERE",
  "guildId": "YOUR_SERVER_ID",
  "ticketCategoryId": "CATEGORY_ID_FOR_TICKETS",
  "ltcAddress": "YOUR_LTC_WALLET_ADDRESS",
  "adminRoleId": "",
  "logChannelId": "CHANNEL_ID_FOR_LOGS",
  "dashboardPort": 3000,
  "dashboardPassword": "admin123"
}
```

### 5. Run the bot
```bash
node bot.js
```

### 6. Open Dashboard
Open `dashboard.html` in your browser.
Default password: `admin123`

---

## 🤖 Bot Commands

| Command | Description |
|---------|-------------|
| `/autobuy` | Opens the shop panel (anyone can use) |
| `/addproduct` | Add a product (Admin only) |
| `/products` | List all products (Admin only) |
| `/setltc <address>` | Update LTC wallet address (Admin only) |

---

## 💳 How Payment Works

1. User runs `/autobuy` → Shop panel appears
2. User clicks **🎫 Open a Ticket** → Private ticket channel created
3. User selects product from dropdown menu
4. User enters quantity → Bot calculates total in USD + LTC
5. Bot shows payment details (LTC amount + your LTC address)
6. User sends LTC → Bot auto-detects payment via BlockCypher API
7. Bot pings user in ticket: "✅ Payment Confirmed!"
8. Stock auto-decreases

---

## 📊 Dashboard Features
- View all products + stock levels
- Add / Edit / Delete products
- Quick stock update (inline)
- Set LTC wallet address
- Set Discord channel IDs
- Change dashboard password

---

## 🔧 Notes
- Payment polling: Every 60 seconds, for 30 minutes max
- Uses BlockCypher free API for LTC transaction detection
- LTC price from CoinGecko API (real-time)
- All data stored in local JSON files
