require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const sqlite3 = require('sqlite3').verbose();
const crypto = require('crypto');

function getLaunchParams(req) {
  return { ...(req.query || {}), ...(req.body || {}) };
}

function isValidVkLaunchParams(req) {
  const params = getLaunchParams(req);
  const sign = String(params.sign || '');
  const appSecret = String(process.env.VK_APP_SECRET || '');
  if (!sign || !appSecret || !/^\d+$/.test(String(params.vk_user_id || ''))) return false;

  const encoded = Object.keys(params)
    .filter((key) => key.startsWith('vk_'))
    .sort()
    .map((key) => `${key}=${encodeURIComponent(String(params[key]))}`)
    .join('&');
  const expected = crypto.createHmac('sha256', appSecret).update(encoded).digest('base64url');
  return expected.length === sign.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sign));
}

function verifiedVkUser(req, res) {
  if (!isValidVkLaunchParams(req)) {
    res.status(401).json({ error: 'Недействительные параметры VK' });
    return null;
  }
  return String(getLaunchParams(req).vk_user_id);
}


const adminIds = new Set(
  String(process.env.VK_ADMIN_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean),
);
const configuredDbPath = process.env.DB_PATH || path.join(__dirname, 'game.db');
fs.mkdirSync(path.dirname(configuredDbPath), { recursive: true });
const isAdmin = (vkId) => adminIds.has(String(vkId));


const app = express();
const allowedOrigins = [
  'https://korkodinov159-ui-vk-impire-3583.twc1.net',
  'https://vk.com',
  'https://m.vk.com',
  'https://vk.ru',
  'https://m.vk.ru',
  'http://localhost:5173',
  'http://localhost:4173',
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error('CORS origin is not allowed'));
  },
}));
app.use(express.json());

const db = new sqlite3.Database(configuredDbPath);

// Создаем таблицы (только самое необходимое)
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS players (
      vk_id TEXT PRIMARY KEY,
      name TEXT,
      avatar TEXT,
      coins INTEGER DEFAULT 1000,
      gems INTEGER DEFAULT 50,
      votes INTEGER DEFAULT 0,
      characters TEXT DEFAULT '[]',
      clan_id TEXT DEFAULT NULL,
      total_earned INTEGER DEFAULT 0,
      last_daily_bonus INTEGER DEFAULT 0,
      daily_streak INTEGER DEFAULT 0
    )
  `);
  db.run(`ALTER TABLE players ADD COLUMN max_characters INTEGER DEFAULT 1000`, () => {
    db.run(`UPDATE players SET max_characters=1000 WHERE max_characters IS NULL OR max_characters < 1000`);
  });
  db.run(`ALTER TABLE players ADD COLUMN career_tasks TEXT DEFAULT '{}'`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN career_chests INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN advent_days TEXT DEFAULT '[]'`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN workers_bought INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN income_collects INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN career_earned INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN advent_last_claim_date TEXT DEFAULT ''`, () => {});

  db.run(`ALTER TABLE players ADD COLUMN last_income_collect_at INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN referrer_vk_id TEXT DEFAULT NULL`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN owned_by_vk_id TEXT DEFAULT NULL`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN has_shield INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN is_donut_patron INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN premium INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN has_whip INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN has_umbrella INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN avatar_frame TEXT DEFAULT 'none'`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN ad_income_buff_expires_at INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN ad_views_today INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN ad_views_day TEXT DEFAULT ''`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN last_story_share_at INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN career_level INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN clan_role TEXT DEFAULT 'member'`, () => {});
  db.run(`ALTER TABLE players ADD COLUMN clan_joined_at INTEGER DEFAULT 0`, () => {});





  db.run(`CREATE TABLE IF NOT EXISTS market_lots (
    id TEXT PRIMARY KEY,
    seller_vk_id TEXT NOT NULL,
    character TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    status TEXT DEFAULT 'active'
  )`);
  db.run(`ALTER TABLE market_lots ADD COLUMN status TEXT DEFAULT 'active'`, () => {});

  db.run(`
    CREATE TABLE IF NOT EXISTS clans (
      id TEXT PRIMARY KEY,
      name TEXT,
      vk_group_id TEXT,
      owner_vk_id TEXT,
      avatar_url TEXT DEFAULT ''
    )
  `);

const ensureSystemMarketLots = (done = () => {}) => {
  db.run(`CREATE TABLE IF NOT EXISTS market_lots (id TEXT PRIMARY KEY, seller_vk_id TEXT NOT NULL, character TEXT NOT NULL, created_at INTEGER NOT NULL, status TEXT DEFAULT 'active')`, () => {
    db.run(`ALTER TABLE market_lots ADD COLUMN status TEXT DEFAULT 'active'`, () => {
      db.get(`SELECT COUNT(*) AS count FROM market_lots WHERE seller_vk_id='system' AND (status='active' OR status IS NULL OR status='')`, [], (countErr, row) => {
        if (countErr) return done(countErr);
        const activeCount = Number(row?.count) || 0;
        const missingCount = Math.max(0, 100 - activeCount);
        if (missingCount === 0) return done(null);
        const names = ['Екатерина', 'Зоя', 'Алла', 'Елена', 'Мария', 'София', 'Анастасия', 'Виктория'];
        const batchId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const stmt = db.prepare(`INSERT INTO market_lots (id, seller_vk_id, character, created_at, status) VALUES (?, ?, ?, ?, 'active')`);
        for (let i = 0; i < missingCount; i += 1) {
          const income = Math.min(500, Math.max(1, Math.floor(5 * Math.pow(1.3, (activeCount + i) % 18))));
          const character = { id: `system-character-${batchId}-${i}`, name: names[(activeCount + i) % names.length], avatar: `https://api.dicebear.com/9.x/personas/svg?seed=system-character-${batchId}-${i}`, type: 'bot', rarity: i % 10 === 0 ? 'Rare' : 'Common', level: 1, basePower: income * 10, income, resaleCount: 0, boughtBySelf: false };
          stmt.run(`system-lot-${batchId}-${i}`, 'system', JSON.stringify(character), Date.now());
        }
        stmt.finalize((finalizeErr) => done(finalizeErr || null));
      });
    });
  });
};

ensureSystemMarketLots();


app.get('/api/event/status', (_req, res) => {
  const now = new Date(); const day = now.getDay(); const hour = now.getHours();
  let phase = 'INACTIVE'; let endsAt = 0;
  if (day === 0 && hour >= 12 && hour < 18) { phase = 'DISCOUNT_PHASE'; endsAt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0, 0).getTime(); }
  else if (day === 0 && hour >= 18) { phase = 'WAR_PHASE'; endsAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0).getTime(); }
  else if (day === 6) { phase = 'DISCOUNT_PHASE'; endsAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 18, 0, 0).getTime(); }
  res.json({ phase, endsAt });
});


