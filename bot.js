// CrownStore AutoBuy Bot v3.0
const {
  Client, GatewayIntentBits, Partials, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
  PermissionFlagsBits, ChannelType, InteractionType
} = require("discord.js");

const fs   = require("fs");
const path = require("path");
const express = require("express");
const cors    = require("cors");
const axios   = require("axios");

const PREFIX = "$";

const E = {
  crown:    "<a:crownn:1504647932417146890>",
  ltc:      "<a:ltc:1504647979980554311>",
  lightning:"<a:lightningg:1504648963066957968>",
  like:     "<:Like:1504655128198905957>",
  noo:      "<:NO:1504655345509732422>",
  arrow:    "<:Arrow:1504655450984153190>",
  dollar:   "<:dollars:1504655643053658255>",
  stock:    "<:stock:1504655822091980851>",
  gift:     "<:giftbox:1504655933752741989>",
  heart:    "<a:hearts1:1504656020771704892>",
  notif:    "<a:notify:1504656143119548468>",
  send:     "<:Send:1504656230453350550>",
  lock:     "<:lock:1504656328495468636>",
  link:     "<:link:1504656484011741246>",
  sparkle:  "<a:sparkle:1504656599224942682>",
  globe:    "<:globe:1504656712941047808>",
  dot:      "<a:dot_dot:1504656816838148187>",
  tix:      "<:Tix:1504656965022781561>",
};

const CONFIG_FILE   = "./config.json";
const PRODUCTS_FILE = "./products.json";
const ORDERS_FILE   = "./orders.json";

function loadConfig() {
  if (!fs.existsSync(CONFIG_FILE)) {
    const def = { token:"YOUR_BOT_TOKEN", guildId:"YOUR_GUILD_ID", ticketCategoryId:"", ltcAddress:"YOUR_LTC_ADDRESS", adminRoleId:"", logChannelId:"", dashboardPort:3000, dashboardPassword:"admin123", storeOpen:true };
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(def, null, 2));
    return def;
  }
  return JSON.parse(fs.readFileSync(CONFIG_FILE));
}
function saveConfig(c)   { fs.writeFileSync(CONFIG_FILE,   JSON.stringify(c, null, 2)); }
function loadProducts()  { if (!fs.existsSync(PRODUCTS_FILE)) { fs.writeFileSync(PRODUCTS_FILE, "[]"); return []; } return JSON.parse(fs.readFileSync(PRODUCTS_FILE)); }
function saveProducts(p) { fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(p, null, 2)); }
function loadOrders()    { if (!fs.existsSync(ORDERS_FILE))   { fs.writeFileSync(ORDERS_FILE, "[]");   return []; } return JSON.parse(fs.readFileSync(ORDERS_FILE)); }
function saveOrders(o)   { fs.writeFileSync(ORDERS_FILE,   JSON.stringify(o, null, 2)); }

let config   = loadConfig();
let products = loadProducts();
let orders   = loadOrders();
const ticketData = {};

async function getLTCPrice() {
  try { const r = await axios.get("https://api.coingecko.com/api/v3/simple/price?ids=litecoin&vs_currencies=usd"); return r.data.litecoin.usd; } catch { return null; }
}

async function checkLTCPayment(address, expectedAmount, sinceTimestamp) {
  try {
    const r = await axios.get(`https://api.blockcypher.com/v1/ltc/main/addrs/${address}/full?limit=10`);
    for (const tx of (r.data.txs || [])) {
      if (new Date(tx.received).getTime() < sinceTimestamp) continue;
      let recv = 0;
      for (const out of tx.outputs) { if (out.addresses && out.addresses.includes(address)) recv += out.value; }
      if (recv / 1e8 >= expectedAmount * 0.99) return { found: true, txHash: tx.hash, amount: recv / 1e8 };
    }
    return { found: false };
  } catch { return { found: false }; }
}

async function deliverItem(channel, userId, product, quantity) {
  const lines = [];
  if (product.unlimited) {
    for (let i = 0; i < quantity; i++) lines.push(product.stockItems && product.stockItems[0] ? product.stockItems[0] : "Contact admin for delivery.");
  } else {
    for (let i = 0; i < quantity; i++) {
      if (product.stockItems && product.stockItems.length > 0) lines.push(product.stockItems.shift());
      else lines.push("⚠️ Stock depleted — contact admin!");
    }
    saveProducts(products);
  }
  const deliveryText = lines.map((item, i) => `\`${i+1}.\` ${item}`).join("\n");
  const embed = new EmbedBuilder()
    .setTitle(`${E.gift} Your Order — Delivered!`)
    .setDescription(`${E.sparkle} <@${userId}> Here are your items!\n\n${E.dot} **Product:** ${product.name}\n${E.stock} **Qty:** ${quantity}\n\n${E.arrow} **Items:**\n${deliveryText}`)
    .setColor(0x57f287).setFooter({ text: "CrownStore • Keep your items safe!" }).setTimestamp();
  await channel.send({ content: `<@${userId}> ${E.gift} **Delivery ready!**`, embeds: [embed] });
  try {
    const member = await channel.guild.members.fetch(userId);
    const dmEmbed = new EmbedBuilder()
      .setTitle(`${E.gift} CrownStore Order Delivered!`)
      .setDescription(`${E.sparkle} Thank you for shopping at **CrownStore**!\n\n${E.dot} **Product:** ${product.name}\n${E.stock} **Qty:** ${quantity}\n\n${E.arrow} **Your Items:**\n${deliveryText}`)
      .setColor(0x57f287).setFooter({ text: "CrownStore • Keep this safe!" });
    await member.send({ embeds: [dmEmbed] });
  } catch {}
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.DirectMessages],
  partials: [Partials.Channel]
});

