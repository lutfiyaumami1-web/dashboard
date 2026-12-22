const STORAGE_KEY = "scaftrack_items_role_v1";
const ADMIN_USER = "admin";
const ADMIN_PASS = "admin123";

const DEFAULT_DATA = [
  { id: 1, name: "Standard", project: "Gudang Utama", status: "Disewa", total: 420, rented: 310, maintenance: 15 },
  { id: 2, name: "Jack Base", project: "Proyek Menara A", status: "Disewa", total: 380, rented: 290, maintenance: 10 },
  { id: 3, name: "Aluminium Stairway", project: "Gudang Utama", status: "Tersedia", total: 45, rented: 18, maintenance: 2 },
  { id: 4, name: "Ledger", project: "Proyek Jembatan Timur", status: "Disewa", total: 640, rented: 510, maintenance: 20 },
  { id: 5, name: "Transom", project: "Gudang Barat", status: "Tersedia", total: 320, rented: 140, maintenance: 12 },
  { id: 6, name: "Toeboard Bracket", project: "Proyek Menara A", status: "Perawatan", total: 210, rented: 95, maintenance: 35 },
  { id: 7, name: "Platform Bracket", project: "Gudang Utama", status: "Tersedia", total: 180, rented: 70, maintenance: 8 },
  { id: 8, name: "Diagonal Brace", project: "Proyek Jembatan Timur", status: "Disewa", total: 300, rented: 245, maintenance: 10 },
  { id: 9, name: "Tie Bar", project: "Gudang Barat", status: "Perawatan", total: 250, rented: 120, maintenance: 28 }
];

function cloneDefault() {
  return JSON.parse(JSON.stringify(DEFAULT_DATA));
}

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.warn("Gagal membaca localStorage:", err);
  }
  return cloneDefault();
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scaffoldingData));
  } catch (err) {
    console.warn("Gagal menyimpan ke localStorage:", err);
  }
}

let scaffoldingData = loadData();
let isAdmin = false;
let currentFilter = "all";
let currentSearch = "";
let sortConfig = { key: null, direction: "desc" };

let stockChartInstance = null;
let statusChartInstance = null;

function getAvailable(item) {
  return Math.max(0, item.total - item.rented - (item.maintenance || 0));
}

function applyRoleUI() {
  const roleBadge = document.getElementById("roleBadge");
  const subtitle = document.getElementById("headerSubtitle");
  const loginBtn = document.getElementById("loginBtn");
  const searchInput = document.getElementById("searchInput");

  document.querySelectorAll(".admin-only").forEach((el) => {
    el.classList.toggle("hidden", !isAdmin);
  });

  loginBtn.classList.toggle("hidden", isAdmin);

  if (isAdmin) {
    roleBadge.textContent = "Mode Admin";
    roleBadge.className = "role-badge admin";
    subtitle.textContent = "Kelola stok komponen, ubah/hapus data langsung, dan pantau status sewa";
    searchInput.placeholder = "Cari komponen atau proyek...";
  } else {
    roleBadge.textContent = "Mode Pelanggan";
    roleBadge.className = "role-badge customer";
    subtitle.textContent = "Cek ketersediaan stok 9 komponen scaffolding secara langsung";
    searchInput.placeholder = "Cari nama komponen...";
  }

  renderAll();
}

function getFilteredData() {
  let result = scaffoldingData.filter((item) => {
    const matchFilter = currentFilter === "all" || item.status === currentFilter;
    const keyword = currentSearch.toLowerCase();
    const matchSearch = isAdmin
      ? item.name.toLowerCase().includes(keyword) || item.project.toLowerCase().includes(keyword)
      : item.name.toLowerCase().includes(keyword);
    return matchFilter && matchSearch;
  });

  if (sortConfig.key) {
    result = [...result].sort((a, b) => {
      const valA = sortConfig.key === "available" ? getAvailable(a) : a[sortConfig.key];
      const valB = sortConfig.key === "available" ? getAvailable(b) : b[sortConfig.key];
      return sortConfig.direction === "asc" ? valA - valB : valB - valA;
    });
  }

  return result;
}