app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});


// Клиент не может изменять баланс, подданных или total_earned через синхронизацию.
app.post('/api/sync', (req, res) => {
  const vkId = verifiedVkUser(req, res);
  if (!vkId) return;
  const { name, avatar } = req.body;
  const referralCode = String(req.body?.referralCode || '').trim();
  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    const finish = () => db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (getErr, player) => getErr ? res.status(500).json({ error: getErr.message }) : res.json({ ...player, slaves: JSON.parse(player.characters || '[]'), referralAccepted: Boolean(player.referrer_vk_id) }));
    const updateProfile = () => db.run(`UPDATE players SET name=?, avatar=? WHERE vk_id=?`, [name || row?.name || 'Игрок', avatar || row?.avatar || '', vkId], finish);
    if (row) {
      if (!row.referrer_vk_id && referralCode && referralCode !== vkId && /^\d+$/.test(referralCode)) {
        return db.get(`SELECT vk_id FROM players WHERE vk_id=?`, [referralCode], (refErr, inviter) => {
          if (refErr || !inviter) return updateProfile();
          db.serialize(() => {
            db.run('BEGIN IMMEDIATE TRANSACTION');
            db.run(`UPDATE players SET name=?, avatar=?, referrer_vk_id=?, owned_by_vk_id=?, coins=coins+? WHERE vk_id=? AND referrer_vk_id IS NULL`, [name || row.name, avatar || row.avatar, referralCode, referralCode, 50000, vkId], function (claimErr) {
              if (claimErr) return db.run('ROLLBACK', () => res.status(500).json({ error: claimErr.message }));
              if (!this.changes) return db.run('ROLLBACK', () => updateProfile());
              db.run(`UPDATE players SET coins=coins+? WHERE vk_id=?`, [100000, referralCode], (bonusErr) => bonusErr ? db.run('ROLLBACK', () => res.status(500).json({ error: bonusErr.message })) : db.run('COMMIT', (commitErr) => commitErr ? res.status(500).json({ error: commitErr.message }) : finish()));
            });
          });
        });
      }
      return updateProfile();
    }
    const referrerId = referralCode && referralCode !== vkId && /^\d+$/.test(referralCode) ? referralCode : null;
    const create = (validReferrer) => db.run(`INSERT INTO players (vk_id,name,avatar,characters,max_characters,last_income_collect_at,referrer_vk_id,owned_by_vk_id,coins) VALUES (?,?,?,?,?,?,?,?,?)`, [vkId, name || 'Игрок', avatar || '', '[]', 1000, Date.now(), validReferrer, validReferrer, validReferrer ? 105000 : 1000], (insertErr) => insertErr ? res.status(500).json({ error: insertErr.message }) : (validReferrer ? db.run(`UPDATE players SET coins=coins+? WHERE vk_id=?`, [100000, validReferrer], (bonusErr) => bonusErr ? res.status(500).json({ error: bonusErr.message }) : finish()) : finish()));
    if (referrerId) return db.get(`SELECT vk_id FROM players WHERE vk_id=?`, [referrerId], (refErr, inviter) => refErr ? res.status(500).json({ error: refErr.message }) : create(inviter ? referrerId : null));
    create(null);
  });
});

app.get('/api/referrals', (req, res) => {
  const vkId = verifiedVkUser(req, res);
  if (!vkId) return;
  db.all(`SELECT vk_id, name, avatar, total_earned AS totalEarned, COALESCE(referral_bonus_paid, 100000) AS bonusPaid, COALESCE(last_income_collect_at, 0) AS joinedAt FROM players WHERE referrer_vk_id=? ORDER BY vk_id`, [vkId], (err, rows) => err ? res.status(500).json({ error: err.message }) : res.json(rows || []));
});


app.get('/api/player/:vkId', (req, res) => {
  const vkId = String(req.params.vkId || '');
  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Игрок не найден' });
    const chars = JSON.parse(row.characters || '[]');
    res.json({ ...row, max_characters: Math.min(50000, Math.max(1000, Number(row.max_characters) || 1000)), slaves: chars, characters: chars, hasShield: Boolean(row.has_shield), isDonutPatron: Boolean(row.is_donut_patron), premium: Boolean(row.premium), lastIncomeCollectAt: row.last_income_collect_at || Date.now() });
  });
});


 db.run(`CREATE TABLE IF NOT EXISTS regions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_vk_id TEXT NOT NULL,
  type TEXT NOT NULL,
  level INTEGER DEFAULT 1,
  last_collected_at INTEGER DEFAULT 0,
  UNIQUE(owner_vk_id, type, id)
)`);

const DAILY_REGION_TYPES = ['farm', 'lumber', 'mine', 'port'];
const dailyRegionType = () => DAILY_REGION_TYPES[Math.floor(Date.now() / 86400000) % DAILY_REGION_TYPES.length];
db.run(`CREATE TABLE IF NOT EXISTS region_daily_tasks (
  vk_id TEXT NOT NULL,
  day TEXT NOT NULL,
  collects INTEGER DEFAULT 0,
  claimed INTEGER DEFAULT 0,
  PRIMARY KEY (vk_id, day)
)`);

app.get('/api/regions/daily-task', (req, res) => {
  const vkId = econUser(req, res); const day = new Date().toISOString().slice(0, 10); const bonusType = dailyRegionType();
  db.run(`INSERT OR IGNORE INTO region_daily_tasks (vk_id, day) VALUES (?, ?)`, [vkId, day], () => {
    db.get(`SELECT collects, claimed FROM region_daily_tasks WHERE vk_id=? AND day=?`, [vkId, day], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ progress: Math.min(3, Number(row?.collects || 0)), target: 3, reward: 50000, claimed: Boolean(row?.claimed), bonusType });
    });
  });
});

app.post('/api/regions/daily-task/claim', (req, res) => {
  const vkId = econUser(req, res); const day = new Date().toISOString().slice(0, 10);
  db.get(`SELECT collects, claimed FROM region_daily_tasks WHERE vk_id=? AND day=?`, [vkId, day], (err, task) => {
    if (err || !task) return res.status(400).json({ error: 'Задание ещё не начато' });
    if (task.claimed) return res.status(400).json({ error: 'Награда уже получена' });
    if (Number(task.collects) < 3) return res.status(400).json({ error: 'Сначала соберите ресурсы 3 раза' });
    db.serialize(() => { db.run('BEGIN IMMEDIATE TRANSACTION'); db.run(`UPDATE region_daily_tasks SET claimed=1 WHERE vk_id=? AND day=?`, [vkId, day]); db.run(`UPDATE players SET coins=coins+50000 WHERE vk_id=?`, [vkId], (updateErr) => updateErr ? db.run('ROLLBACK', () => res.status(500).json({ error: updateErr.message })) : db.run('COMMIT', () => res.json({ success: true, reward: 50000 }))); });
  });
});


