let currentFolderId = null;
let currentFolderName = "";
let cachedFolders = [];
let calcData = null;
let cachedEmployees = [];
let selectedDays = [];

// ==================== CHUYỂN TAB ====================
function switchTab(tab) {
  document.getElementById('tab-project').classList.add('hidden');
  document.getElementById('tab-hr').classList.add('hidden');
  document.getElementById('tab-btn-project').style.background = '#fff';
  document.getElementById('tab-btn-hr').style.background = '#fff';

  if(tab === 'project') {
    document.getElementById('tab-project').classList.remove('hidden');
    document.getElementById('tab-btn-project').style.background = '#ccc';
  } else {
    document.getElementById('tab-hr').classList.remove('hidden');
    document.getElementById('tab-btn-hr').style.background = '#ccc';
    loadEmployees();
  }
}

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/login.html';
}

// ==================== PHẦN DỰ ÁN CẮT MAY ====================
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
    if (currentFolder && !currentFolder.parent_id) parent_id = currentFolderId; 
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

function selectFolder(id, name) {
  currentFolderId = id;
  currentFolderName = name;
  document.getElementById('no-folder').classList.add('hidden');
  document.getElementById('folder-detail').classList.remove('hidden');
  document.getElementById('current-folder-title').textContent = "Thư mục: " + name;
  loadFolders();
  loadSavedData();
  cancelCalc();
}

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

  if(!plants || !kg_min || !rate || !price || !norm || !qty) return alert('Vui lòng nhập đầy đủ các thông số!');

  const kgConverted = kg_unit === 'g' ? kg_min / 1000 : kg_min;
  const rateConverted = rate_unit === 'cm' ? rate / 100 : rate;
  const normConverted = norm_unit === 'cm' ? norm / 100 : norm;

  const res = await fetch('/api/calculate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plants, kg_min: kgConverted, kg_max: kgConverted, rate_m: rateConverted, price_per_kg: price, norm: normConverted, target_qty: qty })
  });
  const data = await res.json();

  calcData = {
    folder_id: currentFolderId,
    fabric_name: document.getElementById('c-fabric-name').value || 'Vải không tên',
    total_kg: data.total_kg, total_meters: data.total_meters, total_price: data.total_price,
    target_qty: qty, cost_per_unit: data.cost_per_unit, norm: normConverted,
    plants: plants, kg_input: kg_min, rate: rate, price: price
  };

  document.getElementById('res-kg').textContent = data.total_kg + ' Kg';
  document.getElementById('res-m').textContent = data.total_meters + ' m';
  document.getElementById('res-price').textContent = parseInt(data.total_price).toLocaleString() + ' VNĐ';
  document.getElementById('res-max').textContent = data.max_products + ' bộ';
  document.getElementById('res-cost').textContent = data.cost_per_unit.toLocaleString() + ' VNĐ';
  const warn = document.getElementById('res-warning');
  
  if(data.is_enough) {
    warn.textContent = `(Đủ vải để làm ${qty} bộ)`; warn.className = 'success-text';
  } else {
    warn.textContent = `(THIẾU VẢI! Kho chỉ đủ làm tối đa ${data.max_products} bộ)`; warn.className = 'error-text';
  }
  document.getElementById('calc-result').classList.remove('hidden');
}

function cancelCalc() {
  calcData = null;
  document.getElementById('calc-result').classList.add('hidden');
}

async function saveFabricAndProduct() {
  if(!calcData) return;
  const fabricRes = await fetch('/api/fabrics', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folder_id: calcData.folder_id, name: calcData.fabric_name, total_kg: calcData.total_kg, total_meters: calcData.total_meters, total_price: calcData.total_price })
  });
  const fabric = await fabricRes.json();
  await fetch('/api/products', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folder_id: calcData.folder_id, fabric_id: fabric.id, name: calcData.fabric_name, norm_per_unit: calcData.norm, target_qty: calcData.target_qty, cost_per_unit: calcData.cost_per_unit })
  });
  cancelCalc(); loadSavedData();
  document.querySelectorAll('.input-group input').forEach(i => i.value = '');
}

