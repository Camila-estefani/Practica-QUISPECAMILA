const express = require('express');
const { Pool } = require('pg');

const app = express();
app.use(express.json());

const VERSION = process.env.APP_VERSION || '1.0.0';

const pool = new Pool({
  host:     process.env.DB_HOST     || 'db',
  port:     parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME     || 'andes',
  user:     process.env.DB_USER     || 'postgres',
  password: process.env.DB_PASSWORD || 'changeme',
});

// Inicializar tabla si no existe
async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id      SERIAL PRIMARY KEY,
      name    VARCHAR(200) NOT NULL,
      price   NUMERIC(10,2) NOT NULL,
      stock   INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  console.log('DB ready');
}

// ─── Health ───────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', version: VERSION }));
app.get('/ready', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ready' });
  } catch (err) {
    res.status(503).json({ status: 'not ready', error: err.message });
  }
});

// ─── Endpoints ────────────────────────────────────────────────────────────────
app.get('/api/products', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM products ORDER BY id');
    res.json({ version: VERSION, products: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB error' });
  }
});

app.post('/api/products', async (req, res) => {
  const { name, price, stock = 0 } = req.body;
  if (!name || price === undefined) {
    return res.status(400).json({ error: 'name and price are required' });
  }
  try {
    const { rows } = await pool.query(
      'INSERT INTO products (name, price, stock) VALUES ($1, $2, $3) RETURNING *',
      [name, price, stock]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB error' });
  }
});

const PORT = parseInt(process.env.PORT || '3000');

initDb()
  .then(() => {
    app.listen(PORT, () => console.log(`API listening on :${PORT} — v${VERSION}`));
  })
  .catch(err => {
    console.error('Failed to init DB:', err);
    process.exit(1);
  });