const REGION_TYPES = {
  lumber: { name: 'Лесопилка', emoji: '🌲', resource: 'wood', baseRate: 12, cost: 250000 },
  mine: { name: 'Шахта', emoji: '⛏️', resource: 'ore', baseRate: 10, cost: 300000 },
  farm: { name: 'Ферма', emoji: '🌾', resource: 'food', baseRate: 15, cost: 180000 },
  port: { name: 'Торговый порт', emoji: '⚓', resource: 'coins', baseRate: 3000, cost: 500000 },
};
const regionRate = (region) => (REGION_TYPES[region.type]?.baseRate || 0) * Math.pow(1.35, Math.max(0, region.level - 1));

app.get('/api/regions', (req, res) => {
  const vkId = econUser(req, res);
  db.all(`SELECT * FROM regions WHERE owner_vk_id=? ORDER BY id`, [vkId], (err, rows) => err ? res.status(500).json({ error: err.message }) : res.json((rows || []).map((r) => ({ ...r, meta: REGION_TYPES[r.type], rate: regionRate(r) }))));
});

app.get('/api/resources', (req, res) => {
  const vkId = econUser(req, res);
  db.get(`SELECT coins, ore, wood, food FROM players WHERE vk_id=?`, [vkId], (err, row) => err ? res.status(500).json({ error: err.message }) : res.json(row || { coins: 0, ore: 0, wood: 0, food: 0 }));
});

app.post('/api/regions/buy', (req, res) => {
  const vkId = econUser(req, res); const type = String(req.body?.type || ''); const meta = REGION_TYPES[type];
  if (!meta) return res.status(400).json({ error: 'Неизвестный тип региона' });
  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, player) => {
    if (err || !player) return res.status(404).json({ error: 'Игрок не найден' });
    db.get(`SELECT COUNT(*) AS count FROM regions WHERE owner_vk_id=?`, [vkId], (countErr, countRow) => {
      if (countErr) return res.status(500).json({ error: countErr.message });
      if (player.coins < meta.cost) return res.status(400).json({ error: 'Недостаточно монет' });
      db.serialize(() => {
        db.run('BEGIN IMMEDIATE TRANSACTION');
        db.run(`UPDATE players SET coins=coins-? WHERE vk_id=?`, [meta.cost, vkId]);
        db.run(`INSERT INTO regions (owner_vk_id,type,level,last_collected_at) VALUES (?,?,1,?)`, [vkId, type, Date.now()], (insertErr) => insertErr ? db.run('ROLLBACK', () => res.status(400).json({ error: 'Регион уже куплен' })) : db.run('COMMIT', () => res.json({ success: true, type, count: Number(countRow.count) + 1 })));
      });
    });
  });
});

app.post('/api/regions/upgrade', (req, res) => {
  const vkId = econUser(req, res); const regionId = Number(req.body?.regionId);
  db.get(`SELECT * FROM regions WHERE id=? AND owner_vk_id=?`, [regionId, vkId], (err, region) => {
    if (err || !region) return res.status(404).json({ error: 'Регион не найден' });
    if (region.level >= 10) return res.status(400).json({ error: 'Достигнут максимальный уровень' });
    const cost = Math.floor((REGION_TYPES[region.type]?.cost || 100000) * Math.pow(1.8, region.level));
    db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (playerErr, player) => {
      if (playerErr || !player) return res.status(404).json({ error: 'Игрок не найден' });
      if (player.coins < cost) return res.status(400).json({ error: 'Недостаточно монет' });
      db.run(`UPDATE players SET coins=coins-? WHERE vk_id=?`, [cost, vkId], (payErr) => payErr ? res.status(500).json({ error: payErr.message }) : db.run(`UPDATE regions SET level=level+1 WHERE id=?`, [regionId], (upErr) => upErr ? res.status(500).json({ error: upErr.message }) : res.json({ success: true, level: region.level + 1, cost })));
    });
  });
});

app.post('/api/regions/collect', (req, res) => {
  const vkId = econUser(req, res); const now = Date.now();
  db.all(`SELECT * FROM regions WHERE owner_vk_id=?`, [vkId], (err, regions) => {
    if (err) return res.status(500).json({ error: err.message });
    const income = { coins: 0, ore: 0, wood: 0, food: 0 };
    for (const region of regions || []) {
      const hours = Math.max(0, now - Number(region.last_collected_at || now)) / 3600000;
      const bonus = region.type === dailyRegionType() ? 2 : 1;
      const amount = Math.floor(hours * regionRate(region) * bonus);
      const key = REGION_TYPES[region.type]?.resource;
      if (key) income[key] += amount;
    }
    const today = new Date(now).toISOString().slice(0, 10);
    db.run(`INSERT OR IGNORE INTO region_daily_tasks (vk_id, day) VALUES (?, ?)`, [vkId, today], () => db.run(`UPDATE region_daily_tasks SET collects=MIN(3, collects+1) WHERE vk_id=? AND day=?`, [vkId, today]));
    const tax = (regions?.length || 0) > 5 ? 0.1 : 0;
    const coins = Math.floor(income.coins * (1 - tax));

    db.serialize(() => {
      db.run('BEGIN IMMEDIATE TRANSACTION');
      db.run(`UPDATE players SET coins=coins+?, ore=ore+?, wood=wood+?, food=food+? WHERE vk_id=?`, [coins, income.ore, income.wood, income.food, vkId]);
      db.run(`UPDATE regions SET last_collected_at=? WHERE owner_vk_id=?`, [now, vkId], (updateErr) => updateErr ? db.run('ROLLBACK', () => res.status(500).json({ error: updateErr.message })) : db.run('COMMIT', () => res.json({ success: true, income: { ...income, coins }, tax })));
    });
  });
});