async function loadSavedData() {
  if(!currentFolderId) return;
  const res = await fetch('/api/products/' + currentFolderId);
  const prods = await res.json();
  const fabRes = await fetch('/api/fabrics/' + currentFolderId);
  const fabrics = await fabRes.json();

  document.getElementById('tb-saved-data').innerHTML = prods.map(p => {
    const fab = fabrics.find(f => f.id === p.fabric_id) || {};
    return `
      <tr>
        <td>${p.name}</td><td>${fab.total_kg || 0} kg</td><td>${fab.total_meters || 0} m</td>
        <td>${parseInt(fab.total_price || 0).toLocaleString()} đ</td><td>${p.target_qty} bộ</td>
        <td style="color:red; font-weight:bold;">${p.cost_per_unit.toLocaleString()} đ</td>
        <td><button onclick="delProduct(${p.id})" style="background:#ffcccc; border:1px solid #000; cursor:pointer; padding:5px;">Xóa</button></td>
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

// ==================== HÀM XUẤT FILE DỰ ÁN ====================
async function exportProjectToTXT() {
  if(!currentFolderId) return alert('Vui lòng chọn một dự án trước khi xuất file!');
  
  // Lấy dữ liệu từ API
  const resProds = await fetch('/api/products/' + currentFolderId);
  const prods = await resProds.json();
  const resFabs = await fetch('/api/fabrics/' + currentFolderId);
  const fabs = await resFabs.json();

  if(prods.length === 0) return alert('Dự án này chưa có dữ liệu để xuất!');

  // Tạo nội dung file text
  let textContent = `BÁO CÁO DỰ ÁN MAY MẶC\n`;
  textContent += `Tên dự án: ${currentFolderName}\n`;
  textContent += `Ngày xuất file: ${new Date().toLocaleString('vi-VN')}\n`;
  textContent += `--------------------------------------------------\n\n`;

  textContent += `BẢNG TỔNG HỢP VẬT TƯ & ĐỊNH MỨC:\n`;
  
  // Tạo định dạng cột (giống excel)
  textContent += `Tên Vải | Tổng Kg | Tổng Mét | Tổng Tiền (VNĐ) | Số Bộ Cắt | Tiền/Bộ (VNĐ)\n`;
  textContent += `-------------------------------------------------------------------------\n`;

  prods.forEach(p => {
    const fab = fabs.find(f => f.id === p.fabric_id) || {};
    textContent += `${p.name} | ${fab.total_kg || 0} | ${fab.total_meters || 0} | ${parseInt(fab.total_price || 0).toLocaleString('vi-VN')} | ${p.target_qty} | ${p.cost_per_unit.toLocaleString('vi-VN')}\n`;
  });

  textContent += `\n--------------------------------------------------\n`;
  textContent += `* Ghi chú: File này có thể mở bằng Notepad hoặc Excel để xem chi tiết.\n`;

  // Tạo file và tự động tải xuống
  const blob = new Blob(["\uFEFF" + textContent], { type: 'text/plain;charset=utf-8' });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `DuAn_${currentFolderName.replace(/\s+/g, '_')}.txt`;
  link.click();
}

// ==================== PHẦN NHÂN CÔNG ====================
async function loadEmployees() {
  const res = await fetch('/api/employees');
  cachedEmployees = await res.json();
  
  const tbody = document.getElementById('tb-employees');
  if (cachedEmployees.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Chưa có nhân viên nào</td></tr>';
  } else {
    tbody.innerHTML = cachedEmployees.map(e => `
      <tr>
        <td>${e.name}</td>
        <td>${e.base_salary.toLocaleString()} VNĐ</td>
        <td><button onclick="deleteEmployee(${e.id})" style="background:#ffcccc; border:1px solid #000; cursor:pointer; padding:5px; font-weight:bold;">Xóa</button></td>
      </tr>
    `).join('');
  }

  const sel = document.getElementById('hr-employee');
  sel.innerHTML = '<option value="">-- Chọn nhân viên --</option>' + cachedEmployees.map(e => 
    `<option value="${e.id}" data-salary="${e.base_salary}">${e.name}</option>`
  ).join('');
  
  if(!document.getElementById('hr-month').value) {
    const now = new Date();
    document.getElementById('hr-month').value = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  }
  loadSalaryHistory();
}

async function addEmployee() {
  const name = document.getElementById('emp-name').value;
  const salary = parseFloat(document.getElementById('emp-salary').value);
  if(!name || !salary) return alert('Vui lòng nhập tên và lương!');
  
  await fetch('/api/employees', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, base_salary: salary })
  });
  document.getElementById('emp-name').value = '';
  document.getElementById('emp-salary').value = '';
  loadEmployees();
}

async function deleteEmployee(id) {
  if(confirm('Bạn có chắc chắn muốn xóa nhân viên này? Toàn bộ lịch sử lương của họ cũng sẽ bị xóa.')) {
    await fetch('/api/employees/' + id, { method: 'DELETE' });
    loadEmployees(); 
    renderCalendar(); 
  }
}

function renderCalendar() {
  const monthVal = document.getElementById('hr-month').value;
  const empId = document.getElementById('hr-employee').value;
  if(!monthVal || !empId) {
    document.getElementById('calendar-container').style.display = 'none';
    return;
  }

  document.getElementById('calendar-container').style.display = 'block';
  selectedDays = []; 
  
  const [year, month] = monthVal.split('-').map(Number);
  const totalDays = new Date(year, month, 0).getDate();
  
  const daysContainer = document.getElementById('calendar-days');
  daysContainer.innerHTML = '';
  
  for (let i = 1; i <= totalDays; i++) {
    const div = document.createElement('div');
    div.textContent = i;
    div.style.cssText = 'padding:10px; border:1px solid #000; cursor:pointer; background:#fff; font-weight:bold;';
    div.onclick = () => {
      if(selectedDays.includes(i)) {
        selectedDays = selectedDays.filter(d => d !== i);
        div.style.background = '#fff';
        div.style.color = '#000';
      } else {
        selectedDays.push(i);
        div.style.background = '#99ff99';
        div.style.color = '#000';
      }
      calcSalary();
    };
    daysContainer.appendChild(div);
  }

  const baseSalary = parseInt(document.getElementById('hr-employee').selectedOptions[0].dataset.salary);
  document.getElementById('res-base').textContent = baseSalary.toLocaleString() + ' VNĐ';
  document.getElementById('res-total-days').textContent = totalDays;
  document.getElementById('res-worked').textContent = 0;
  document.getElementById('res-off').textContent = totalDays;
  document.getElementById('res-total-salary').textContent = 0;
}

function calcSalary() {
  const monthVal = document.getElementById('hr-month').value;
  const empId = document.getElementById('hr-employee').value;
  if(!monthVal || !empId) return;

  const [year, month] = monthVal.split('-').map(Number);
  const totalDays = new Date(year, month, 0).getDate();
  
  const baseSalary = parseInt(document.getElementById('hr-employee').selectedOptions[0].dataset.salary);
  const bonus = parseFloat(document.getElementById('hr-bonus').value) || 0;
  
  const worked = selectedDays.length;
  const off = totalDays - worked;
  
  const dailyRate = baseSalary / totalDays;
  const totalSalary = (dailyRate * worked) + bonus;

  document.getElementById('res-worked').textContent = worked;
  document.getElementById('res-off').textContent = off;
  document.getElementById('res-bonus').textContent = bonus.toLocaleString() + ' VNĐ';
  document.getElementById('res-total-salary').textContent = Math.round(totalSalary).toLocaleString() + ' VNĐ';
}

async function saveSalary() {
  const monthVal = document.getElementById('hr-month').value;
  const empId = document.getElementById('hr-employee').value;
  if(!monthVal || !empId) return alert('Chọn tháng và nhân viên!');
  if(selectedDays.length === 0) return alert('Chưa chọn ngày công nào!');

  const totalSalaryStr = document.getElementById('res-total-salary').textContent.replace(/[^0-9]/g, '');
  const bonus = parseFloat(document.getElementById('hr-bonus').value) || 0;

  await fetch('/api/salary/save', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      employee_id: empId, month_year: monthVal, worked_days: selectedDays.length,
      bonus: bonus, total_salary: parseInt(totalSalaryStr)
    })
  });
  alert('Đã lưu bảng lương!');
  loadSalaryHistory();
}

async function loadSalaryHistory() {
  const monthVal = document.getElementById('hr-month').value;
  if(!monthVal) return;
  const res = await fetch('/api/salary/' + monthVal);
  const history = await res.json();
  
  document.getElementById('tb-salary-history').innerHTML = history.map(h => `
    <tr>
      <td>${h.month_year}</td>
      <td>${h.employee_name}</td>
      <td>${h.worked_days} ngày</td>
      <td>${h.bonus.toLocaleString()} đ</td>
      <td style="color:blue; font-weight:bold;">${h.total_salary.toLocaleString()} đ</td>
    </tr>
  `).join('');
}

// Khởi chạy
switchTab('project');
loadFolders();
