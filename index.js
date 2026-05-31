const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  downloadContentFromMessage
} = require("@whiskeysockets/baileys");

const P = require("pino");
const qrcode = require("qrcode-terminal");
const fs = require("fs");
const { createCanvas } = require("@napi-rs/canvas");

const BOT_NAME = "Bot Spritee";
const PREFIX = ".";

// NOMOR OWNER / AKUN UTAMA KAMU
const OWNER_NUMBER = "52652658413745@lid";

const DB_FILE = "./database.json";

let db = {
  rentals: {},
  ttt: {}
};

if (fs.existsSync(DB_FILE)) {
  db = JSON.parse(fs.readFileSync(DB_FILE));
}

function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function cleanNumber(jid) {
  if (!jid) return "";
  if (jid.endsWith("@lid")) return jid;

  return jid
    .replace("@s.whatsapp.net", "")
    .replace("@g.us", "")
    .split(":")[0];
}

function isOwner(sender) {
  return cleanNumber(sender) === OWNER_NUMBER;
}

function isGroup(jid) {
  return jid.endsWith("@g.us");
}

function getText(msg) {
  return (
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text ||
    msg.message?.imageMessage?.caption ||
    msg.message?.videoMessage?.caption ||
    ""
  );
}

function getMentions(msg) {
  return msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
}

function randomPick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function menuText() {
  return `╭━━━〔 🤖 ${BOT_NAME.toUpperCase()} 〕━━━
┃ Prefix: .
┃
┃ 🎮 FUN COMMAND
┃ • .menu
┃ • .ttt
┃ • .join
┃ • .move 1-9
┃ • .siapaygjelek @tag @tag
┃ • .brat teks
┃ • .sticker
┃
┃ 👑 OWNER COMMAND
┃ • .addsewa 30
┃ • .delsewa
┃ • .ceksewa
┃ • .listsewa
╰━━━━━━━━━━━━

📌 Contoh:
• .ttt
• .join
• .move 5
• .siapaygjelek @A @B
• .brat halo dunia
• Reply foto lalu ketik .sticker`;
}

function boardText(room) {
  const b = room.board.map((x, i) => x || `${i + 1}`);

  return `🎮 TIC TAC TOE

${b[0]} | ${b[1]} | ${b[2]}
────────
${b[3]} | ${b[4]} | ${b[5]}
────────
${b[6]} | ${b[7]} | ${b[8]}

❌ Player 1: @${room.players[0].split("@")[0].split(":")[0]}
⭕ Player 2: @${room.players[1].split("@")[0].split(":")[0]}

Giliran: @${room.turn.split("@")[0].split(":")[0]}

Ketik:
.move angka

Contoh:
.move 5`;
}

function checkWinner(board) {
  const win = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6]
  ];

  for (const [a, b, c] of win) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }

  if (board.every(Boolean)) return "seri";
  return null;
}

async function downloadMedia(message, type) {
  const stream = await downloadContentFromMessage(message, type);
  let buffer = Buffer.from([]);

  for await (const chunk of stream) {
    buffer = Buffer.concat([buffer, chunk]);
  }

  return buffer;
}