function renderKPIs(data) {
  const total = data.reduce((sum, i) => sum + i.total, 0);
  const rented = data.reduce((sum, i) => sum + i.rented, 0);
  const maintenance = data.reduce((sum, i) => sum + (i.maintenance || 0), 0);
  const available = data.reduce((sum, i) => sum + getAvailable(i), 0);
  const pct = total > 0 ? Math.round((rented / total) * 100) : 0;

  document.getElementById("kpiTotal").textContent = total.toLocaleString("id-ID");
  document.getElementById("kpiCount").textContent = `${data.length} jenis komponen`;
  document.getElementById("kpiRented").textContent = rented.toLocaleString("id-ID");
  document.getElementById("kpiRentedPct").textContent = `${pct}% terpakai`;
  document.getElementById("kpiAvailable").textContent = available.toLocaleString("id-ID");
  document.getElementById("kpiMaintenance").textContent = maintenance.toLocaleString("id-ID");

  return { rented, available, maintenance };
}

function renderTable(data) {
  const tbody = document.getElementById("tableBody");
  const colCount = isAdmin ? 7 : 3;

  if (data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${colCount}" style="text-align:center;color:#64748b;">Data tidak ditemukan.</td></tr>`;
    return;
  }

  tbody.innerHTML = data
    .map((item) => {
      if (!isAdmin) {
        return `
          <tr>
            <td><strong>${item.name}</strong></td>
            <td><span class="status-pill status-${item.status}">${item.status}</span></td>
            <td><strong>${getAvailable(item)} unit</strong></td>
          </tr>
        `;
      }

      return `
        <tr>
          <td><strong>${item.name}</strong></td>
          <td>${item.project}</td>
          <td><span class="status-pill status-${item.status}">${item.status}</span></td>
          <td>${item.total}</td>
          <td>${item.rented}</td>
          <td>${getAvailable(item)}</td>
          <td>
            <button class="btn-edit" type="button" onclick="openEditModal(${item.id})">Edit</button>
            <button class="btn-delete" type="button" onclick="deleteItem(${item.id})">Hapus</button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderCharts(data, summary) {
  if (!isAdmin || typeof Chart === "undefined") return;

  if (stockChartInstance) stockChartInstance.destroy();
  if (statusChartInstance) statusChartInstance.destroy();

  const stockCtx = document.getElementById("stockChart").getContext("2d");
  stockChartInstance = new Chart(stockCtx, {
    type: "bar",
    data: {
      labels: data.map((i) => i.name),
      datasets: [
        { label: "Disewa", data: data.map((i) => i.rented), backgroundColor: "#0284c7", borderRadius: 5 },
        { label: "Tersedia", data: data.map((i) => getAvailable(i)), backgroundColor: "#38bdf8", borderRadius: 5 }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
  });

  const statusCtx = document.getElementById("statusChart").getContext("2d");
  statusChartInstance = new Chart(statusCtx, {
    type: "doughnut",
    data: {
      labels: ["Disewa", "Tersedia", "Perawatan"],
      datasets: [
        { data: [summary.rented, summary.available, summary.maintenance], backgroundColor: ["#16a34a", "#0284c7", "#f59e0b"] }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });
}

function renderAll() {
  const filtered = getFilteredData();
  const summary = renderKPIs(filtered);
  renderTable(filtered);
  renderCharts(filtered, summary);
}

// Login & Logout Admin
const loginModalOverlay = document.getElementById("loginModalOverlay");
const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");

function closeLoginModal() {
  loginModalOverlay.classList.add("hidden");
  loginForm.reset();
  loginError.classList.add("hidden");
}

document.getElementById("loginBtn").addEventListener("click", () => {
  loginError.classList.add("hidden");
  loginModalOverlay.classList.remove("hidden");
});
document.getElementById("closeLoginBtn").addEventListener("click", closeLoginModal);
document.getElementById("cancelLoginBtn").addEventListener("click", closeLoginModal);

loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const user = document.getElementById("loginUser").value.trim();
  const pass = document.getElementById("loginPass").value;

  if (user === ADMIN_USER && pass === ADMIN_PASS) {
    isAdmin = true;
    closeLoginModal();
    applyRoleUI();
  } else {
    loginError.classList.remove("hidden");
  }
});

document.getElementById("logoutBtn").addEventListener("click", () => {
  isAdmin = false;
  applyRoleUI();
});

// Modal Tambah / Edit (Khusus Admin)
const modalOverlay = document.getElementById("modalOverlay");
const modalTitle = document.getElementById("modalTitle");
const itemForm = document.getElementById("itemForm");

function closeModal() {
  modalOverlay.classList.add("hidden");
  itemForm.reset();
  document.getElementById("editId").value = "";
}

document.getElementById("openAddModalBtn").addEventListener("click", () => {
  if (!isAdmin) return;
  modalTitle.textContent = "Tambah Data Komponen";
  document.getElementById("editId").value = "";
  document.getElementById("inputName").value = "";
  document.getElementById("inputProject").value = "";
  document.getElementById("inputStatus").value = "Tersedia";
  document.getElementById("inputTotal").value = 50;
  document.getElementById("inputRented").value = 20;
  document.getElementById("inputMaintenance").value = 0;
  modalOverlay.classList.remove("hidden");
});

window.openEditModal = function (id) {
  if (!isAdmin) return;
  const target = scaffoldingData.find((item) => item.id === id);
  if (!target) return;

  modalTitle.textContent = `Edit — ${target.name}`;
  document.getElementById("editId").value = target.id;
  document.getElementById("inputName").value = target.name;
  document.getElementById("inputProject").value = target.project;
  document.getElementById("inputStatus").value = target.status;
  document.getElementById("inputTotal").value = target.total;
  document.getElementById("inputRented").value = target.rented;
  document.getElementById("inputMaintenance").value = target.maintenance || 0;
  modalOverlay.classList.remove("hidden");
};

window.deleteItem = function (id) {
  if (!isAdmin) return;
  scaffoldingData = scaffoldingData.filter((item) => item.id !== id);
  saveData();
  renderAll();
};

itemForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!isAdmin) return;

  const editId = document.getElementById("editId").value;
  const name = document.getElementById("inputName").value.trim();
  const project = document.getElementById("inputProject").value.trim();
  const status = document.getElementById("inputStatus").value;
  const total = Math.max(1, Number(document.getElementById("inputTotal").value));
  const maintenance = Math.max(0, Number(document.getElementById("inputMaintenance").value));
  const rented = Math.max(0, Math.min(total - maintenance, Number(document.getElementById("inputRented").value)));

  if (!name || !project) return;

  if (editId) {
    const idx = scaffoldingData.findIndex((item) => item.id === Number(editId));
    if (idx !== -1) {
      scaffoldingData[idx] = { ...scaffoldingData[idx], name, project, status, total, rented, maintenance };
    }
  } else {
    const nextId = scaffoldingData.length ? Math.max(...scaffoldingData.map((i) => i.id)) + 1 : 1;
    scaffoldingData.unshift({ id: nextId, name, project, status, total, rented, maintenance });
  }

  saveData();
  closeModal();
  renderAll();
});

document.getElementById("closeModalBtn").addEventListener("click", closeModal);
document.getElementById("cancelModalBtn").addEventListener("click", closeModal);

document.getElementById("resetBtn").addEventListener("click", () => {
  if (!isAdmin) return;
  scaffoldingData = cloneDefault();
  saveData();
  renderAll();
});

document.querySelectorAll("#filterTabs .tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#filterTabs .tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    renderAll();
  });
});

document.getElementById("searchInput").addEventListener("input", (e) => {
  currentSearch = e.target.value;
  renderAll();
});

document.querySelectorAll("th.sortable").forEach((th) => {
  th.addEventListener("click", () => {
    const key = th.dataset.sort;
    if (sortConfig.key === key) {
      sortConfig.direction = sortConfig.direction === "asc" ? "desc" : "asc";
    } else {
      sortConfig.key = key;
      sortConfig.direction = "desc";
    }
    renderAll();
  });
});

applyRoleUI();