client.once("ready", () => { console.log(`✅ CrownStore v3.0 online as ${client.user.tag}`); registerCommands(); });

async function registerCommands() {
  const { REST, Routes } = require("discord.js");
  const rest = new REST({ version: "10" }).setToken(config.token);
  const commands = [
    { name: "autobuy",       description: "Open CrownStore shop panel" },
    { name: "stock",         description: "View live stock" },
    { name: "price",         description: "Check product price", options: [{ name:"product", description:"Product name", type:3, required:true }] },
    { name: "ltcprice",      description: "Current LTC/USD price" },
    { name: "ping",          description: "Bot latency" },
    { name: "storeid",       description: "Store info" },
    { name: "tx",            description: "Check LTC transaction", options: [{ name:"id", description:"TX Hash", type:3, required:true }] },
    { name: "closeticket",   description: "Close your ticket" },
    { name: "myorders",      description: "Your purchase history" },
    { name: "help",          description: "Command list" },
    { name: "setltc",        description: "Set LTC address (Admin)", default_member_permissions: String(PermissionFlagsBits.Administrator), options: [{ name:"address", type:3, description:"LTC address", required:true }] },
    { name: "addproduct",    description: "Add product (Admin)",    default_member_permissions: String(PermissionFlagsBits.Administrator),
      options: [{ name:"name", type:3, description:"Name", required:true }, { name:"price", type:10, description:"Price USD", required:true }, { name:"description", type:3, description:"Description", required:false }, { name:"unlimited", type:5, description:"Unlimited stock?", required:false }] },
    { name: "removeproduct", description: "Remove product (Admin)", default_member_permissions: String(PermissionFlagsBits.Administrator), options: [{ name:"name", type:3, description:"Name", required:true }] },
    { name: "addstock",      description: "Add stock items (Admin)", default_member_permissions: String(PermissionFlagsBits.Administrator),
      options: [{ name:"product", type:3, description:"Product name", required:true }, { name:"items", type:3, description:"Items separated by | (abc|def|ghi)", required:true }] },
    { name: "setstock",      description: "Toggle unlimited mode (Admin)", default_member_permissions: String(PermissionFlagsBits.Administrator),
      options: [{ name:"product", type:3, description:"Product name", required:true }, { name:"unlimited", type:5, description:"true=unlimited false=limited", required:true }] },
    { name: "clearstock",    description: "Clear product stock (Admin)", default_member_permissions: String(PermissionFlagsBits.Administrator), options: [{ name:"product", type:3, description:"Name", required:true }] },
    { name: "products",      description: "All products (Admin)",  default_member_permissions: String(PermissionFlagsBits.Administrator) },
    { name: "orders",        description: "All orders (Admin)",    default_member_permissions: String(PermissionFlagsBits.Administrator) },
    { name: "announce",      description: "Announcement (Admin)",  default_member_permissions: String(PermissionFlagsBits.Administrator), options: [{ name:"message", type:3, description:"Text", required:true }] },
    { name: "storeopen",     description: "Open/close store (Admin)", default_member_permissions: String(PermissionFlagsBits.Administrator),
      options: [{ name:"status", type:3, description:"open or close", required:true, choices:[{ name:"open", value:"open" },{ name:"close", value:"close" }] }] },
    { name: "setlogchannel", description: "Set log channel (Admin)", default_member_permissions: String(PermissionFlagsBits.Administrator), options: [{ name:"channel", type:7, description:"Channel", required:true }] },
    { name: "statsadmin",    description: "Store stats (Admin)",   default_member_permissions: String(PermissionFlagsBits.Administrator) },
  ];
  try { await rest.put(Routes.applicationGuildCommands(client.user.id, config.guildId), { body: commands }); console.log("✅ Commands registered"); }
  catch (e) { console.error("Register error:", e.message); }
}