// === WORLD REGIONS: новая общая карта сезона ===
const WORLD_REGION_DEFS = [
  ['north-mine', 'Северная шахта', 'mine', '⛏️', 320000, 12, 80],
  ['dark-forest', 'Тёмный лес', 'lumber', '🌲', 260000, 14, 70],
  ['golden-fields', 'Золотые поля', 'farm', '🌾', 190000, 18, 60],
  ['trade-port', 'Торговый порт', 'port', '⚓', 520000, 3200, 100],
  ['stone-valley', 'Каменная долина', 'mine', '🪨', 420000, 20, 120],
  ['river-woods', 'Речные угодья', 'lumber', '🌳', 360000, 22, 100],
  ['sunny-meadow', 'Солнечный луг', 'farm', '🌻', 300000, 28, 90],
  ['old-harbor', 'Старый причал', 'port', '🚢', 700000, 5000, 150],
  ['crystal-cave', 'Кристальная пещера', 'mine', '💎', 1000000, 45, 220],
  ['ancient-grove', 'Древняя роща', 'lumber', '🌿', 850000, 48, 200],
  ['royal-farm', 'Королевская ферма', 'farm', '👑', 780000, 55, 180],
  ['imperial-port', 'Императорский порт', 'port', '🏰', 1500000, 9000, 300],
];
const worldBonusType = () => ['farm', 'lumber', 'mine', 'port'][Math.floor(Date.now() / 86400000) % 4];
db.run(`CREATE TABLE IF NOT EXISTS world_regions (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, emoji TEXT NOT NULL, cost INTEGER NOT NULL, base_rate INTEGER NOT NULL, defense INTEGER NOT NULL, owner_vk_id TEXT, level INTEGER DEFAULT 1, protection_until INTEGER DEFAULT 0, production_level INTEGER DEFAULT 1, storage_level INTEGER DEFAULT 1, fortress_level INTEGER DEFAULT 1, last_collected_at INTEGER DEFAULT 0)`);
db.run(`CREATE TABLE IF NOT EXISTS world_region_history (id INTEGER PRIMARY KEY AUTOINCREMENT, region_id TEXT NOT NULL, owner_vk_id TEXT, action TEXT NOT NULL, cost INTEGER DEFAULT 0, created_at INTEGER NOT NULL)`);
db.run(`CREATE TABLE IF NOT EXISTS world_region_rankings (vk_id TEXT PRIMARY KEY, region_count INTEGER DEFAULT 0, total_rate INTEGER DEFAULT 0, updated_at INTEGER NOT NULL)`);
const WORLD_REGION_LIMIT = 2;

db.run(`ALTER TABLE world_regions ADD COLUMN last_collected_at INTEGER DEFAULT 0`, () => {});

for (const r of WORLD_REGION_DEFS) db.run(`INSERT OR IGNORE INTO world_regions (id,name,type,emoji,cost,base_rate,defense) VALUES (?,?,?,?,?,?,?)`, r);
const worldRate = (r) => Math.floor(Number(r.base_rate) * Math.pow(1.35, Math.max(0, Number(r.level) - 1)) * (r.type === worldBonusType() ? 2 : 1) * (1 + (Number(r.production_level) - 1) * 0.2));
const worldMap = (rows) => rows.map((r) => ({ ...r, rate: worldRate(r), isBonus: r.type === worldBonusType(), isMine: String(r.owner_vk_id || '') === String(r._viewer || '') }));
app.get('/api/world-regions/ranking', (req, res) => {
  econUser(req, res);
  db.all(`SELECT owner_vk_id AS vkId, COUNT(*) AS regionCount, COALESCE(SUM(base_rate),0) AS totalRate FROM world_regions WHERE owner_vk_id IS NOT NULL GROUP BY owner_vk_id ORDER BY regionCount DESC, totalRate DESC LIMIT 20`, [], (err, rows) => err ? res.status(500).json({ error: err.message }) : res.json(rows || []));
});
app.get('/api/world-regions/history', (req, res) => {
  econUser(req, res);
  db.all(`SELECT region_id AS regionId, owner_vk_id AS ownerVkId, action, cost, created_at AS createdAt FROM world_region_history ORDER BY created_at DESC LIMIT 30`, [], (err, rows) => err ? res.status(500).json({ error: err.message }) : res.json(rows || []));
});
app.get('/api/world-regions', (req, res) => {
  const vkId = econUser(req, res);
  db.all(`SELECT * FROM world_regions ORDER BY rowid`, [], (err, rows) => err ? res.status(500).json({ error: err.message }) : res.json(worldMap((rows || []).map((r) => ({ ...r, _viewer: vkId })))));
});
app.post('/api/world-regions/claim', (req, res) => {
  const vkId = econUser(req, res); const id = String(req.body?.regionId || '');
  db.get(`SELECT * FROM world_regions WHERE id=?`, [id], (err, region) => {
    if (err || !region) return res.status(404).json({ error: 'Регион не найден' });
    if (region.owner_vk_id) return res.status(409).json({ error: 'Регион уже занят другим игроком' });
    db.get(`SELECT COUNT(*) AS count FROM world_regions WHERE owner_vk_id=?`, [vkId], (countErr, countRow) => {
      if (countErr) return res.status(500).json({ error: countErr.message });
      if (Number(countRow.count) >= WORLD_REGION_LIMIT) return res.status(400).json({ error: `Можно владеть максимум ${WORLD_REGION_LIMIT} регионами` });
      db.get(`SELECT coins FROM players WHERE vk_id=?`, [vkId], (playerErr, player) => {
        if (playerErr || !player) return res.status(404).json({ error: 'Игрок не найден' });
        if (player.coins < region.cost) return res.status(400).json({ error: 'Недостаточно монет' });
        const now = Date.now();
        db.run(`UPDATE players SET coins=coins-? WHERE vk_id=?`, [region.cost, vkId], (payErr) => db.run(`UPDATE world_regions SET owner_vk_id=?, protection_until=?, last_collected_at=? WHERE id=? AND owner_vk_id IS NULL`, [vkId, now + 86400000, now, id], function claimDone(updateErr) {
          if (payErr || updateErr || !this.changes) return res.status(409).json({ error: 'Регион уже занят или покупка не выполнена' });
          db.run(`INSERT INTO world_region_history (region_id, owner_vk_id, action, cost, created_at) VALUES (?,?,?,?,?)`, [id, vkId, 'claim', region.cost, now]);
          res.json({ success: true, regionId: id, coins: player.coins - region.cost });
        }));
      });
    });
  });
});
app.post('/api/world-regions/collect', (req, res) => {
  const vkId = econUser(req, res); const now = Date.now();
  db.all(`SELECT * FROM world_regions WHERE owner_vk_id=?`, [vkId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    const income = { coins: 0, ore: 0, wood: 0, food: 0 };
    for (const region of rows || []) { const hours = Math.max(0, now - Number(region.last_collected_at || now)) / 3600000; const amount = Math.floor(hours * worldRate(region)); const resource = REGION_TYPES[region.type]?.resource; if (resource) income[resource] += amount; }
    db.serialize(() => { db.run('BEGIN IMMEDIATE TRANSACTION'); db.run(`UPDATE players SET coins=coins+?, ore=ore+?, wood=wood+?, food=food+? WHERE vk_id=?`, [income.coins, income.ore, income.wood, income.food, vkId]); db.run(`UPDATE world_regions SET last_collected_at=? WHERE owner_vk_id=?`, [now, vkId], (updateErr) => updateErr ? db.run('ROLLBACK', () => res.status(500).json({ error: updateErr.message })) : db.run('COMMIT', () => res.json({ success: true, income }))); });
  });
});