function createBratImage(text) {
  const canvas = createCanvas(700, 700);
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 700, 700);

  ctx.fillStyle = "black";
  ctx.font = "bold 58px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const words = text.split(" ");
  let lines = [];
  let line = "";

  for (const word of words) {
    const test = line + word + " ";
    const width = ctx.measureText(test).width;

    if (width > 600 && line.length > 0) {
      lines.push(line);
      line = word + " ";
    } else {
      line = test;
    }
  }

  lines.push(line);

  const startY = 350 - (lines.length - 1) * 35;

  lines.forEach((l, i) => {
    ctx.fillText(l.trim(), 350, startY + i * 70);
  });

  return canvas.toBuffer("image/png");
}

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState("./session");

  const sock = makeWASocket({
    auth: state,
    logger: P({ level: "silent" }),
    printQRInTerminal: false
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log("Scan QR ini:");
      qrcode.generate(qr, { small: true });
    }

    if (connection === "open") {
      console.log(`${BOT_NAME} online ✅`);
    }

    if (connection === "close") {
      const reason = lastDisconnect?.error?.output?.statusCode;

      if (reason !== DisconnectReason.loggedOut) {
        console.log("Koneksi putus, mencoba reconnect...");
        startBot();
      } else {
        console.log("Bot logout. Hapus folder session lalu scan ulang.");
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;

    const from = msg.key.remoteJid;
    const sender = msg.key.participant || from;
    const text = getText(msg).trim();

    if (!text.startsWith(PREFIX)) return;

    const args = text.slice(PREFIX.length).trim().split(/ +/);
    const command = args.shift().toLowerCase();
    const input = args.join(" ");
    const mentions = getMentions(msg);

    const reply = async (teks, extra = {}) => {
      await sock.sendMessage(from, { text: teks, ...extra }, { quoted: msg });
    };

    const ownerCommands = ["addsewa", "delsewa", "ceksewa", "listsewa"];

    if (isGroup(from) && !ownerCommands.includes(command)) {
      const rental = db.rentals[from];

      if (!rental) {
        return reply(`❌ Grup ini belum aktif sewa ${BOT_NAME}.

Hubungi owner bot untuk mengaktifkan.`);
      }

      if (Date.now() > rental.expiredAt) {
        await reply(`❌ Masa sewa ${BOT_NAME} di grup ini sudah habis.

Bot akan keluar dari grup.
Terima kasih sudah menggunakan ${BOT_NAME} 🤖`);

        delete db.rentals[from];
        saveDB();

        await sock.groupLeave(from);
        return;
      }
    }

    if (command === "menu") {
      return reply(menuText());
    }

    if (command === "addsewa") {
  console.log("=== DEBUG OWNER ===");
  console.log("SENDER ASLI:", sender);
  console.log("SENDER CLEAN:", cleanNumber(sender));
  console.log("OWNER:", OWNER_NUMBER);
  console.log("===================");

  if (!isOwner(sender)) return reply("❌ Command ini khusus owner bot.");
      if (!isGroup(from)) return reply("❌ Command ini hanya bisa dipakai di grup.");

      const days = Number(args[0]);
      if (!days || days < 1) {
        return reply("❌ Contoh:\n.addsewa 30");
      }

      db.rentals[from] = {
        expiredAt: Date.now() + days * 24 * 60 * 60 * 1000
      };

      saveDB();

      return reply(`✅ Sewa ${BOT_NAME} berhasil diaktifkan.

📅 Durasi: ${days} hari
📌 Status: Aktif`);
    }

    if (command === "delsewa") {
      if (!isOwner(sender)) return reply("❌ Command ini khusus owner bot.");
      if (!isGroup(from)) return reply("❌ Command ini hanya bisa dipakai di grup.");

      delete db.rentals[from];
      saveDB();

      await reply(`✅ Sewa grup ini berhasil dihapus.

Bot akan keluar dari grup.`);
      await sock.groupLeave(from);
      return;
    }

    if (command === "ceksewa") {
      if (!isGroup(from)) return reply("❌ Command ini hanya bisa dipakai di grup.");

      const rental = db.rentals[from];
      if (!rental) return reply("❌ Grup ini belum aktif sewa.");

      const sisa = rental.expiredAt - Date.now();
      const hari = Math.ceil(sisa / (24 * 60 * 60 * 1000));

      return reply(`╭━━━〔 📊 CEK SEWA 〕━━━
┃ 🤖 Bot: ${BOT_NAME}
┃ 📌 Status: Aktif
┃ ⏳ Sisa: ${hari} hari
╰━━━━━━━━━━━━`);
    }

    if (command === "listsewa") {
      if (!isOwner(sender)) return reply("❌ Command ini khusus owner bot.");

      const total = Object.keys(db.rentals).length;

      return reply(`📊 LIST SEWA BOT

Total grup aktif: ${total}`);
    }

    if (command === "ttt") {
      if (!isGroup(from)) return reply("❌ Tic Tac Toe hanya bisa dimainkan di grup.");

      if (db.ttt[from]) {
        return reply("❌ Masih ada game Tic Tac Toe yang berjalan.");
      }

      db.ttt[from] = {
        players: [sender],
        board: Array(9).fill(null),
        turn: sender
      };

      saveDB();

      return reply(`╭━━━〔 🎮 TIC TAC TOE 〕━━━
┃ Room berhasil dibuat!
┃
┃ Player 1:
┃ @${cleanNumber(sender)}
┃
┃ Player 2:
┃ Ketik .join
╰━━━━━━━━━━━━`, {
        mentions: [sender]
      });
    }

    if (command === "join") {
      if (!isGroup(from)) return reply("❌ Command ini hanya bisa dipakai di grup.");

      const room = db.ttt[from];

      if (!room) return reply("❌ Belum ada room.\nKetik .ttt untuk membuat room.");
      if (room.players.includes(sender)) return reply("❌ Kamu sudah masuk room.");
      if (room.players.length >= 2) return reply("❌ Room sudah penuh.");

      room.players.push(sender);
      saveDB();

      return reply(`✅ Player 2 berhasil join!

${boardText(room)}`, {
        mentions: room.players
      });
    }

    if (command === "move") {
      if (!isGroup(from)) return reply("❌ Command ini hanya bisa dipakai di grup.");

      const room = db.ttt[from];

      if (!room) return reply("❌ Tidak ada game Tic Tac Toe.");
      if (room.players.length < 2) return reply("❌ Tunggu player 2 join dulu.");
      if (!room.players.includes(sender)) return reply("❌ Kamu bukan pemain di game ini.");
      if (room.turn !== sender) return reply("❌ Belum giliran kamu.");

      const pos = Number(args[0]);

      if (!pos || pos < 1 || pos > 9) {
        return reply("❌ Pilih angka 1 sampai 9.\nContoh: .move 5");
      }

      if (room.board[pos - 1]) {
        return reply("❌ Kotak itu sudah diisi. Pilih kotak lain.");
      }

      const symbol = sender === room.players[0] ? "❌" : "⭕";
      room.board[pos - 1] = symbol;

      const result = checkWinner(room.board);

      if (result === "❌" || result === "⭕") {
        const winner = result === "❌" ? room.players[0] : room.players[1];

        await reply(`🏆 TIC TAC TOE SELESAI

${boardText(room)}

🎉 Pemenang:
👑 @${cleanNumber(winner)}

Selamat!`, {
          mentions: room.players
        });

        delete db.ttt[from];
        saveDB();
        return;
      }

      if (result === "seri") {
        await reply(`🤝 TIC TAC TOE SERI

${boardText(room)}

Tidak ada pemenang.
Kalian sama-sama kuat 😹`, {
          mentions: room.players
        });

        delete db.ttt[from];
        saveDB();
        return;
      }

      room.turn = room.players.find(p => p !== sender);
      saveDB();

      return reply(boardText(room), {
        mentions: room.players
      });
    }

    if (command === "siapaygjelek") {
      if (!isGroup(from)) return reply("❌ Command ini hanya bisa dipakai di grup.");

      if (mentions.length < 2) {
        return reply(`❌ Minimal tag 2 orang.

Contoh:
.siapaygjelek @orang1 @orang2`);
      }

      if (mentions.length > 5) {
        return reply("❌ Maksimal tag 5 orang saja.");
      }

      const chosen = randomPick(mentions);

      return reply(`╭━━━〔 😹 SIAPA YG JELEK? 〕━━━
┃ 🔍 Sedang menganalisis...
┃
┃ 📊 Hasil:
┃ 👉 @${cleanNumber(chosen)}
┃
┃ 😭 Maaf ya bang...
╰━━━━━━━━━━━━`, {
        mentions: [chosen]
      });
    }

    if (command === "brat") {
      if (!input) {
        return reply("❌ Masukkan teks.\nContoh:\n.brat halo dunia");
      }

      try {
        const image = createBratImage(input);

        await sock.sendMessage(from, {
          image,
          caption: `✅ Brat berhasil dibuat oleh ${BOT_NAME}`
        }, { quoted: msg });
      } catch (err) {
        console.log(err);
        return reply("❌ Gagal membuat brat.");
      }
    }

    if (command === "sticker" || command === "s") {
      const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;

      if (!quoted) {
        return reply(`❌ Reply foto dulu.

Contoh:
Reply foto → .sticker`);
      }

      try {
        let buffer;

        if (quoted.imageMessage) {
          buffer = await downloadMedia(quoted.imageMessage, "image");
        } else {
          return reply("❌ Versi v1 hanya support foto dulu.");
        }

        await sock.sendMessage(from, {
          sticker: buffer
        }, { quoted: msg });

      } catch (err) {
        console.log(err);
        return reply("❌ Gagal membuat sticker.");
      }
    }
  });
}

startBot();