// PREFIX COMMANDS
client.on("messageCreate", async (message) => {
  if (message.author.bot || !message.content.startsWith(PREFIX)) return;
  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const cmd  = args.shift().toLowerCase();
  try {
    if (cmd === "dealclose") {
      if (!message.channel.name.startsWith("ticket-")) return message.reply(`${E.noo} Only works in tickets!`);
      await message.reply(`${E.arrow} Closing in 5 seconds... ${E.lock}`);
      setTimeout(async () => { delete ticketData[message.channel.id]; await message.channel.delete().catch(() => {}); }, 5000);
      return;
    }
    if (cmd === "stock") {
      const lines = products.map(p => `${E.dot} **${p.name}** — ${E.dollar} $${p.price} | ${E.stock} ${p.unlimited ? "∞" : (p.stockItems ? p.stockItems.length : 0)}`).join("\n") || "No products.";
      const embed = new EmbedBuilder().setTitle(`${E.stock} CrownStore Stock`).setDescription(lines).setColor(0x5865f2);
      return message.reply({ embeds: [embed] });
    }
    if (cmd === "ping")     return message.reply(`${E.lightning} **${client.ws.ping}ms**`);
    if (cmd === "ltcprice") { const p = await getLTCPrice(); return message.reply(p ? `${E.ltc} LTC: **$${p.toFixed(2)}**` : `${E.noo} Fetch failed.`); }
    if (cmd === "myorders") {
      const uo = orders.filter(o => o.userId === message.author.id).slice(-10);
      if (!uo.length) return message.reply(`${E.noo} No orders!`);
      const embed = new EmbedBuilder().setTitle(`${E.gift} Your Orders`)
        .setDescription(uo.map((o,i) => `${E.dot} **${i+1}.** ${o.productName} x${o.quantity} — $${o.amount} — <t:${Math.floor(o.timestamp/1000)}:R>`).join("\n")).setColor(0x5865f2);
      return message.reply({ embeds: [embed] });
    }
    if (cmd === "tx") {
      if (!args[0]) return message.reply(`${E.noo} Usage: \`$tx <txhash>\``);
      try {
        const r = await axios.get(`https://api.blockcypher.com/v1/ltc/main/txs/${args[0]}`);
        const tx = r.data; const amt = tx.outputs.reduce((s,o) => s+o.value, 0)/1e8; const conf = tx.confirmations || 0;
        const embed = new EmbedBuilder().setTitle(`${E.link} TX Info`).setColor(conf >= 1 ? 0x57f287 : 0xfee75c)
          .addFields({ name:`${E.dollar} Amount`, value:`**${amt} LTC**`, inline:true }, { name:`${E.stock} Confirms`, value:`**${conf}**`, inline:true }, { name:`${E.sparkle} Status`, value: conf >= 1 ? `${E.like} CONFIRMED` : `${E.notif} PENDING`, inline:true });
        return message.reply({ embeds: [embed] });
      } catch { return message.reply(`${E.noo} TX not found.`); }
    }
    if (cmd === "help") {
      const embed = new EmbedBuilder().setTitle(`${E.crown} CrownStore Help`)
        .setDescription(`**User**\n${E.dot} \`$dealclose\` — Close ticket\n${E.dot} \`$stock\` — View stock\n${E.dot} \`$ltcprice\` — LTC price\n${E.dot} \`$ping\` — Latency\n${E.dot} \`$tx <hash>\` — Check TX\n${E.dot} \`$myorders\` — My orders\n\nAll slash commands also available via \`/help\``)
        .setColor(0x5865f2).setFooter({ text: `Prefix: ${PREFIX}` });
      return message.reply({ embeds: [embed] });
    }
  } catch (e) { console.error("Prefix error:", e); message.reply(`${E.noo} Error.`).catch(() => {}); }
});