app.post('/api/world-regions/upgrade', (req, res) => {
  const vkId = econUser(req, res); const id = String(req.body?.regionId || ''); const building = ['production_level', 'storage_level', 'fortress_level'].includes(String(req.body?.building)) ? String(req.body.building) : 'production_level';
  db.get(`SELECT * FROM world_regions WHERE id=? AND owner_vk_id=?`, [id, vkId], (err, region) => {
    if (err || !region) return res.status(404).json({ error: 'Ваш регион не найден' });
    const level = Number(region[building]); if (level >= 10) return res.status(400).json({ error: 'Здание уже максимального уровня' });
    const cost = Math.floor(region.cost * Math.pow(1.7, level - 1) * (building === 'fortress_level' ? 1.2 : 1));
    db.run(`UPDATE players SET coins=coins-? WHERE vk_id=? AND coins>=?`, [cost, vkId, cost], function upgradePaid(payErr) { if (payErr || !this.changes) return res.status(400).json({ error: 'Недостаточно монет' }); db.run(`UPDATE world_regions SET ${building}=${building}+1, level=MAX(level, ?) WHERE id=? AND owner_vk_id=?`, [level + 1, id, vkId], (updateErr) => updateErr ? res.status(500).json({ error: updateErr.message }) : res.json({ success: true, cost, building, level: level + 1 })); });
  });
});

app.get('/api/market', (req, res) => {
  ensureSystemMarketLots((setupErr) => {
    if (setupErr) return res.status(500).json({ error: setupErr.message });
    db.all(`SELECT * FROM market_lots WHERE (status='active' OR status IS NULL OR status='') ORDER BY created_at DESC`, [], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json((rows || []).map((row) => ({ ...row, sellerVkId: String(row.seller_vk_id || ''), sellerName: row.seller_vk_id === 'system' ? 'Система' : row.seller_vk_id, character: JSON.parse(row.character || '{}') })));
    });
  });
});

const econBasePrice = (income) => Math.max(100, Math.floor(Math.pow(Math.max(1, income), 3) * 0.07));
const econPrice = (ch) => Math.floor(econBasePrice(ch.income) * Math.pow(2.2, Math.min(ch.resaleCount || 0, 30)) * (ch.boughtBySelf ? 2.2 : 1));
const econNextIncome = (income) => Math.min(500, Math.max(1, Math.ceil(income * 1.3)));
const econUser = (req, res) => verifiedVkUser(req, res);
app.post('/api/admin/add-coins', (req, res) => {
  const vkId = econUser(req, res);
  const amount = Number(req.body?.amount);
  if (!isAdmin(vkId)) return res.status(403).json({ error: 'Доступ только для администратора' });
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1_000_000_000_000) return res.status(400).json({ error: 'Некорректная сумма' });
  db.run(`UPDATE players SET coins=coins+? WHERE vk_id=?`, [amount, vkId], function updateAdminBalance(updateErr) {
    if (updateErr) return res.status(500).json({ error: updateErr.message });
    if (this.changes === 0) return res.status(404).json({ error: 'Игрок не найден' });
    db.get(`SELECT coins FROM players WHERE vk_id=?`, [vkId], (getErr, row) => getErr ? res.status(500).json({ error: getErr.message }) : res.json({ success: true, coins: row.coins, added: amount }));
  });
});




app.post('/api/collect', (req, res) => {
  const vkId = econUser(req, res);
  const now = Date.now();
  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Игрок не найден' });
    const chars = JSON.parse(row.characters || '[]');
  const cap = row.is_donut_patron ? 36 : 24;
  const premiumMultiplier = row.premium ? 1.2 : 1;
  const donutMultiplier = row.is_donut_patron ? 1.2 : 1;
  const clanId = row.clan_id;
  const finishIncome = (clanBonus, adMultiplier) => {
    const baseIncome = chars.reduce((sum, ch) => sum + Number(ch.income || 0), 0);
    const income = baseIncome * premiumMultiplier * donutMultiplier * (1 + clanBonus / 100) * (row.owned_by_vk_id ? 0.5 : 1);
    const elapsed = Math.min(Math.max(0, now - (row.last_income_collect_at || now)), cap * 3600000);
    const gross = Math.floor(income * elapsed / 3600000 * adMultiplier);
    const taxRate = chars.length >= 1000 ? 0.05 : chars.length >= 500 ? 0.03 : chars.length >= 100 ? 0.01 : 0;
    const tax = Math.floor(gross * taxRate);
    const collected = gross - tax;
    db.run(`UPDATE players SET coins=coins+?, total_earned=total_earned+?, career_earned=COALESCE(career_earned,0)+?, income_collects=COALESCE(income_collects,0)+1, last_income_collect_at=?, ad_income_buff_expires_at=0 WHERE vk_id=?`, [collected, collected, collected, now, vkId], (updateErr) => {
      if (updateErr) return res.status(500).json({ error: updateErr.message });
      db.run(`INSERT INTO tax_transactions (vk_id,type,base_amount,tax_amount,created_at) VALUES (?,?,?,?,?)`, [vkId, 'income', gross, tax, now]);
      const clanTax = Math.floor(gross * 0.01);
      if (clanId && clanTax > 0) db.run(`UPDATE clans SET treasury=COALESCE(treasury,0)+? WHERE id=?`, [clanTax, clanId]);
      res.json({ collected, gross, tax, coins: row.coins + collected, lastIncomeCollectAt: now });
    });
  };
  const day = new Date(now).toISOString().slice(0, 10);
  const adMultiplier = row.ad_income_buff_expires_at > now && row.ad_views_day === day ? 1.5 : 1;
  if (!clanId) return finishIncome(0, adMultiplier);
  db.get(`SELECT level FROM clans WHERE id=?`, [clanId], (clanErr, clan) => finishIncome(!clanErr && clan ? Math.min(150, clan.level || 0) : 0, adMultiplier));

  });
});

