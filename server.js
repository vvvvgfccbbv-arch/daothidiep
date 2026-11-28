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

app.get('/', requireAuth, (req, res) => res.sendFile(__dirname + '/public/index.html'));
app.get('/login.html', (req, res) => res.sendFile(__dirname + '/public/login.html'));
app.use(express.static('public', { index: false }));

// API Dự án
app.get('/api/projects', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM projects ORDER BY id DESC').all());
});
app.post('/api/projects', requireAuth, (req, res) => {
  const info = db.prepare('INSERT INTO projects (name) VALUES (?)').run(req.body.name);
  res.json({ id: info.lastInsertRowid });
});
app.delete('/api/projects/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM projects WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// API Vải (Trong dự án)
app.get('/api/fabrics/:projectId', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM fabrics WHERE project_id=?').all(req.params.projectId));
});
app.post('/api/fabrics', requireAuth, (req, res) => {
  const { project_id, name, material, kg, meters, price } = req.body;
  const info = db.prepare('INSERT INTO fabrics (project_id, name, material, kg, meters, price) VALUES (?,?,?,?,?,?)')
    .run(project_id, name, material, kg, meters, price);
  res.json({ id: info.lastInsertRowid });
});
app.delete('/api/fabrics/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM fabrics WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// API Sản phẩm (Định mức)
app.get('/api/products/:projectId', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT p.*, f.name as fabric_name, f.price, f.meters 
    FROM products p JOIN fabrics f ON p.fabric_id = f.id 
    WHERE p.project_id=?
  `).all(req.params.projectId);
  res.json(rows);
});
app.post('/api/products', requireAuth, (req, res) => {
  const { project_id, fabric_id, name, norm_per_unit, target_qty } = req.body;
  const info = db.prepare('INSERT INTO products (project_id, fabric_id, name, norm_per_unit, target_qty) VALUES (?,?,?,?,?)')
    .run(project_id, fabric_id, name, norm_per_unit, target_qty);
  res.json({ id: info.lastInsertRowid });
});
app.delete('/api/products/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM products WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// API Tính toán
app.post('/api/calculate', requireAuth, (req, res) => {
  const { fabric_id, norm_per_unit, target_qty } = req.body;
  const fabric = db.prepare('SELECT * FROM fabrics WHERE id=?').get(fabric_id);
  if(!fabric) return res.status(404).json({error: 'Không tìm thấy vải'});
  
  const totalMetersNeeded = norm_per_unit * target_qty;
  
  // Tính giá mỗi mét (Nếu có số mét thì chia, nếu không thì ước lượng)
  let pricePerMeter = 0;
  if (fabric.meters > 0) {
    pricePerMeter = fabric.price / fabric.meters;
  } else if (fabric.kg > 0) {
    // Nếu chưa có số mét mà chỉ có kg, ước lượng xấp xỉ (giả sử 1kg = 2m)
    pricePerMeter = fabric.price / (fabric.kg * 2); 
  }

  const costPerProduct = pricePerMeter * norm_per_unit;

  res.json({
    totalMetersNeeded,
    pricePerMeter,
    costPerProduct,
    availableMeters: fabric.meters,
    isEnough: fabric.meters >= totalMetersNeeded
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server chạy tại cổng ${PORT}`));