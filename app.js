
let currentFolderId = null;
let cachedFolders = [];
let calcData = null;

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/login.html';
}

// ====== TẢI CÂY THƯ MỤC ======
async function loadFolders() {
  const res = await fetch('/api/folders');
  cachedFolders = await res.json();
  
  const tree = document.getElementById('tree-folders');
  tree.innerHTML = '';

  const roots = cachedFolders.filter(f => !f.parent_id);
  
  roots.forEach(root => {
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="folder-item ${root.id === currentFolderId ? 'active' : ''}" onclick="selectFolder(${root.id}, '${root.name}')">
        <span>📁 ${root.name}</span>
        <button onclick="event.stopPropagation(); delFolder(${root.id})" style="border:none; background:none; color:red; cursor:pointer; font-weight:bold;">X</button>
      </div>
    `;
    
    const children = cachedFolders.filter(f => f.parent_id === root.id);
    if (children.length > 0) {
      const ul = document.createElement('ul');
      children.forEach(child => {
        const childLi = document.createElement('li');
        childLi.className = 'sub-folder';
        childLi.innerHTML = `
          <div class="folder-item ${child.id === currentFolderId ? 'active' : ''}" onclick="selectFolder(${child.id}, '${child.name}')">
            <span>└ 📄 ${child.name}</span>
            <button onclick="event.stopPropagation(); delFolder(${child.id})" style="border:none; background:none; color:red; cursor:pointer; font-weight:bold;">X</button>
          </div>
        `;
        ul.appendChild(childLi);
      });
      li.appendChild(ul);
    }
    tree.appendChild(li);
  });
}

async function createFolder() {
  const name = document.getElementById('folder-name').value;
  if(!name) return alert('Nhập tên thư mục!');
  
  let parent_id = null;
  if (currentFolderId) {
    const currentFolder = cachedFolders.find(f => f.id === currentFolderId);
    if (currentFolder && !currentFolder.parent_id) {
      parent_id = currentFolderId; 
    }
  }

  await fetch('/api/folders', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, parent_id })
  });
  document.getElementById('folder-name').value = '';
  loadFolders();
}

async function delFolder(id) {
  if(confirm('Xóa thư mục này sẽ xóa toàn bộ dữ liệu bên trong. Tiếp tục?')) {
    await fetch('/api/folders/' + id, { method: 'DELETE' });
    if(currentFolderId === id) {
      currentFolderId = null;
      document.getElementById('no-folder').classList.remove('hidden');
      document.getElementById('folder-detail').classList.add('hidden');
    }
    loadFolders();
  }
}

// ====== CHỌN THƯ MỤC ======
function selectFolder(id, name) {
  currentFolderId = id;
  document.getElementById('no-folder').classList.add('hidden');
  document.getElementById('folder-detail').classList.remove('hidden');
  document.getElementById('current-folder-title').textContent = "Thư mục: " + name;
  loadFolders();
  loadSavedData();
  cancelCalc();
}

// ====== TÍNH TOÁN ======
async function calculate() {
  const plants = parseFloat(document.getElementById('c-plants').value);
  const kg_min = parseFloat(document.getElementById('c-kg-min').value);
  const kg_unit = document.getElementById('c-kg-unit').value;
  const rate = parseFloat(document.getElementById('c-rate').value);
  const rate_unit = document.getElementById('c-rate-unit').value;
  const price = parseFloat(document.getElementById('c-price').value);
  const norm = parseFloat(document.getElementById('c-norm').value);
  const norm_unit = document.getElementById('c-norm-unit').value;
  const qty = parseInt(document.getElementById('c-qty').value);

  if(!plants || !kg_min || !rate || !price || !norm || !qty) {
    return alert('Vui lòng nhập đầy đủ các thông số!');
  }

  // Quy đổi tất cả về đơn vị chuẩn (Kg và Mét)
  const kgConverted = kg_unit === 'g' ? kg_min / 1000 : kg_min;
  const rateConverted = rate_unit === 'cm' ? rate / 100 : rate;
  const normConverted = norm_unit === 'cm' ? norm / 100 : norm;

  const res = await fetch('/api/calculate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ 
      plants, 
      kg_min: kgConverted, 
      kg_max: kgConverted, // Lấy giá trị min làm chuẩn
      rate_m: rateConverted, 
      price_per_kg: price, 
      norm: normConverted, 
      target_qty: qty 
    })
  });
  const data = await res.json();

  calcData = {
    folder_id: currentFolderId,
    fabric_name: document.getElementById('c-fabric-name').value || 'Vải không tên',
    total_kg: data.total_kg,
    total_meters: data.total_meters,
    total_price: data.total_price,
    target_qty: qty,
    cost_per_unit: data.cost_per_unit,
    norm: normConverted
  };

  document.getElementById('res-kg').textContent = data.total_kg + ' Kg';
  document.getElementById('res-m').textContent = data.total_meters + ' m';
  document.getElementById('res-price').textContent = parseInt(data.total_price).toLocaleString() + ' VNĐ';
  document.getElementById('res-max').textContent = data.max_products + ' bộ';
  document.getElementById('res-cost').textContent = data.cost_per_unit.toLocaleString() + ' VNĐ';

  const warn = document.getElementById('res-warning');
  if(data.is_enough) {
    warn.textContent = `(Đủ vải để làm ${qty} bộ)`;
    warn.className = 'success-text';
  } else {
    warn.textContent = `(THIẾU VẢI! Kho chỉ đủ làm tối đa ${data.max_products} bộ)`;
    warn.className = 'error-text';
  }

  document.getElementById('calc-result').classList.remove('hidden');
}

function cancelCalc() {
  calcData = null;
  document.getElementById('calc-result').classList.add('hidden');
}

// ====== LƯU DỮ LIỆU ======
async function saveFabricAndProduct() {
  if(!calcData) return;

  const fabricRes = await fetch('/api/fabrics', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      folder_id: calcData.folder_id,
      name: calcData.fabric_name,
      total_kg: calcData.total_kg,
      total_meters: calcData.total_meters,
      total_price: calcData.total_price
    })
  });
  const fabric = await fabricRes.json();

  await fetch('/api/products', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      folder_id: calcData.folder_id,
      fabric_id: fabric.id,
      name: calcData.fabric_name,
      norm_per_unit: calcData.norm,
      target_qty: calcData.target_qty,
      cost_per_unit: calcData.cost_per_unit
    })
  });

  cancelCalc();
  loadSavedData();
  document.querySelectorAll('.input-group input').forEach(i => i.value = '');
}

// ====== TẢI DỮ LIỆU ĐÃ LƯU ======
async function loadSavedData() {
  if(!currentFolderId) return;
  const res = await fetch('/api/products/' + currentFolderId);
  const prods = await res.json();
  
  const fabRes = await fetch('/api/fabrics/' + currentFolderId);
  const fabrics = await fabRes.json();

  const tbody = document.getElementById('tb-saved-data');
  tbody.innerHTML = prods.map(p => {
    const fab = fabrics.find(f => f.id === p.fabric_id) || {};
    return `
      <tr>
        <td>${p.name}</td>
        <td>${fab.total_kg || 0} kg</td>
        <td>${fab.total_meters || 0} m</td>
        <td>${parseInt(fab.total_price || 0).toLocaleString()} đ</td>
        <td>${p.target_qty} bộ</td>
        <td style="color:red; font-weight:bold;">${p.cost_per_unit.toLocaleString()} đ</td>
        <td><button onclick="delProduct(${p.id})" style="background:#ffcccc; border:1px solid #000; cursor:pointer;">Xóa</button></td>
      </tr>
    `;
  }).join('');
}

async function delProduct(id) {
  if(confirm('Xóa dữ liệu này?')) {
    await fetch('/api/products/' + id, { method: 'DELETE' });
    loadSavedData();
  }
}

// ====== XUẤT FILE CSV ======
function exportData() {
  if(!currentFolderId) return alert('Chọn thư mục trước khi xuất!');
  const rows = document.querySelectorAll('#tb-saved-data tr');
  if(rows.length === 0) return alert('Không có dữ liệu để xuất!');

  let csv = "Tên Vải,Tổng Kg,Tổng Mét,Tổng Tiền (VNĐ),Số Bộ,Tiền/Bộ (VNĐ)\n";
  rows.forEach(row => {
    const cols = row.querySelectorAll('td');
    if(cols.length >= 6) {
      csv += `"${cols[0].innerText}","${cols[1].innerText}","${cols[2].innerText}","${cols[3].innerText}","${cols[4].innerText}","${cols[5].innerText}"\n`;
    }
  });

  const blob = new Blob(["\uFEFF"+csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "DuLieuDuAn.csv";
  link.click();
}

// Khởi chạy
loadFolders();