app.post('/api/ad/reward', (req, res) => {
  const vkId = econUser(req, res); const now = Date.now(); const day = new Date(now).toISOString().slice(0, 10);
  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Игрок не найден' });
    const views = row.ad_views_day === day ? row.ad_views_today : 0;
    if (views >= 10) return res.status(429).json({ error: 'Дневной лимит рекламы исчерпан' });
    db.run(`UPDATE players SET ad_views_today=?, ad_views_day=?, ad_income_buff_expires_at=? WHERE vk_id=?`, [views + 1, day, now + 3600000, vkId], (updateErr) => updateErr ? res.status(500).json({ error: updateErr.message }) : res.json({ multiplier: 1.5, expiresAt: now + 3600000, viewsToday: views + 1 }));
  });
});
app.post('/api/character/buy', (req, res) => {
  const vkId = econUser(req, res); const lotId = String(req.body?.lotId || '');
  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, player) => {
    if (err || !player) return res.status(404).json({ error: 'Игрок не найден' });
    db.get(`SELECT * FROM market_lots WHERE id=? AND (status='active' OR status IS NULL OR status='')`, [lotId], (lotErr, lot) => {
      if (lotErr || !lot) return res.status(404).json({ error: 'Лот не найден' });
      const ch = JSON.parse(lot.character); const price = econPrice(ch); const chars = JSON.parse(player.characters || '[]');
      const maxCharacters = Math.min(50000, Math.max(1000, Number(player.max_characters) || 1000));
      if (chars.length >= maxCharacters) return res.status(400).json({ error: `Лимит: максимум ${maxCharacters}` });
      if (player.coins < price) return res.status(400).json({ error: 'Недостаточно монет', price });
      ch.ownerVkId = vkId; ch.ownerName = player.name; ch.income = econNextIncome(ch.income); ch.resaleCount = (ch.resaleCount || 0) + 1;
      db.serialize(() => {
        db.run('BEGIN IMMEDIATE TRANSACTION');
        db.run(`UPDATE players SET coins=coins-?, characters=?, workers_bought=COALESCE(workers_bought,0)+1 WHERE vk_id=?`, [price, JSON.stringify([...chars, ch]), vkId]);
        if (lot.seller_vk_id !== 'system') db.run(`UPDATE players SET coins=coins+? WHERE vk_id=?`, [Math.floor(econBasePrice(JSON.parse(lot.character).income) * 0.5), lot.seller_vk_id]);
        db.run(`UPDATE market_lots SET status='sold' WHERE id=?`, [lotId], (updateErr) => updateErr ? db.run('ROLLBACK', () => res.status(500).json({ error: updateErr.message })) : db.run('COMMIT', () => { ensureSystemMarketLots(); res.json({ success: true, paid: price, tax: 0, character: ch, coins: player.coins - price }); }));
      });
    });
  });
});

app.post('/api/character/sell', (req, res) => {
  const vkId = econUser(req, res); const charId = String(req.body?.charId || '');
  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Игрок не найден' });
    const chars = JSON.parse(row.characters || '[]'); const index = chars.findIndex((item) => item.id === charId);
    if (index < 0) return res.status(404).json({ error: 'Подданный не найден' });
    const character = chars[index]; const price = econPrice(character);
    if (price >= 20000000) return res.status(400).json({ error: 'Подданного с такой ценой нельзя выставить в общий список' });
    const lotId = `player-${vkId}-${charId}-${Date.now()}`;
    const remaining = chars.filter((item) => item.id !== charId);
    db.serialize(() => {
      db.run('BEGIN IMMEDIATE TRANSACTION');
      db.run(`UPDATE players SET characters=? WHERE vk_id=?`, [JSON.stringify(remaining), vkId]);
      db.run(`INSERT INTO market_lots (id,seller_vk_id,character,created_at) VALUES (?,?,?,?)`, [lotId, vkId, JSON.stringify(character), Date.now()], (insertErr) => {
        if (insertErr) return db.run('ROLLBACK', () => res.status(500).json({ error: insertErr.message }));
        db.run('COMMIT', () => res.json({ success: true, lotId, payout: 0 }));
      });
    });
  });
});

app.post('/api/character/give-away', (req, res) => {

  const vkId = econUser(req, res); const charId = String(req.body?.charId || '');
  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Игрок не найден' });
    const chars = JSON.parse(row.characters || '[]'); const ch = chars.find((item) => item.id === charId);
    if (!ch) return res.status(404).json({ error: 'Подданный не найден' });
    const price = econPrice(ch); const payout = price >= 500000 ? 0 : Math.floor(price * 0.2273 / (econJudgment() ? 2 : 1));
    db.run(`UPDATE players SET coins=coins+?, characters=? WHERE vk_id=?`, [payout, JSON.stringify(chars.filter((item) => item.id !== charId)), vkId], (updateErr) => updateErr ? res.status(500).json({ error: updateErr.message }) : res.json({ payout, isJudgmentDay: econJudgment(), coins: row.coins + payout }));
  });
});

app.post('/api/character/buyout-self', (req, res) => {
  const vkId = econUser(req, res);
  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Игрок не найден' });
    if (!row.owned_by_vk_id) return res.status(400).json({ error: 'Игрок свободен' });
    const price = Math.floor(econBasePrice(1) * 0.5);
    if (row.coins < price) return res.status(400).json({ error: 'Недостаточно монет', price });
    db.run(`UPDATE players SET coins=coins-?, owned_by_vk_id=NULL WHERE vk_id=?`, [price, vkId], (updateErr) => updateErr ? res.status(500).json({ error: updateErr.message }) : res.json({ paid: price, coins: row.coins - price }));
  });
});



app.post('/api/career/claim', (req, res) => {
  const vkId = econUser(req, res);
  const levels = [
    [0, 0, 0, 10000, 0], [500000, 10, 1000000, 50000, 5], [5000000, 50, 10000000, 250000, 10],
    [25000000, 100, 50000000, 1000000, 20], [100000000, 500, 250000000, 5000000, 50],
    [500000000, 1000, 1000000000, 25000000, 100], [2000000000, 2500, 5000000000, 100000000, 500],
  ];
  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Игрок не найден' });
    const level = row.career_level || 0; const next = levels[level];
    if (!next) return res.status(400).json({ error: 'Максимальный уровень уже получен' });
    const chars = JSON.parse(row.characters || '[]');
    if (row.coins < next[0] || chars.length < next[1] || row.total_earned < next[2]) return res.status(400).json({ error: 'Условия карьеры не выполнены' });
    db.run(`UPDATE players SET career_level=?, coins=coins+?, votes=votes+? WHERE vk_id=?`, [level + 1, next[3], next[4], vkId], (updateErr) => updateErr ? res.status(500).json({ error: updateErr.message }) : res.json({ success: true, careerLevel: level + 1, rewardCoins: next[3], rewardVotes: next[4], coins: row.coins + next[3], totalEarned: row.total_earned + next[3] }));
  });
});

  app.get('/api/top', (req, res) => {

  db.all(`SELECT vk_id, name, avatar, coins, total_earned, characters FROM players ORDER BY coins DESC LIMIT 50`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows.map(r => ({ ...r, characters: JSON.parse(r.characters || '[]') })));
  });
});