// SLASH + BUTTON + SELECT + MODAL
client.on("interactionCreate", async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      const cmd = interaction.commandName;

      if (cmd === "autobuy") {
        if (!config.storeOpen) return interaction.reply({ content: `${E.lock} Store is currently **closed**!`, ephemeral: true });
        const embed = new EmbedBuilder()
          .setTitle(`${E.crown} CrownStore — AutoBuy`)
          .setDescription(`${E.sparkle} Welcome to **CrownStore**!\n\n${E.arrow} Instant delivery after confirm\n${E.arrow} Auto payment detection\n${E.arrow} Secure private ticket\n\n${E.ltc} Payment via **LTC** only\n${E.lightning} Orders in seconds!\n\n${E.dot} Click **Open Ticket** to shop or **View Stock** first`)
          .setColor(0x5865f2)
          .setImage("https://cdn.discordapp.com/attachments/1504653253151948983/1504653517946884116/image.jpg?ex=69e48b7e&is=69e339fe&hm=f90b2e802e85d9ec9c234d4c7b28ce6eecb8ec309168edddd9414cec269c10c3&")
          .setFooter({ text: "CrownStore AutoBuy v3.0" }).setTimestamp();
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("open_ticket").setLabel("🎫 Open Ticket & Buy").setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId("view_stock_btn").setLabel("📦 View Live Stock").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("store_info_btn").setLabel("ℹ️ Store Info").setStyle(ButtonStyle.Secondary)
        );
        return interaction.reply({ embeds: [embed], components: [row] });
      }

      if (cmd === "stock") {
        if (!products.length) return interaction.reply({ content: `${E.noo} No products yet!`, ephemeral: true });
        const lines = products.map(p => {
          const qty = p.unlimited ? "∞ Unlimited" : (p.stockItems ? p.stockItems.length : 0);
          const ok  = p.unlimited || (p.stockItems && p.stockItems.length > 0);
          return `${ok ? E.like : E.noo} **${p.name}** — ${E.dollar} \`$${p.price}\` | ${E.stock} \`${qty}\`${p.description ? `\n${E.dot} *${p.description}*` : ""}`;
        }).join("\n\n");
        const embed = new EmbedBuilder().setTitle(`${E.stock} CrownStore — Live Stock`).setDescription(lines).setColor(0x5865f2).setTimestamp();
        return interaction.reply({ embeds: [embed] });
      }

      if (cmd === "price") {
        const name = interaction.options.getString("product").toLowerCase();
        const p = products.find(x => x.name.toLowerCase().includes(name));
        if (!p) return interaction.reply({ content: `${E.noo} Not found!`, ephemeral: true });
        await interaction.deferReply();
        const ltcP = await getLTCPrice();
        const ltcEq = ltcP ? (p.price / ltcP).toFixed(6) : "N/A";
        const qty = p.unlimited ? "∞" : (p.stockItems ? p.stockItems.length : 0);
        const embed = new EmbedBuilder().setTitle(`${E.dollar} ${p.name}`).setColor(0x5865f2)
          .addFields({ name:`${E.dollar} USD`, value:`**$${p.price}**`, inline:true }, { name:`${E.ltc} LTC`, value:`**${ltcEq}**`, inline:true }, { name:`${E.stock} Stock`, value:`**${qty}**`, inline:true }, { name:`${E.dot} Info`, value: p.description || "—" });
        return interaction.editReply({ embeds: [embed] });
      }

      if (cmd === "ltcprice") {
        await interaction.deferReply();
        const p = await getLTCPrice();
        if (!p) return interaction.editReply(`${E.noo} Fetch failed.`);
        const embed = new EmbedBuilder().setTitle(`${E.ltc} Litecoin Price`).setDescription(`${E.dollar} **$${p.toFixed(2)} USD**`).setColor(0x5865f2).setTimestamp();
        return interaction.editReply({ embeds: [embed] });
      }

      if (cmd === "ping") {
        const lat = client.ws.ping;
        return interaction.reply({ embeds: [new EmbedBuilder().setTitle("🏓 Pong!").setDescription(`${E.lightning} **${lat}ms**`).setColor(lat<100?0x57f287:lat<200?0xfee75c:0xff0000)] });
      }

      if (cmd === "storeid") {
        const embed = new EmbedBuilder().setTitle(`${E.crown} CrownStore Info`)
          .setDescription(`${E.dot} **Bot:** \`${client.user.id}\`\n${E.globe} **Guild:** \`${interaction.guildId}\`\n${E.stock} **Products:** ${products.length}\n${E.gift} **Orders:** ${orders.length}\n${E.like} **Status:** ${config.storeOpen ? "🟢 Open" : "🔴 Closed"}`)
          .setColor(0x5865f2);
        return interaction.reply({ embeds: [embed] });
      }

      if (cmd === "tx") {
        const txId = interaction.options.getString("id");
        await interaction.deferReply();
        try {
          const r = await axios.get(`https://api.blockcypher.com/v1/ltc/main/txs/${txId}`);
          const tx = r.data; const amt = tx.outputs.reduce((s,o)=>s+o.value,0)/1e8; const conf = tx.confirmations||0;
          const embed = new EmbedBuilder().setTitle(`${E.link} TX Details`).setColor(conf>=1?0x57f287:0xfee75c)
            .addFields({ name:`${E.dollar} Amount`, value:`**${amt} LTC**`, inline:true }, { name:`${E.stock} Confirms`, value:`**${conf}**`, inline:true }, { name:`${E.sparkle} Status`, value: conf>=1?`${E.like} CONFIRMED`:`${E.notif} PENDING`, inline:true }, { name:`${E.link} Hash`, value:`\`${txId}\`` });
          return interaction.editReply({ embeds: [embed] });
        } catch { return interaction.editReply(`${E.noo} TX not found.`); }
      }

      if (cmd === "closeticket") {
        if (!interaction.channel.name.startsWith("ticket-")) return interaction.reply({ content:`${E.noo} Only in tickets!`, ephemeral:true });
        await interaction.reply(`${E.arrow} Closing in 5s...`);
        setTimeout(async () => { delete ticketData[interaction.channel.id]; await interaction.channel.delete().catch(()=>{}); }, 5000);
        return;
      }

      if (cmd === "myorders") {
        const uo = orders.filter(o => o.userId === interaction.user.id).slice(-10);
        if (!uo.length) return interaction.reply({ content:`${E.noo} No orders!`, ephemeral:true });
        const embed = new EmbedBuilder().setTitle(`${E.gift} Your Orders`)
          .setDescription(uo.map((o,i)=>`${E.dot} **${i+1}.** ${o.productName} x${o.quantity} — $${o.amount} — <t:${Math.floor(o.timestamp/1000)}:R>`).join("\n")).setColor(0x5865f2);
        return interaction.reply({ embeds:[embed], ephemeral:true });
      }

      if (cmd === "help") {
        const embed = new EmbedBuilder().setTitle(`${E.crown} CrownStore Commands`)
          .setDescription(`**User**\n${E.dot} \`/autobuy\` — Shop panel\n${E.dot} \`/stock\` — Live stock\n${E.dot} \`/price\` — Product price\n${E.dot} \`/ltcprice\` — LTC rate\n${E.dot} \`/tx\` — Check TX\n${E.dot} \`/ping\` — Latency\n${E.dot} \`/storeid\` — Info\n${E.dot} \`/closeticket\` — Close ticket\n${E.dot} \`/myorders\` — History\n${E.dot} \`$dealclose\` — Close ticket (prefix)\n\n**Admin**\n${E.dot} \`/addproduct\` \`/removeproduct\` \`/addstock\`\n${E.dot} \`/setstock\` \`/clearstock\` \`/storeopen\`\n${E.dot} \`/announce\` \`/orders\` \`/statsadmin\`\n${E.dot} \`/setltc\` \`/setlogchannel\` \`/products\``)
          .setColor(0x5865f2).setFooter({ text:`Prefix: ${PREFIX}` });
        return interaction.reply({ embeds:[embed], ephemeral:true });
      }

      // ADMIN
      if (cmd === "setltc") { config.ltcAddress = interaction.options.getString("address"); saveConfig(config); return interaction.reply({ content:`${E.like} LTC set!`, ephemeral:true }); }

      if (cmd === "addproduct") {
        const p = { id:Date.now().toString(), name:interaction.options.getString("name"), price:interaction.options.getNumber("price"), description:interaction.options.getString("description")||"", unlimited:interaction.options.getBoolean("unlimited")||false, stockItems:[], createdAt:new Date().toISOString() };
        products.push(p); saveProducts(products);
        return interaction.reply({ content:`${E.like} **${p.name}** added! Mode: **${p.unlimited?"UNLIMITED":"LIMITED"}**\nNow add stock via \`/addstock\``, ephemeral:true });
      }

      if (cmd === "removeproduct") {
        const idx = products.findIndex(p => p.name.toLowerCase().includes(interaction.options.getString("name").toLowerCase()));
        if (idx===-1) return interaction.reply({ content:`${E.noo} Not found!`, ephemeral:true });
        const rm = products.splice(idx,1)[0]; saveProducts(products);
        return interaction.reply({ content:`${E.like} **${rm.name}** removed!`, ephemeral:true });
      }

      if (cmd === "addstock") {
        const p = products.find(x => x.name.toLowerCase().includes(interaction.options.getString("product").toLowerCase()));
        if (!p) return interaction.reply({ content:`${E.noo} Not found!`, ephemeral:true });
        const items = interaction.options.getString("items").split("|").map(s=>s.trim()).filter(Boolean);
        if (!p.stockItems) p.stockItems = [];
        p.stockItems.push(...items); saveProducts(products);
        return interaction.reply({ content:`${E.like} Added **${items.length}** items to **${p.name}**! Total: **${p.stockItems.length}**`, ephemeral:true });
      }

      if (cmd === "setstock") {
        const p = products.find(x => x.name.toLowerCase().includes(interaction.options.getString("product").toLowerCase()));
        if (!p) return interaction.reply({ content:`${E.noo} Not found!`, ephemeral:true });
        p.unlimited = interaction.options.getBoolean("unlimited"); saveProducts(products);
        return interaction.reply({ content:`${E.like} **${p.name}** → **${p.unlimited?"UNLIMITED ∞":"LIMITED"}**`, ephemeral:true });
      }

      if (cmd === "clearstock") {
        const p = products.find(x => x.name.toLowerCase().includes(interaction.options.getString("product").toLowerCase()));
        if (!p) return interaction.reply({ content:`${E.noo} Not found!`, ephemeral:true });
        p.stockItems = []; saveProducts(products);
        return interaction.reply({ content:`${E.like} Stock cleared for **${p.name}**!`, ephemeral:true });
      }

      if (cmd === "products") {
        if (!products.length) return interaction.reply({ content:`${E.noo} No products!`, ephemeral:true });
        const embed = new EmbedBuilder().setTitle(`${E.stock} All Products`)
          .setDescription(products.map((p,i)=>`**${i+1}. ${p.name}** — $${p.price} | ${p.unlimited?"∞ Unlimited":(p.stockItems?p.stockItems.length:0)} items | ${p.unlimited?"UNLIMITED":"LIMITED"}`).join("\n")).setColor(0x5865f2);
        return interaction.reply({ embeds:[embed], ephemeral:true });
      }

      if (cmd === "orders") {
        if (!orders.length) return interaction.reply({ content:`${E.noo} No orders!`, ephemeral:true });
        const embed = new EmbedBuilder().setTitle(`${E.gift} Recent Orders`)
          .setDescription(orders.slice(-20).reverse().map((o,i)=>`${E.dot} <@${o.userId}> **${o.productName}** x${o.quantity} $${o.amount} <t:${Math.floor(o.timestamp/1000)}:R>`).join("\n")).setColor(0x57f287);
        return interaction.reply({ embeds:[embed], ephemeral:true });
      }

      if (cmd === "announce") {
        const embed = new EmbedBuilder().setTitle(`${E.crown} CrownStore Announcement`).setDescription(`${E.notif} ${interaction.options.getString("message")}`).setColor(0x5865f2).setTimestamp();
        return interaction.reply({ embeds:[embed] });
      }

      if (cmd === "storeopen") {
        config.storeOpen = interaction.options.getString("status") === "open"; saveConfig(config);
        return interaction.reply({ content:`${E.like} Store now **${config.storeOpen?"🟢 OPEN":"🔴 CLOSED"}**!`, ephemeral:true });
      }

      if (cmd === "setlogchannel") {
        const ch = interaction.options.getChannel("channel"); config.logChannelId = ch.id; saveConfig(config);
        return interaction.reply({ content:`${E.like} Log → ${ch}!`, ephemeral:true });
      }

      if (cmd === "statsadmin") {
        const rev = orders.reduce((s,o)=>s+(o.amount||0),0);
        const embed = new EmbedBuilder().setTitle(`${E.crown} Store Stats`).setColor(0x5865f2)
          .addFields({ name:`${E.gift} Orders`, value:`**${orders.length}**`, inline:true }, { name:`${E.dollar} Revenue`, value:`**$${rev.toFixed(2)}**`, inline:true }, { name:`${E.stock} Products`, value:`**${products.length}**`, inline:true }, { name:`${E.like} Status`, value:config.storeOpen?"🟢 Open":"🔴 Closed", inline:true }).setTimestamp();
        return interaction.reply({ embeds:[embed], ephemeral:true });
      }
    }

    // BUTTONS
    if (interaction.isButton()) {
      if (interaction.customId === "view_stock_btn") {
        const lines = products.map(p=>`${(p.unlimited||(p.stockItems&&p.stockItems.length>0))?E.like:E.noo} **${p.name}** — ${E.dollar} \`$${p.price}\` | ${E.stock} \`${p.unlimited?"∞":(p.stockItems?p.stockItems.length:0)}\``).join("\n")||"No products.";
        return interaction.reply({ embeds:[new EmbedBuilder().setTitle(`${E.stock} Live Stock`).setDescription(lines).setColor(0x5865f2).setTimestamp()], ephemeral:true });
      }

      if (interaction.customId === "store_info_btn") {
        return interaction.reply({ embeds:[new EmbedBuilder().setTitle(`${E.crown} CrownStore Info`).setDescription(`${E.dot} **Payment:** LTC\n${E.lightning} **Delivery:** Instant\n${E.lock} **Security:** Private tickets\n${E.globe} **Status:** ${config.storeOpen?"🟢 Open":"🔴 Closed"}`).setColor(0x5865f2)], ephemeral:true });
      }

      if (interaction.customId === "open_ticket") {
        if (!config.storeOpen) return interaction.reply({ content:`${E.lock} Store closed!`, ephemeral:true });
        const guild=interaction.guild, member=interaction.member;
        const uname = member.user.username.toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,20);
        const existing = guild.channels.cache.find(c=>c.name===`ticket-${uname}`&&c.type===ChannelType.GuildText);
        if (existing) return interaction.reply({ content:`${E.noo} Ticket already open: ${existing}`, ephemeral:true });

        const ch = await guild.channels.create({
          name:`ticket-${uname}`, type:ChannelType.GuildText, parent:config.ticketCategoryId||null,
          permissionOverwrites:[
            { id:guild.roles.everyone, deny:[PermissionFlagsBits.ViewChannel] },
            { id:member.user.id, allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory] },
            { id:client.user.id, allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.ManageChannels] }
          ]
        });

        const avail = products.filter(p=>p.unlimited||(p.stockItems&&p.stockItems.length>0));
        if (!avail.length) { await ch.delete(); return interaction.reply({ content:`${E.noo} No stock available!`, ephemeral:true }); }

        const selectMenu = new StringSelectMenuBuilder().setCustomId("select_product").setPlaceholder("🛒 Select a product...")
          .addOptions(avail.slice(0,25).map(p=>({ label:p.name, description:`$${p.price} | Stock: ${p.unlimited?"∞":p.stockItems.length}${p.description?" — "+p.description.slice(0,40):""}`, value:p.id, emoji:{id:"1494969707122393218",name:"dot"} })));

        const welcomeEmbed = new EmbedBuilder()
          .setTitle(`${E.tix} CrownStore — Purchase Ticket`)
          .setDescription(`${E.sparkle} Hey ${member}, welcome!\n\n${E.arrow} **Select a product below**\n\n${E.dot} Product → Quantity → Pay LTC → Auto delivery!\n\n${E.lock} Use \`$dealclose\` to close anytime`)
          .setColor(0x57f287)
          .addFields({ name:`${E.ltc} Payment`, value:"Litecoin (LTC)", inline:true }, { name:`${E.lightning} Delivery`, value:"Instant auto-delivery", inline:true })
          .setFooter({ text:"CrownStore AutoBuy • Private ticket" });

        await ch.send({ content:`${member}`, embeds:[welcomeEmbed], components:[new ActionRowBuilder().addComponents(selectMenu)] });
        ticketData[ch.id] = { userId:member.user.id, productId:null, quantity:0, amount:0, ltcAmount:0, paid:false, openedAt:Date.now() };
        return interaction.reply({ content:`${E.like} Ticket: ${ch}`, ephemeral:true });
      }

      if (interaction.customId.startsWith("check_payment_")) {
        const channelId = interaction.customId.replace("check_payment_","");
        const tData = ticketData[channelId];
        if (!tData)       return interaction.reply({ content:`${E.noo} Ticket data not found.`, ephemeral:true });
        if (tData.paid)   return interaction.reply({ content:`${E.like} Already confirmed!`, ephemeral:true });
        await interaction.deferReply({ ephemeral:true });
        const result = await checkLTCPayment(config.ltcAddress, tData.ltcAmount, tData.waitingSince||Date.now()-3600000);
        if (result.found) {
          await handleSuccessfulPayment(interaction.channel, tData, result.txHash, interaction.user.id);
          return interaction.editReply(`${E.like} Payment confirmed! Check ticket for delivery.`);
        }
        return interaction.editReply(`${E.notif} Not detected yet.\n${E.arrow} Wait 1-2 mins then retry.\n${E.dot} Ensure **exact** amount sent.`);
      }

      if (interaction.customId.startsWith("cancel_ticket_")) {
        const channelId = interaction.customId.replace("cancel_ticket_","");
        const tData = ticketData[channelId];
        if (tData && interaction.user.id !== tData.userId) return interaction.reply({ content:`${E.noo} Only creator can cancel!`, ephemeral:true });
        await interaction.reply(`${E.arrow} Cancelling in 5s...`);
        setTimeout(async()=>{ delete ticketData[channelId]; await interaction.channel.delete().catch(()=>{}); },5000);
        return;
      }

      if (interaction.customId.startsWith("close_ticket_")) {
        const channelId = interaction.customId.replace("close_ticket_","");
        await interaction.reply(`${E.arrow} Closing in 5s...`);
        setTimeout(async()=>{ delete ticketData[channelId]; await interaction.channel.delete().catch(()=>{}); },5000);
        return;
      }
    }

    // SELECT MENU
    if (interaction.isStringSelectMenu() && interaction.customId === "select_product") {
      const productId = interaction.values[0];
      const product   = products.find(p=>p.id===productId);
      if (!product) return interaction.reply({ content:`${E.noo} Product not found.`, ephemeral:true });
      if (ticketData[interaction.channel.id]) ticketData[interaction.channel.id].productId = productId;
      const maxQty = product.unlimited ? 50 : Math.min(product.stockItems?product.stockItems.length:0, 50);
      const modal = new ModalBuilder().setCustomId(`qty_modal_${productId}`).setTitle(`Qty — ${product.name.slice(0,28)}`);
      modal.addComponents(new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId("quantity").setLabel(`How many? (Max: ${maxQty})`).setStyle(TextInputStyle.Short).setPlaceholder("e.g. 4").setRequired(true).setMinLength(1).setMaxLength(3)
      ));
      return interaction.showModal(modal);
    }

    // MODAL SUBMIT
    if (interaction.type === InteractionType.ModalSubmit && interaction.customId.startsWith("qty_modal_")) {
      const productId = interaction.customId.replace("qty_modal_","");
      const product   = products.find(p=>p.id===productId);
      if (!product) return interaction.reply({ content:`${E.noo} Product not found.`, ephemeral:true });
      const qty = parseInt(interaction.fields.getTextInputValue("quantity"));
      if (isNaN(qty)||qty<1) return interaction.reply({ content:`${E.noo} Invalid quantity.`, ephemeral:true });
      const maxQty = product.unlimited ? 50 : (product.stockItems?product.stockItems.length:0);
      if (qty > maxQty) return interaction.reply({ content:`${E.noo} Only **${maxQty}** available!`, ephemeral:true });

      await interaction.deferReply();
      const totalUSD  = (product.price * qty).toFixed(2);
      const ltcPrice  = await getLTCPrice();
      const ltcAmount = ltcPrice ? (parseFloat(totalUSD)/ltcPrice).toFixed(6) : null;
      const ltcDisplay = ltcAmount ? `\`${ltcAmount} LTC\`` : "_Fetch failed_";

      if (ticketData[interaction.channel.id]) {
        Object.assign(ticketData[interaction.channel.id], { productId, quantity:qty, amount:parseFloat(totalUSD), ltcAmount:ltcAmount?parseFloat(ltcAmount):0, waitingSince:Date.now() });
      }

      const payEmbed = new EmbedBuilder()
        .setTitle(`${E.ltc} Payment Details`)
        .setDescription(`${E.arrow} Send **exact** LTC amount below.\n${E.lightning} Auto-detects every 30 seconds!\n${E.dot} Or click **"I've Paid"** after sending.`)
        .setColor(0xfee75c)
        .addFields(
          { name:`${E.gift} Product`, value:`**${product.name}**`, inline:true },
          { name:`${E.stock} Qty`, value:`**${qty}**`, inline:true },
          { name:`${E.dollar} USD`, value:`**$${totalUSD}**`, inline:true },
          { name:`${E.ltc} LTC Amount`, value:ltcDisplay, inline:true },
          { name:`${E.send} LTC Address`, value:`\`\`\`${config.ltcAddress||"Not set — contact admin"}\`\`\`` },
          { name:`${E.lock} Note`, value:"Send **exact** amount. 1 confirmation needed. Auto-detects every 30s." }
        )
        .setFooter({ text:"CrownStore AutoBuy • Waiting for payment..." }).setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`check_payment_${interaction.channel.id}`).setLabel("✅ I've Paid — Check Now").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`cancel_ticket_${interaction.channel.id}`).setLabel("❌ Cancel Order").setStyle(ButtonStyle.Danger)
      );

      await interaction.editReply({ embeds:[payEmbed], components:[row] });
      if (ltcAmount) startPaymentPolling(interaction.channel, interaction.user.id, ltcAmount);
    }

  } catch (err) {
    console.error("Interaction error:", err);
    try { if (!interaction.replied && !interaction.deferred) await interaction.reply({ content:`${E.noo} Error occurred.`, ephemeral:true }); } catch {}
  }
});

