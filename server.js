const express = require('express');
const bcrypt = require('bcryptjs');
const cookieSession = require('cookie-session');
const db = require('./database');
const app = express();

app.use(express.json());
app.use(cookieSession({
  name: 'diep_session',
  keys: [process.env.SESSION_SECRET || 'chuoi-bi-mat-mac-dinh-123'],
  maxAge: 7 * 24 * 60 * 60 * 1000
}));

const USERNAME = process.env.APP_USER || 'Diep1988@';
const PASSWORD_HASH = process.env.APP_PASS_HASH || bcrypt.hashSync(process.env.APP_PASS || 'Diep151988@', 10);

function requireAuth(req, res, next) {
  if (req.session && req.session.loggedIn) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Chưa đăng nhập' });
  return res.redirect('/login.html');
}

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (username === USERNAME && bcrypt.compareSync(password, PASSWORD_HASH)) {
    req.session.loggedIn = true;
    res.json({ ok: true });
  } else {
    res.status(401).json({ error: 'Sai tài khoản hoặc mật khẩu' });
  }
});

app.post('/api/logout', (req, res) => { req.session = null; res.json({ ok: true }); });

app.get('/', requireAuth, (req, res) => res.sendFile(__dirname + '/index.html'));
app.get('/login.html', (req, res) => res.sendFile(__dirname + '/login.html'));
app.use(express.static(__dirname, { index: false }));

// --- API THƯ MỤC (FOLDER) ---
app.get('/api/folders', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM folders ORDER BY name').all());
});
app.post('/api/folders', requireAuth, (req, res) => {
  const { name, parent_id } = req.body;
  const info = db.prepare('INSERT INTO folders (name, parent_id) VALUES (?, ?)').run(name, parent_id || null);
  res.json({ id: info.lastInsertRowid });
});
app.delete('/api/folders/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM folders WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// --- API VẢI (THEO THƯ MỤC) ---
app.get('/api/fabrics/:folderId', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM fabrics WHERE folder_id=?').all(req.params.folderId));
});
app.post('/api/fabrics', requireAuth, (req, res) => {
  const { folder_id, name, total_kg, total_meters, total_price } = req.body;
  const info = db.prepare('INSERT INTO fabrics (folder_id, name, total_kg, total_meters, total_price) VALUES (?,?,?,?,?)')
    .run(folder_id, name, total_kg, total_meters, total_price);
  res.json({ id: info.lastInsertRowid });
});
app.delete('/api/fabrics/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM fabrics WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// --- API TÍNH TOÁN & SẢN PHẨM ---
app.get('/api/products/:folderId', requireAuth, (req, res) => {
  res.json(db.prepare(`
    SELECT p.*, f.name as fabric_name 
    FROM products p JOIN fabrics f ON p.fabric_id = f.id 
    WHERE p.folder_id=?
  `).all(req.params.folderId));
});
app.post('/api/calculate', requireAuth, (req, res) => {
  const { plants, kg_min, kg_max, rate_m, price_per_kg, norm, target_qty } = req.body;
  
  const avg_kg = (parseFloat(kg_min) + parseFloat(kg_max)) / 2;
  const total_kg = plants * avg_kg;
  const total_meters = total_kg * rate_m;
  const total_price = total_kg * price_per_kg;
  
  const max_products = Math.floor(total_meters / norm);
  const actual_products = target_qty ? Math.min(target_qty, max_products) : max_products;
  
  const cost_per_unit = total_price / actual_products;

  res.json({
    total_kg: total_kg.toFixed(2),
    total_meters: total_meters.toFixed(2),
    total_price: total_price,
    max_products: max_products,
    actual_products: actual_products,
    cost_per_unit: Math.round(cost_per_unit),
    is_enough: max_products >= target_qty
  });
});
app.post('/api/products', requireAuth, (req, res) => {
  const { folder_id, fabric_id, name, norm_per_unit, target_qty, cost_per_unit } = req.body;
  db.prepare('INSERT INTO products (folder_id, fabric_id, name, norm_per_unit, target_qty, cost_per_unit) VALUES (?,?,?,?,?,?)')
    .run(folder_id, fabric_id, name, norm_per_unit, target_qty, cost_per_unit);
  res.json({ ok: true });
});
app.delete('/api/products/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM products WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server chạy tại cổng ${PORT}`));