// Ежедневная награда хранится на сервере и начисляется атомарно.
app.post('/api/story/reward', (req, res) => {
  const vkId = econUser(req, res);
  if (!vkId) return;
  const now = Date.now();
  const reward = 600000;
  const cooldown = 60 * 60 * 1000;
  db.run(`UPDATE players SET coins=coins+?, total_earned=total_earned+?, last_story_share_at=? WHERE vk_id=? AND (last_story_share_at IS NULL OR last_story_share_at <= ?)`, [reward, reward, now, vkId, now - cooldown], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    if (!this.changes) return db.get(`SELECT last_story_share_at FROM players WHERE vk_id=?`, [vkId], (_getErr, row) => res.status(429).json({ error: 'Награда уже получена недавно', nextAvailableAt: Number(row?.last_story_share_at || now) + cooldown }));
    db.get(`SELECT coins, total_earned, last_story_share_at FROM players WHERE vk_id=?`, [vkId], (getErr, row) => getErr ? res.status(500).json({ error: getErr.message }) : res.json({ reward, coins: row.coins, totalEarned: row.total_earned, lastStoryShareAt: row.last_story_share_at, nextAvailableAt: now + cooldown }));
  });
});
// Ежедневная награда хранится на сервере и начисляется атомарно.
app.post('/api/daily-bonus', (req, res) => {
  const vkId = econUser(req, res);
  if (!vkId) return res.status(401).json({ error: 'Не удалось определить игрока' });

  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, player) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!player) return res.status(404).json({ error: 'Игрок не найден' });

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const lastClaim = Number(player.last_daily_bonus || 0);
    if (now - lastClaim < dayMs) {
      return res.status(400).json({ error: 'Бонус еще не готов', nextClaimAt: lastClaim + dayMs });
    }

    const previousStreak = Number(player.daily_streak || 0);
    const streak = now - lastClaim <= 48 * 60 * 60 * 1000 ? Math.min(previousStreak + 1, 7) : 1;
    const rewards = [10000, 25000, 50000, 100000, 250000, 500000, 1000000];
    const reward = rewards[streak - 1];

    db.run(
      `UPDATE players SET coins=coins+?, votes=votes+?, total_earned=total_earned+?, last_daily_bonus=?, daily_streak=? WHERE vk_id=? AND last_daily_bonus=?`,
      [reward, streak >= 3 ? (streak === 3 ? 5 : streak === 4 ? 5 : streak === 5 ? 10 : streak === 6 ? 15 : 50) : 0, reward, now, streak, vkId, lastClaim],
      function (updateErr) {
        if (updateErr) return res.status(500).json({ error: updateErr.message });
        if (!this.changes) return res.status(400).json({ error: 'Бонус уже был получен' });
        res.json({ success: true, reward, streak, coins: player.coins + reward, votes: player.votes + (streak >= 3 ? (streak === 3 ? 5 : streak === 4 ? 5 : streak === 5 ? 10 : streak === 6 ? 15 : 50) : 0), totalEarned: player.total_earned + reward, lastDailyBonus: now });
      },
    );
  });
});

// --- API КЛАНОВ ---

// Создание клана. Создатель автоматически становится лидером.
app.post('/api/clan/create', (req, res) => {
  const vkId = econUser(req, res);
  const { name, vkGroupId, avatarUrl } = req.body;
  if (!vkId || !name || !vkGroupId) return res.status(400).json({ error: 'Нужны пользователь VK, название и сообщество' });
  const clanId = Math.random().toString(36).slice(2, 8);
  const image = String(avatarUrl || `https://api.dicebear.com/7.x/shapes/svg?seed=${encodeURIComponent(vkGroupId)}`);

  db.get(`SELECT clan_id FROM players WHERE vk_id=?`, [vkId], (lookupErr, player) => {
    if (lookupErr) return res.status(500).json({ error: lookupErr.message });
    if (!player) return res.status(404).json({ error: 'Игрок не найден' });
    if (player.clan_id) return res.status(400).json({ error: 'Вы уже состоите в клане' });
    db.run(`INSERT INTO clans (id,name,vk_group_id,owner_vk_id,avatar_url) VALUES (?,?,?,?,?)`, [clanId, name.trim(), String(vkGroupId), vkId, image], (err) => {
      if (err) return res.status(500).json({ error: err.message });
      db.run(`UPDATE players SET clan_id=?, clan_role='leader', clan_joined_at=? WHERE vk_id=?`, [clanId, Date.now(), vkId], (updateErr) => updateErr ? res.status(500).json({ error: updateErr.message }) : res.json({ success: true, clanId, avatarUrl: image }));
    });
  });
});

app.post('/api/clan/join', (req, res) => {
  const vkId = econUser(req, res);
  const clanId = String(req.body?.clanId || '');
  if (!vkId || !clanId) return res.status(400).json({ error: 'Некорректные данные' });
  db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (playerErr, player) => {
    if (playerErr || !player) return res.status(404).json({ error: 'Игрок не найден' });
    if (player.clan_id) return res.status(400).json({ error: 'Вы уже состоите в клане' });
    db.get(`SELECT c.*, COUNT(p.vk_id) AS member_count FROM clans c LEFT JOIN players p ON p.clan_id=c.id WHERE c.id=? GROUP BY c.id`, [clanId], (clanErr, clan) => {
      if (clanErr || !clan) return res.status(404).json({ error: 'Клан не найден' });
      const limit = Number(clan.limit || 30);
      if (Number(clan.member_count) >= limit) return res.status(400).json({ error: 'В клане нет мест' });
      db.run(`UPDATE players SET clan_id=?, clan_role='member', clan_joined_at=? WHERE vk_id=?`, [clanId, Date.now(), vkId], (updateErr) => updateErr ? res.status(500).json({ error: updateErr.message }) : res.json({ success: true, clanId }));
    });
  });
});

app.post('/api/clan/leave', (req, res) => {
  const vkId = econUser(req, res);
  db.run(`UPDATE players SET clan_id=NULL, clan_role=NULL, clan_joined_at=0 WHERE vk_id=? AND clan_role!='leader'`, [vkId], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    if (!this.changes) return res.status(400).json({ error: 'Лидер не может выйти из клана' });
    res.json({ success: true });
  });
});

app.post('/api/clan/shop', (req, res) => {
  const vkId = econUser(req, res);
  const clanId = String(req.body?.clanId || '');
  const item = String(req.body?.item || '');
  if (item !== 'level_up' && item !== 'buff_income' && item !== 'buy_slot') return res.status(400).json({ error: 'Неизвестное улучшение' });
  db.get(`SELECT c.*, p.clan_role, p.coins FROM clans c JOIN players p ON p.clan_id=c.id WHERE c.id=? AND p.vk_id=?`, [clanId, vkId], (err, clan) => {
    if (err || !clan) return res.status(404).json({ error: 'Клан или игрок не найден' });
    if (clan.clan_role !== 'leader' && clan.clan_role !== 'deputy') return res.status(403).json({ error: 'Недостаточно прав' });
    const level = Number(clan.level || 0);
    const cost = item === 'level_up' ? Math.max(100000, (level + 1) * 100000) : item === 'buff_income' ? 300000 : 500000;
    if (clan.coins < cost) return res.status(400).json({ error: 'Недостаточно монет' });
    const update = item === 'level_up' ? `UPDATE clans SET level=COALESCE(level,0)+1, treasury=treasury-? WHERE id=?` : item === 'buff_income' ? `UPDATE clans SET active_buff=1, treasury=treasury-? WHERE id=?` : `UPDATE clans SET extra_members_bought=COALESCE(extra_members_bought,0)+1, treasury=treasury-? WHERE id=?`;
    db.run(update, [cost, clanId], (updateErr) => updateErr ? res.status(500).json({ error: updateErr.message }) : res.json({ success: true, cost }));
  });
});