function startPaymentPolling(channel, userId, ltcAmount) {
  const tData = ticketData[channel.id];
  if (!tData) return;
  let attempts = 0;
  const interval = setInterval(async () => {
    attempts++;
    const d = ticketData[channel.id];
    if (!d || d.paid) { clearInterval(interval); return; }
    const result = await checkLTCPayment(config.ltcAddress, ltcAmount, d.waitingSince||Date.now()-3600000);
    if (result.found) { clearInterval(interval); await handleSuccessfulPayment(channel, d, result.txHash, userId); }
    if (attempts >= 60) { clearInterval(interval); channel.send(`${E.notif} Payment window expired (30min). Contact admin if you paid.`).catch(()=>{}); }
  }, 30000);
}

async function handleSuccessfulPayment(channel, tData, txHash, userId) {
  if (tData.paid) return;
  tData.paid = true;
  const product = products.find(p=>p.id===tData.productId);

  // Step 1 — Detected
  await channel.send({ content:`<@${userId}> ${E.notif} **Payment detected! Processing your order...**`,
    embeds:[new EmbedBuilder().setTitle(`${E.notif} Payment Detected!`)
      .setDescription(`${E.sparkle} <@${userId}> Payment received!\n${E.ltc} TX: \`${txHash||"confirmed"}\`\n${E.arrow} Processing now...`)
      .setColor(0xfee75c).setTimestamp()]
  });

  await new Promise(r=>setTimeout(r,2000));

  // Step 2 — Deliver
  if (product) { if (!product.unlimited) product.stock = Math.max(0,(product.stock||0)-tData.quantity); saveProducts(products); await deliverItem(channel, userId, product, tData.quantity); }

  // Step 3 — Confirmed
  const confirmedEmbed = new EmbedBuilder()
    .setTitle(`${E.like} Payment Confirmed & Delivered!`)
    .setDescription(`${E.heart} Thank you <@${userId}> for shopping at **CrownStore**!`)
    .setColor(0x57f287)
    .addFields(
      { name:`${E.gift} Product`, value:product?`**${product.name}**`:"N/A", inline:true },
      { name:`${E.stock} Qty`, value:`**${tData.quantity}**`, inline:true },
      { name:`${E.dollar} Paid`, value:`**$${tData.amount}**`, inline:true },
      { name:`${E.link} TX`, value:txHash?`\`${txHash}\``:"Confirmed" }
    ).setFooter({ text:"CrownStore • Thank you!" }).setTimestamp();

  await channel.send({ embeds:[confirmedEmbed], components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`close_ticket_${channel.id}`).setLabel("🔒 Close Ticket").setStyle(ButtonStyle.Secondary))] });

  // Save order
  orders.push({ id:Date.now().toString(), userId, productId:tData.productId, productName:product?product.name:"Unknown", quantity:tData.quantity, amount:tData.amount, txHash:txHash||"", timestamp:Date.now() });
  saveOrders(orders);

  // Log
  if (config.logChannelId) {
    const logCh = client.channels.cache.get(config.logChannelId);
    if (logCh) logCh.send({ embeds:[new EmbedBuilder().setTitle(`${E.dollar} New Purchase`).setColor(0x57f287)
      .addFields({ name:`${E.globe} User`, value:`<@${userId}>`, inline:true }, { name:`${E.gift} Product`, value:product?product.name:"N/A", inline:true }, { name:`${E.stock} Qty`, value:String(tData.quantity), inline:true }, { name:`${E.dollar} Amount`, value:`$${tData.amount}`, inline:true }, { name:`${E.link} TX`, value:txHash||"N/A" }).setTimestamp()] });
  }
}

