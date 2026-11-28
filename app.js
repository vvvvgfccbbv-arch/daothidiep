let currentProjectId = null;
let cachedFabrics = [];
let tempCalcData = null; // Lưu kết quả tạm để chờ bấm Lưu

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/login.html';
}

// ====== TẢI CÂY THƯ MỤC DỰ ÁN ======
async function loadProjects() {
  const res = await fetch('/api/projects');
  const projects = await res.json();
  const html = projects.map(p => `
    <li class="tree-item ${p.id === currentProjectId ? 'active' : ''}" onclick="selectProject(${p.id}, '${p.name}')">
      <span>📄 ${p.name}</span>
      <button class="btn-del-sm" onclick="event.stopPropagation(); delProject(${p.id})">X</button>
    </li>
  `).join('');
  document.getElementById('tree-projects').innerHTML = html;
}

document.getElementById('form-proj').onsubmit = async (e) => {
  e.preventDefault();
  const name = document.getElementById('prj-name').value;
  await fetch('/api/projects', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name })
  });
  e.target.reset();
  loadProjects();
};

async function delProject(id) {
  if(confirm('Xóa dự án này sẽ xóa toàn bộ vải và sản phẩm bên trong. Chắc chắn?')) {
    await fetch('/api/projects/' + id, { method: 'DELETE' });
    if(currentProjectId === id) {
      currentProjectId = null;
      document.getElementById('no-project').classList.remove('hidden');
      document.getElementById('project-detail').classList.add('hidden');
    }
    loadProjects();
  }
}

// ====== CHỌN DỰ ÁN ======
async function selectProject(id, name) {
  currentProjectId = id;
  document.getElementById('no-project').classList.add('hidden');
  document.getElementById('project-detail').classList.remove('hidden');
  document.getElementById('current-prj-title').textContent = "Dự án: " + name;
  loadProjects(); // Cập nhật highlight
  await loadFabrics();
  await loadProducts();
  cancelCalc(); // Ẩn bảng tính
}

// ====== QUẢN LÝ VẢI ======
async function loadFabrics() {
  if (!currentProjectId) return;
  const res = await fetch('/api/fabrics/' + currentProjectId);
  cachedFabrics = await res.json();
  
  document.getElementById('tb-fabrics').innerHTML = cachedFabrics.map(f => `
    <tr>
      <td>${f.name}</td>
      <td>${f.material}</td>
      <td>${f.kg} kg</td>
      <td>${f.meters} m</td>
      <td>${f.price.toLocaleString()} đ</td>
      <td><button class="btn-del-sm" onclick="delFabric(${f.id})">Xóa</button></td>
    </tr>
  `).join('');

  document.getElementById('c-fabric').innerHTML = cachedFabrics.map(f => 
    `<option value="${f.id}">${f.name} (${f.meters}m - ${f.price.toLocaleString()}đ)</option>`
  ).join('');
}

document.getElementById('form-fabric').onsubmit = async (e) => {
  e.preventDefault();
  await fetch('/api/fabrics', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      project_id: currentProjectId,
      name: document.getElementById('f-name').value,
      material: document.getElementById('f-mat').value,
      kg: document.getElementById('f-kg').value,
      meters: document.getElementById('f-m').value || 0,
      price: document.getElementById('f-price').value
    })
  });
  e.target.reset();
  loadFabrics();
};

async function delFabric(id) {
  if(confirm('Xóa cuộn vải này?')) {
    await fetch('/api/fabrics/' + id, { method: 'DELETE' });
    loadFabrics();
    loadProducts();
  }
}

// ====== TÍNH TOÁN & LƯU SẢN PHẨM ======
document.getElementById('form-calc').onsubmit = async (e) => {
  e.preventDefault();
  const fabric_id = document.getElementById('c-fabric').value;
  const name = document.getElementById('c-prod-name').value;
  const norm = document.getElementById('c-norm').value;
  const qty = document.getElementById('c-qty').value;

  const res = await fetch('/api/calculate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fabric_id, norm_per_unit: norm, target_qty: qty })
  });
  
  const data = await res.json();
  
  tempCalcData = { fabric_id, name, norm_per_unit: norm, target_qty: qty };

  document.getElementById('res-meters').textContent = data.totalMetersNeeded.toFixed(2);
  document.getElementById('res-cost').textContent = Math.round(data.costPerProduct).toLocaleString() + ' VNĐ';
  
  const warn = document.getElementById('res-warning');
  if(data.isEnough) {
    warn.textContent = `(Kho có ${data.availableMeters}m - Đủ vải để làm)`;
    warn.style.color = 'green';
  } else {
    warn.textContent = `(Kho chỉ có ${data.availableMeters}m - THIẾU VẢI!)`;
    warn.style.color = 'red';
  }

  document.getElementById('calc-result').classList.remove('hidden');
};

async function saveProduct() {
  if(!tempCalcData) return;
  await fetch('/api/products', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_id: currentProjectId, ...tempCalcData })
  });
  document.getElementById('form-calc').reset();
  cancelCalc();
  loadProducts();
}

function cancelCalc() {
  tempCalcData = null;
  document.getElementById('calc-result').classList.add('hidden');
}

async function loadProducts() {
  if (!currentProjectId) return;
  const res = await fetch('/api/products/' + currentProjectId);
  const prods = await res.json();
  
  document.getElementById('tb-products').innerHTML = prods.map(p => {
    // Ước tính chi phí hiển thị lại
    let pricePerM = 0;
    if(p.meters > 0) pricePerM = p.price / p.meters;
    else pricePerM = p.price / ((p.kg || 1) * 2); // Ước lượng 1kg=2m
    const cost = pricePerM * p.norm_per_unit;

    return `
      <tr>
        <td>${p.name}</td>
        <td>${p.fabric_name}</td>
        <td>${p.norm_per_unit} m</td>
        <td>${p.target_qty} bộ</td>
        <td>${Math.round(cost).toLocaleString()} đ</td>
        <td><button class="btn-del-sm" onclick="delProduct(${p.id})">Xóa</button></td>
      </tr>
    `;
  }).join('');
}

async function delProduct(id) {
  if(confirm('Xóa sản phẩm này?')) {
    await fetch('/api/products/' + id, { method: 'DELETE' });
    loadProducts();
  }
}

// ====== XUẤT FILE CSV (MỞ BẰNG EXCEL) ======
function exportData() {
  if(cachedFabrics.length === 0) return alert('Chưa có dữ liệu để xuất!');
  
  let csv = "Tên Vải,Chất Liệu,Kg,Mét,Tổng Tiền (VNĐ)\n";
  cachedFabrics.forEach(f => {
    csv += `"${f.name}","${f.material}",${f.kg},${f.meters},${f.price}\n`;
  });
  
  const blob = new Blob(["\uFEFF"+csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "DuLieuKhoVai.csv";
  link.click();
}

// Khởi chạy
loadProjects();