app.get('/api/clans', (req, res) => {
    db.all(`SELECT c.*, COALESCE(SUM(p.total_earned),0) AS total_earned, COUNT(p.vk_id) AS member_count FROM clans c LEFT JOIN players p ON p.clan_id=c.id GROUP BY c.id ORDER BY total_earned DESC`, [], (err, rows) => {

    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// 6. Детали клана
app.get('/api/clan/:clanId', (req, res) => {
  const { clanId } = req.params;
  db.get(`SELECT * FROM clans WHERE id = ?`, [clanId], (err, clan) => {
    if (err || !clan) return res.status(404).json({ error: 'Клан не найден' });
    db.all(`SELECT vk_id, name, avatar, coins, characters, clan_role, clan_joined_at FROM players WHERE clan_id = ? ORDER BY coins DESC`, [clanId], (err, members) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({
        ...clan,
        members: members.map(m => ({ ...m, characters: JSON.parse(m.characters || '[]') }))
      });
    });
  });
});

const CAREER_TASKS = [['Первый работник','Купите 1 работника','workers',1],['Первый доход','Соберите доход 1 раз','collects',1],['Первые монеты','Заработайте 100 монет','earned',100],['Небольшая команда','Купите 3 работников','workers',3],['Регулярный сбор','Соберите доход 10 раз','collects',10],['Накопление','Заработайте 1 000 монет','earned',1000],['Большая команда','Купите 10 работников','workers',10],['Стабильная прибыль','Соберите доход 50 раз','collects',50],['Крупный штат','Купите 20 работников','workers',20],['Капитал','Заработайте 10 000 монет','earned',10000],['Опытный сборщик','Соберите доход 100 раз','collects',100],['Империя','Купите 50 работников','workers',50],['Магнат','Заработайте 100 000 монет','earned',100000],['Ветеран','Соберите доход 250 раз','collects',250],['Легенда','Купите 100 работников','workers',100],['Миллионер','Заработайте 1 000 000 монет','earned',1000000]];
function progressionFor(row) { let claimed = {}; let days = []; try { claimed = JSON.parse(row.career_tasks || '{}'); days = JSON.parse(row.advent_days || '[]'); } catch {} const values = { workers: Number(row.workers_bought || 0), collects: Number(row.income_collects || 0), earned: Number(row.career_earned || 0) }; const tasks = CAREER_TASKS.map(([title, description, type, target], i) => ({ id: i + 1, stage: Math.floor(i / 4) + 1, title, description, target, progress: Math.min(target, values[type]), completed: values[type] >= target })); const stages = Array.from({ length: 4 }, (_, i) => { const list = tasks.filter((t) => t.stage === i + 1); const completed = list.filter((t) => t.completed).length; return { id: i + 1, completed, total: list.length, claimed: Boolean(claimed[i + 1]), status: claimed[i + 1] ? 'claimed' : completed === list.length ? 'completed' : i === 0 || claimed[i] ? 'active' : 'locked', reward: 500 }; }); const coins = [500,750,1000,1500,2000,2500,3000,4000,5000,6000,7000,8000,9000,10000,12000,14000,16000,18000,20000,22000,24000,26000,28000,30000,35000,40000,45000,50000,60000,0]; return { tasks, stages, advent: { claimedDays: days, rewards: coins.map((value, i) => ({ day: i + 1, coins: value, item: [12,18,24,30].includes(i + 1) ? ['umbrella','whip','stone','frame'][[12,18,24,30].indexOf(i + 1)] : null })) } }; }
app.get('/api/progression', (req, res) => { const vkId = econUser(req, res); if (!vkId) return; db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, row) => err ? res.status(500).json({ error: err.message }) : !row ? res.status(404).json({ error: 'Игрок не найден' }) : res.json(progressionFor(row))); });
app.post('/api/career/stage/claim', (req, res) => { const vkId = econUser(req, res); const stage = Number(req.body?.stage); db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, row) => { if (err || !row) return res.status(404).json({ error: 'Игрок не найден' }); const p = progressionFor(row); const current = p.stages.find((s) => s.id === stage); if (!current || current.status !== 'completed') return res.status(400).json({ error: 'Этап не выполнен' }); const claimed = JSON.parse(row.career_tasks || '{}'); if (claimed[stage]) return res.status(400).json({ error: 'Сундук уже забран' }); claimed[stage] = true; db.run(`UPDATE players SET coins=coins+500, career_tasks=?, career_chests=COALESCE(career_chests,0)+1 WHERE vk_id=?`, [JSON.stringify(claimed), vkId], (e) => e ? res.status(500).json({ error: e.message }) : res.json({ reward: 500, coins: row.coins + 500, progression: progressionFor({ ...row, career_tasks: JSON.stringify(claimed) }) })); }); });
app.post('/api/advent/claim', (req, res) => { const vkId = econUser(req, res); const day = Number(req.body?.day); const today = new Date().toISOString().slice(0, 10); db.get(`SELECT * FROM players WHERE vk_id=?`, [vkId], (err, row) => { if (err || !row) return res.status(404).json({ error: 'Игрок не найден' }); const p = progressionFor(row); const expected = p.advent.claimedDays.length + 1; if (day !== expected) return res.status(400).json({ error: `Сначала заберите день ${expected}` }); if (String(row.advent_last_claim_date || '') === today) return res.status(400).json({ error: 'Следующая награда будет доступна после 00:00' }); const reward = p.advent.rewards[day - 1]; const days = [...p.advent.claimedDays, day]; db.run(`UPDATE players SET coins=coins+?, advent_days=?, advent_last_claim_date=? WHERE vk_id=?`, [reward.coins, JSON.stringify(days), today, vkId], (e) => e ? res.status(500).json({ error: e.message }) : res.json({ coins: reward.coins, item: reward.item, progression: progressionFor({ ...row, advent_days: JSON.stringify(days), advent_last_claim_date: today }) })); }); });


const port = Number(process.env.PORT) || 3000;

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`🚀 Сервер слушает 0.0.0.0:${port}; PORT=${process.env.PORT || '3000'}`);
  console.log(`🗄️ База данных: ${configuredDbPath}`);
});
function shutdown(signal) {
  console.log(`Получен ${signal}, завершаю сервер`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 10000).unref();
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));



});