// DASHBOARD API
const app = express();
app.use(cors()); app.use(express.json());
app.use((req,res,next)=>{
  if (["/","/dashboard","/api/login"].includes(req.path)) return next();
  if (req.headers["x-dashboard-key"]!==config.dashboardPassword) return res.status(401).json({ error:"Unauthorized" });
  next();
});
app.get("/",          (req,res)=>res.sendFile(path.join(__dirname,"dashboard.html")));
app.get("/dashboard", (req,res)=>res.sendFile(path.join(__dirname,"dashboard.html")));
app.post("/api/login",(req,res)=>{ if(req.body.password===config.dashboardPassword) res.json({ success:true, key:config.dashboardPassword }); else res.status(401).json({ error:"Wrong password" }); });
app.get("/api/products",    (req,res)=>res.json(products));
app.get("/api/orders",      (req,res)=>res.json(orders));
app.get("/api/config",      (req,res)=>{ const{token,...safe}=config; res.json(safe); });
app.post("/api/products",   (req,res)=>{ const{name,price,description,unlimited}=req.body; if(!name||price==null) return res.status(400).json({ error:"Missing" }); const p={id:Date.now().toString(),name,price:parseFloat(price),description:description||"",unlimited:!!unlimited,stockItems:[],createdAt:new Date().toISOString()}; products.push(p); saveProducts(products); res.json(p); });
app.put("/api/products/:id",(req,res)=>{ const idx=products.findIndex(p=>p.id===req.params.id); if(idx===-1) return res.status(404).json({ error:"Not found" }); products[idx]={...products[idx],...req.body}; saveProducts(products); res.json(products[idx]); });
app.post("/api/products/:id/stock",(req,res)=>{ const p=products.find(x=>x.id===req.params.id); if(!p) return res.status(404).json({ error:"Not found" }); const items=(req.body.items||"").split("\n").map(s=>s.trim()).filter(Boolean); if(!p.stockItems) p.stockItems=[]; p.stockItems.push(...items); saveProducts(products); res.json({ added:items.length, total:p.stockItems.length }); });
app.delete("/api/products/:id",(req,res)=>{ products=products.filter(p=>p.id!==req.params.id); saveProducts(products); res.json({ success:true }); });
app.put("/api/config",(req,res)=>{ ["ltcAddress","ticketCategoryId","adminRoleId","logChannelId","dashboardPassword","storeOpen"].forEach(k=>{ if(req.body[k]!==undefined) config[k]=req.body[k]; }); saveConfig(config); res.json({ success:true }); });
app.listen(config.dashboardPort,()=>console.log(`📊 Dashboard on :${config.dashboardPort}`));

client.login(config.token);