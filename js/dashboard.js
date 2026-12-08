/* =========================================================
   GOJAK TECHOPS
   DASHBOARD - PUBLIC DATA PROTECTION
   ========================================================= */

(function () {
  "use strict";

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const state = {
    computers: [],
    printers: [],
    maintenance: [],

    // Sumber data khusus kartu Monitoring Jadwal Maintenance.
    scheduleComputers: [],
    schedulePrinters: [],
    scheduleMaintenance: [],

    archiveCounts: { computers: 0, printers: 0 },
    loading: false
  };

  let schedulePage = 0;
  let activityPage = 0;

  // =======================================================
  // UTILITAS
  // =======================================================

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

    function iconSvg(name) {
    const iconNames = {
      computer: "computer",
      printer: "printer",
      maintenance: "maintenance",
      connection: "connectivity"
    };

    return window.TechOpsIcons
      ? window.TechOpsIcons.render(iconNames[name] || name)
      : "";
  }

  function arr(value) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.items)) return value.items;
    return [];
  }

  function dateOf(value) {
    if (!value) return null;
    if (value instanceof Date) return isNaN(value) ? null : value;

    const s = String(value).trim();
    if (!s) return null;

    let m = s.match(
      /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
    );

    if (m) {
      return new Date(
        +m[3], +m[2] - 1, +m[1],
        +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)
      );
    }

    m = s.match(
      /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
    );

    if (m) {
      return new Date(
        +m[1], +m[2] - 1, +m[3],
        +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)
      );
    }

    const d = new Date(s);
    return isNaN(d) ? null : d;
  }

  function yearOf(value) {
    const s = String(value ?? "").trim();
    const m = s.match(/^(19|20)\d{2}$/);
    if (m) return Number(m[0]);

    const d = dateOf(value);
    return d ? d.getFullYear() : null;
  }

  function fmtDate(value) {
    const d = dateOf(value);

    return d
      ? new Intl.DateTimeFormat("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric"
        }).format(d)
      : "Tanggal tidak tersedia";
  }

  function fmtDateTime(value) {
    const d = dateOf(value);

    return d
      ? new Intl.DateTimeFormat("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit"
        }).format(d)
      : "Waktu tidak tersedia";
  }

  function typeOf(value) {
    const s = String(value || "").trim().toLowerCase();

    if (["komputer", "computer", "pc"].includes(s)) {
      return "komputer";
    }

    if (s === "printer") return "printer";
    return "";
  }

  function archived(row) {
    return String(row?.status || "").trim().toLowerCase() === "arsip";
  }

   function activityDate(row) {
     return row?.created_at || row?.["Waktu Dibuat"] || row?.Tanggal || null;
   }

  function keyOf(type, serial, name) {
    const t = typeOf(type);
    const id = String(serial || name || "").trim().toUpperCase();
    return t && id ? `${t}|${id}` : "";
  }
function maintenanceDeviceKey(type, serial, name) {
  const t = typeOf(type);
  const s = String(serial || "").trim().toUpperCase();
  const n = String(name || "").trim().toUpperCase();

  if (!t || (!s && !n)) return "";

  return JSON.stringify([t, s, n]);
}
   
  function activityType(row) {
    return String(
      row?.jenis_kegiatan || row?.kegiatan || ""
    ).trim().toLowerCase();
  }

  // =======================================================
  // STATUS KONEKSI
  // =======================================================

  function setOnline(online) {
    document.querySelectorAll(
      ".system-indicator .status-dot, .system-card .status-dot"
    ).forEach(dot => {
      dot.classList.toggle("dashboard-offline", !online);
    });

    const label = $(".dashboard-connection-label");

    if (label) {
      label.textContent = online ? "Online" : "Tidak terhubung";
    }
  }

  // =======================================================
  // KONTROL DATA PUBLIK / ADMIN
  // =======================================================

  function isDashboardAdmin() {
    try {
      return Boolean(
        window.TechOpsAPI &&
        typeof TechOpsAPI.isAuthenticated === "function" &&
        TechOpsAPI.isAuthenticated()
      );
    } catch (error) {
      return false;
    }
  }

  // =======================================================
  // TIMEOUT API
  // =======================================================

  function timeout(promise, label) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(label + " tidak merespons."));
      }, 20000);

      promise.then(
        value => {
          clearTimeout(timer);
          resolve(value);
        },
        error => {
          clearTimeout(timer);
          reject(error);
        }
      );
    });
  }

  // =======================================================
  // MEMUAT DATA
  // =======================================================
async function loadData() {
  if (!window.TechOpsAPI) {
    throw new Error("TechOpsAPI belum tersedia.");
  }

  const includeArchived = TechOpsAPI.isAuthenticated();

  const result = await Promise.all([
    timeout(
      TechOpsAPI.get("computers.list", { includeArchived }),
      "Data komputer"
    ),
    timeout(
      TechOpsAPI.get("printers.list", { includeArchived }),
      "Data printer"
    ),
    timeout(
      TechOpsAPI.get("maintenance.list"),
      "Data maintenance"
    ),
    timeout(
      TechOpsAPI.get("inventory.archiveCounts"),
      "Data arsip"
    )
  ]);

  // Data yang sama digunakan oleh seluruh komponen Dashboard.
  // Backend menentukan apakah respons berupa data Admin atau publik.
  state.computers = arr(result[0]);
  state.printers = arr(result[1]);
  state.maintenance = arr(result[2]);

  state.archiveCounts = {
    computers: Number(result[3]?.computers || 0),
    printers: Number(result[3]?.printers || 0)
  };

  // Sumber data jadwal mengikuti hak akses yang sama.
  state.scheduleComputers = state.computers;
  state.schedulePrinters = state.printers;
  state.scheduleMaintenance = state.maintenance;

  setOnline(true);
}


  // =======================================================
  // STRUKTUR DASHBOARD
  // =======================================================

  function ensureLayout() {
    const page = $("#page-dashboard");
    if (!page) return;

    const grid = $(".dashboard-grid", page);

    if (grid) {
      grid.innerHTML = `
          <article class="stat-card dash-stat computer">
          <div class="stat-icon blue">${iconSvg("computer")}</div>
          <div class="stat-info">
            <span>Total Komputer</span>
            <div style="display:flex;align-items:baseline;gap:8px">
              <strong id="totalComputers">—</strong>
              <span style="color:var(--green);font-size:11px;font-weight:600">Aktif</span>
            </div>
            <small>
              ${iconSvg("plus")} <b id="computerAcquired">—</b> Baru
              <i>·</i>
              ${iconSvg("trash")} <b id="computerArchived">—</b> Arsip
            </small>
          </div>
        </article>

        <article class="stat-card dash-stat printer">
          <div class="stat-icon teal">${iconSvg("printer")}</div>
          <div class="stat-info">
            <span>Total Printer</span>
            <div style="display:flex;align-items:baseline;gap:8px">
              <strong id="totalPrinters">—</strong>
              <span style="color:var(--green);font-size:11px;font-weight:600">Aktif</span>
            </div>
            <small>
              ${iconSvg("plus")} <b id="printerAcquired">—</b> Baru
              <i>·</i>
              ${iconSvg("trash")} <b id="printerArchived">—</b> Arsip
            </small>
          </div>
        </article>

        <article class="stat-card dash-stat maintenance">
          <div class="stat-icon purple">${iconSvg("maintenance")}</div>
          <div class="stat-info">
            <span>Total Maintenance</span>
            <strong id="totalMaintenance">—</strong>
            <small>
              <b id="totalCare">—</b> Perawatan
              <i>·</i>
              <b id="totalRepair">—</b> Perbaikan
            </small>
          </div>
        </article>

        <article class="stat-card dash-stat connection">
          <div class="stat-icon green">${iconSvg("connection")}</div>
          <div class="stat-info">
            <span>Koneksi</span>
            <strong class="dashboard-connection-label">Memeriksa...</strong>
            <small>Postgres | Supabase</small>
          </div>
        </article>
      `;
    }

    const lower = $(".dashboard-lower-grid", page);
    if (!lower) return;

    lower.innerHTML = `
      <article class="glass-card dash-panel">
        <div class="card-heading">
          <div>
            <h3>Monitoring Perangkat</h3>
            <p>Jumlah komputer dan printer pada setiap unit</p>
          </div>
        </div>
        <div id="unitMonitoring"></div>
      </article>

      <article class="glass-card dash-panel">
        <div class="card-heading">
          <div>
            <h3>Monitoring Jadwal</h3>
            <p>Jadwal perawatan terdekat di setiap perangkat</p>
          </div>
        </div>
        <div id="dashboardSchedules"></div>
      </article>

      <article class="glass-card dash-panel">
        <div class="card-heading">
          <div>
            <h3>Aktivitas Terbaru</h3>
            <p>Catatan perawatan dan perbaikan perangkat | max 25 Unit</p>
          </div>
        </div>
        <div id="latestMaintenance"></div>
      </article>

      <article class="glass-card dash-panel">
        <div class="card-heading">
          <div>
            <h3>Kondisi Perangkat</h3>
            <p>Monitoring kondisi komputer dan printer</p>
          </div>
        </div>
        <div id="dashboardConditions"></div>
      </article>
    `;
  }

  // =======================================================
  // RINGKASAN PERANGKAT
  // =======================================================

  function renderStats() {
    const computers = state.computers.filter(row => !archived(row));
    const printers = state.printers.filter(row => !archived(row));
    const maintenance = state.maintenance;
    const year = new Date().getFullYear();

    $("#totalComputers").textContent = computers.length;
    $("#totalPrinters").textContent = printers.length;
    $("#totalMaintenance").textContent = maintenance.length;

    $("#computerAcquired").textContent =
      computers.filter(row => yearOf(row.tahun) === year).length;

    $("#printerAcquired").textContent =
      printers.filter(row => yearOf(row.ftp) === year).length;

    $("#computerArchived").textContent = state.archiveCounts.computers;
    $("#printerArchived").textContent = state.archiveCounts.printers;

    $("#totalCare").textContent =
      maintenance.filter(row => activityType(row) === "perawatan").length;

    $("#totalRepair").textContent =
      maintenance.filter(row => activityType(row) === "perbaikan").length;

    setOnline(true);
  }

  // =======================================================
  // MONITORING UNIT
  // =======================================================

  function renderUnits() {
    const map = new Map();

    function getComputerUnit(row) {
      const candidates = [
        row?.kode_unit,
        row?.kodeUnit,
        row?.unit,
        row?.Unit
      ];

      for (const candidate of candidates) {
        const value = String(candidate || "").trim();

        if (value && !value.includes("*")) {
          return value.split("-")[0].trim();
        }
      }

      const pengguna = String(
        row?.pengguna || row?.Pengguna || ""
      ).trim();

      if (
        pengguna &&
        !pengguna.includes("*") &&
        pengguna.includes("-")
      ) {
        return pengguna.split("-")[0].trim();
      }

      return "";
    }

    function add(raw, type) {
      const value = String(raw || "").trim();
      if (!value) return;

      const label = value
        .split("-")[0]
        .trim()
        .toLocaleUpperCase("id-ID");

      if (!label) return;

      if (!map.has(label)) {
        map.set(label, {
          label,
          computers: 0,
          printers: 0
        });
      }

      map.get(label)[type]++;
    }

    state.computers
      .filter(row => !archived(row))
      .forEach(row => add(getComputerUnit(row), "computers"));

    state.printers
      .filter(row => !archived(row))
      .forEach(row => add(row.unit || row.Unit, "printers"));

    const rows = [...map.values()].sort(
      (a, b) => a.label.localeCompare(b.label, "id")
    );

    const container = $("#unitMonitoring");
    if (!container) return;

    container.innerHTML = rows.length
      ? `
        <div class="dashboard-unit-grid">
          ${rows.map(unit => `
            <div class="dashboard-unit-card">
              <strong>${esc(unit.label)}</strong>
              <div class="dashboard-unit-counts">
                <span class="unit-computer">
                  ${iconSvg("computer")}
                  <b>${unit.computers}</b>
                </span>
                <span class="unit-printer">
                  ${iconSvg("printer")}
                  <b>${unit.printers}</b>
                </span>
              </div>
            </div>
          `).join("")}
        </div>
      `
      : `
        <div class="dashboard-empty">Belum ada data unit.</div>
      `;
  }

  // =======================================================
  // PENCARIAN DATA INVENTARIS
  // =======================================================

  function inventoryDevices(
    computers = state.computers,
    printers = state.printers
  ) {
    return [
      ...computers.map(row => ({
        type: "komputer",
        serial: row.serial || "",
        name: row.komputer || "",
        model: row.model || row.Model || "",
        merek: row.manufacturer || row.merek || row.Merek || ""
      })),

      ...printers.map(row => ({
        type: "printer",
        serial: row.serial || "",
        name: row.unit || "",
        model: row.model || row.Model || "",
        merek: row.merek || row.Merek || row.manufacturer || ""
      }))
    ];
  }

  function inventoryMap(
    computers = state.computers,
    printers = state.printers
  ) {
    const map = new Map();

    inventoryDevices(computers, printers).forEach(device => {
      const serialKey = keyOf(device.type, device.serial, "");
      const nameKey = keyOf(device.type, "", device.name);

      if (serialKey) map.set(serialKey, device);

      if (nameKey && !map.has(nameKey)) {
        map.set(nameKey, device);
      }
    });

    return map;
  }

  function findInventoryDevice(row, map) {
    const type = typeOf(row?.jenis_aset);
    if (!type) return null;

    const serialKey = keyOf(type, row?.serial, "");

    if (serialKey && map.has(serialKey)) {
      return map.get(serialKey);
    }

    const nameKey = keyOf(type, "", row?.nama_aset);

    if (nameKey && map.has(nameKey)) {
      return map.get(nameKey);
    }

    return null;
  }

  function getDeviceModel(row, map) {
  const inventory = findInventoryDevice(row, map);
  const type = typeOf(row?.jenis_aset);

   if (type === "komputer") {
     return String(inventory?.model || "").trim();
   }
      
  return String(
    row?.model ||
    row?.Model ||
    inventory?.model ||
    ""
  ).trim();
}
  // =======================================================
  // AKTIVITAS MAINTENANCE TERBARU
  // =======================================================
  
function renderActivities(map) {
  // Ambil maksimal 25 aktivitas terbaru.
  const allRows = state.maintenance
    .map(row => ({
      row,
      date: dateOf(activityDate(row))
    }))
    .sort((a, b) =>
      (b.date?.getTime() || 0) -
      (a.date?.getTime() || 0)
    )
    .slice(0, 25);

  // Pagination: 5 aktivitas per halaman.
  const perPage = 5;
  const totalPages = Math.ceil(allRows.length / perPage);

  activityPage = Math.min(
    activityPage,
    Math.max(0, totalPages - 1)
  );

  const startIndex = activityPage * perPage;
  const endIndex = Math.min(
    startIndex + perPage,
    allRows.length
  );

  const rows = allRows.slice(startIndex, endIndex);

  // const adminView = isDashboardAdmin();

  // Informasi halaman dan tombol navigasi.
  

const pagination = allRows.length
  ? `
    <div class="dashboard-condition-footer flex-between">
      <small>
        Menampilkan ${startIndex + 1}–${endIndex}
        dari ${allRows.length} aktivitas
      </small>

      ${
        totalPages > 1
          ? `
            <div class="pagination-controls">
              <button
                type="button"
                class="pagination-button"
                id="activityPrev"
                aria-label="Halaman sebelumnya"
                title="Sebelumnya"
                ${activityPage === 0 ? "disabled" : ""}
              >
                ${window.TechOpsIcons.render("back")}
              </button>

              <button
                type="button"
                class="pagination-button"
                id="activityNext"
                aria-label="Halaman berikutnya"
                title="Berikutnya"
                ${activityPage >= totalPages - 1 ? "disabled" : ""}
              >
                ${window.TechOpsIcons.render("next")}
              </button>
            </div>
          `
          : ""
      }
    </div>
  `
  : "";

  const container = $("#latestMaintenance");
  if (!container) return;

  container.innerHTML = rows.length
    ? `
      <div class="dashboard-activity-list">
       ${rows.map(({ row, date }) => {
  


  const type = typeOf(row.jenis_aset);

  const name =
    row.nama_aset ||
    (type === "printer" ? "Printer" : "Komputer");

  const device = findInventoryDevice(row, map);

  const brand =
    device?.merek ||
    row.manufacturer ||
    row.merek ||
    row.Merek ||
    name;

  const model =
    getDeviceModel(row, map) ||
    "Model tidak tersedia";

  const serial = row.serial || "";

  const detail = [model, serial]
    .filter(Boolean)
    .map(esc)
    .join(" · ");

  const activity =
    row.jenis_kegiatan ||
    row.kegiatan ||
    "Maintenance";

  return `
    <div class="dashboard-schedule-item dashboard-activity-item">
      <div>
        <strong>
          ${iconSvg(type === "printer" ? "printer" : "computer")}
          ${esc(brand)} · ${detail}
        </strong>
        <small>
          ${esc(activity)} ·
          ${esc(row.kondisi || "Kondisi belum diisi")} ·
          ${esc(fmtDateTime(date))}
        </small>
      </div>
    </div>
  `;      
          
}).join("")}
      </div>

      ${pagination}
    `
    : `
      <div class="dashboard-empty">
        Belum ada aktivitas Maintenance.
      </div>
    `;

  // Navigasi halaman sebelumnya.
  $("#activityPrev")?.addEventListener("click", () => {
    if (activityPage > 0) {
      activityPage--;
      renderActivities(map);
    }
  });

  // Navigasi halaman berikutnya.
  $("#activityNext")?.addEventListener("click", () => {
    if (activityPage < totalPages - 1) {
      activityPage++;
      renderActivities(map);
    }
  });
}

  // =======================================================
  // CATATAN MAINTENANCE TERBARU PER PERANGKAT
  // =======================================================

  function latestMaintenanceMap(
    filter,
    maintenanceRows = state.maintenance
  ) {
    const map = new Map();

    maintenanceRows
      .map(row => ({
        row,
        activity: dateOf(row.Tanggal),
        created: dateOf(row["Waktu Dibuat"]),
        fallback: dateOf(activityDate(row))
      }))
      .filter(item =>
        item.fallback &&
        (!filter || filter(item.row))
      )
      .sort((a, b) => {
        const activityDiff =
          (b.activity?.getTime() || 0) -
          (a.activity?.getTime() || 0);

        if (activityDiff !== 0) return activityDiff;

        return (
          (b.created?.getTime() || 0) -
          (a.created?.getTime() || 0)
        );
      })
      .forEach(({ row }) => {
       const key = maintenanceDeviceKey(
  row.jenis_aset,
  row.serial,
  row.nama_aset
);

        if (key && !map.has(key)) {
          map.set(key, row);
        }
      });

    return map;
  }

  // =======================================================
  // MONITORING JADWAL MAINTENANCE
  // 5 DATA PER HALAMAN + NAVIGASI IKON
  // =======================================================

  function renderSchedules(
    map,
    maintenanceRows = state.maintenance
  ) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const limit = new Date(today);
    limit.setDate(limit.getDate() + 30);

    // Satu catatan perawatan terbaru untuk setiap perangkat.
         const latestCare = latestMaintenanceMap(
      row => activityType(row) === "perawatan",
      maintenanceRows
    );
    // Jadwal diurutkan berdasarkan tanggal paling dekat.
    const schedules = [...latestCare.values()]
      .map(row => ({
        row,
        date: dateOf(row.jadwal)
      }))
      .filter(item => item.date)
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    // Ringkasan jadwal.
    const late = schedules.filter(item => item.date < today);

    const soon = schedules.filter(
      item => item.date >= today && item.date <= limit
    );

    const later = schedules.filter(item => item.date > limit);

    // Pagination.
    const perPage = 5;
    const totalPages = Math.ceil(schedules.length / perPage);

    schedulePage = Math.min(
      schedulePage,
      Math.max(0, totalPages - 1)
    );

    const startIndex = schedulePage * perPage;
    const endIndex = Math.min(
      startIndex + perPage,
      schedules.length
    );

    const visibleSchedules = schedules.slice(
      startIndex,
      endIndex
    );

    // Tampilan perangkat mengikuti data dari Backend.
    // Frontend tidak melakukan sensor atau membuka sensor.
    const list = visibleSchedules.map(({ row, date }) => {
      const type = typeOf(row.jenis_aset);
      const device = findInventoryDevice(row, map);

      // =========================================
      // KOMPUTER
      // =========================================
      if (type === "komputer") {
        // Nama komputer dari Maintenance API.
        // Backend sudah mengirim nama sesuai hak akses.
        const computerName =
          row.nama_aset ||
          device?.name ||
          "Komputer";

        // Merek dari computers.list.
        const computerBrand =
          device?.merek ||
          row.manufacturer ||
          row.merek ||
          row.Merek ||
          "Merek tidak tersedia";

        // Model dari computers.list.
        // Nilai sensor publik sudah disiapkan Backend.
       const computerModel =
        device?.model ||
        "Model tidak tersedia";

        // Serial dari Maintenance API.
        // Nilai sensor tidak diubah oleh Frontend.
        const computerSerial =
          row.serial ||
          device?.serial ||
          "-";

        const computerDetail = [
          computerBrand,
          computerModel,
          computerSerial
        ]
          .filter(Boolean)
          .map(esc)
          .join(" - ");

        return `
          <div class="dashboard-schedule-item">
            <div>
              <strong>
                ${iconSvg("computer")}
                ${esc(computerName)}
              </strong>
              <small>${computerDetail}</small>
            </div>
            <time>${esc(fmtDate(date))}</time>
          </div>
        `;
      }

      // =========================================
      // PRINTER
      // =========================================
      if (type === "printer") {
        // Unit, merek, model, dan serial mengikuti
        // respons printers.list dari Backend.
        const printerUnit =
          device?.name ||
          row.nama_aset ||
          "Printer";

        const printerBrand =
          device?.merek ||
          row.merek ||
          row.Merek ||
          row.manufacturer ||
          "Merek tidak tersedia";

        const printerModel =
          device?.model ||
          row.model ||
          row.Model ||
          "Model tidak tersedia";

        const printerSerial =
          device?.serial ||
          row.serial ||
          "-";

        return `
          <div class="dashboard-schedule-item">
            <div>
              <strong>
                ${iconSvg("printer")}
                ${esc(printerUnit)}
              </strong>
              <small>
                ${esc(printerBrand)} - ${esc(printerModel)} - ${esc(printerSerial)}
              </small>
            </div>
            <time>${esc(fmtDate(date))}</time>
          </div>
        `;
      }

      return "";
    }).join("");

    // Informasi jumlah jadwal dan navigasi halaman.
    
const pagination = schedules.length
  ? `
    <div class="dashboard-schedule-pagination flex-between">
      <small>
        Menampilkan ${startIndex + 1}–${endIndex}
        dari ${schedules.length} jadwal
      </small>

      ${
        totalPages > 1
          ? `
            <div class="pagination-controls">
              <button
                type="button"
                class="pagination-button"
                id="schedulePrev"
                aria-label="Halaman sebelumnya"
                title="Sebelumnya"
                ${schedulePage === 0 ? "disabled" : ""}
              >
                ${window.TechOpsIcons.render("back")}
              </button>

              <button
                type="button"
                class="pagination-button"
                id="scheduleNext"
                aria-label="Halaman berikutnya"
                title="Berikutnya"
                ${schedulePage >= totalPages - 1 ? "disabled" : ""}
              >
                ${window.TechOpsIcons.render("next")}
              </button>
            </div>
          `
          : ""
      }
    </div>
  `
  : "";
    // Render kartu.
    const container = $("#dashboardSchedules");
    if (!container) return;

    container.innerHTML = `
      <div class="dashboard-schedule-summary">
        <div class="schedule-overdue">
          <strong>${late.length}</strong>
          <span>Terlambat</span>
        </div>

        <div class="schedule-upcoming">
          <strong>${soon.length}</strong>
          <span>Segera · 30 hari</span>
        </div>

        <div class="schedule-future">
          <strong>${later.length}</strong>
          <span>Terjadwal</span>
        </div>
      </div>

      ${
        list
          ? `<div class="dashboard-schedule-list">${list}</div>`
          : `
            <div class="dashboard-empty">
              Belum ada jadwal perawatan.
            </div>
          `
      }

      ${pagination}
    `;

    // Navigasi halaman sebelumnya.
    $("#schedulePrev")?.addEventListener("click", () => {
      if (schedulePage > 0) {
        schedulePage--;
        renderSchedules(map, maintenanceRows);
      }
    });

    // Navigasi halaman berikutnya.
    $("#scheduleNext")?.addEventListener("click", () => {
      if (schedulePage < totalPages - 1) {
        schedulePage++;
        renderSchedules(map, maintenanceRows);
      }
    });
  }

  // =======================================================
  // KONDISI PERANGKAT
  // =======================================================

  function renderConditions() {
    const latest = latestMaintenanceMap();

    const groups = {
      komputer: {
        baik: 0,
        attention: 0,
        bad: 0,
        unknown: 0
      },
      printer: {
        baik: 0,
        attention: 0,
        bad: 0,
        unknown: 0
      }
    };

    const devices = [
      ...state.computers
        .filter(row => !archived(row))
        .map(row => ({
          type: "komputer",
          serial: row.serial,
          name: row.komputer
        })),

      ...state.printers
        .filter(row => !archived(row))
        .map(row => ({
          type: "printer",
          serial: row.serial,
          name: row.unit
        }))
    ];

    devices.forEach(device => {
      const key = maintenanceDeviceKey(
  device.type,
  device.serial,
  device.name
);

      const condition = String(
        latest.get(key)?.kondisi || ""
      ).trim().toLowerCase();

      let category = "unknown";

      if (condition === "baik") {
        category = "baik";
      } else if (condition === "perlu perhatian") {
        category = "attention";
      } else if (condition === "rusak") {
        category = "bad";
      }

      groups[device.type][category]++;
    });

    const computerArchive = Number(state.archiveCounts.computers || 0);
    const printerArchive = Number(state.archiveCounts.printers || 0);

    groups.komputer.bad += computerArchive;
    groups.printer.bad += printerArchive;

    const rows = [
      { key: "baik", label: "Baik" },
      { key: "attention", label: "Perlu Perhatian" },
      { key: "bad", label: "Rusak" },
      { key: "unknown", label: "Belum Ada Data Kondisi" }
    ];

    const komputerAktif = state.computers.filter(
      row => !archived(row)
    ).length;

    const printerAktif = state.printers.filter(
      row => !archived(row)
    ).length;

    $("#dashboardConditions").innerHTML = `
      <div class="dashboard-condition-table">
        <div class="condition-table-header">
          <span>Kondisi</span>
          <strong>${iconSvg("computer")} </strong>
          <strong>${iconSvg("printer")} </strong>
        </div>

        ${rows.map(item => `
          <div class="condition-table-row">
            <span class="condition-name">
              <i class="condition-indicator ${item.key}"></i>
              ${item.label}
            </span>
            <strong>${groups.komputer[item.key]}</strong>
            <strong>${groups.printer[item.key]}</strong>
          </div>
        `).join("")}
      </div>
    `;
  }

  // =======================================================
  // PESAN ERROR
  // =======================================================

  function renderError(error) {
    const message = esc(
      error?.message || "Terjadi kesalahan saat mengambil data."
    );

    [
      "#unitMonitoring",
      "#dashboardSchedules",
      "#latestMaintenance",
      "#dashboardConditions"
    ].forEach(selector => {
      const element = $(selector);

      if (element) {
        element.innerHTML = `
          <div class="dashboard-error">
            Data belum dapat dimuat.
            <small>${message}</small>
          </div>
        `;
      }
    });

    setOnline(false);
  }

  // =======================================================
  // RENDER DASHBOARD
  // =======================================================

 function render() {
  ensureLayout();

  const map = inventoryMap();

  // Jadwal menggunakan inventaris sesuai hak akses aktif.
  const scheduleMap = inventoryMap(
    state.scheduleComputers,
    state.schedulePrinters
  );

  renderStats();
  renderUnits();
  renderActivities(map);

  renderSchedules(
    scheduleMap,
    state.scheduleMaintenance
  );

  renderConditions();
} 
  // =======================================================
  // REFRESH DATA OTOMATIS
  // =======================================================

  async function refresh() {
    if (state.loading) return;

    state.loading = true;

    try {
      await loadData();
      render();
    } catch (error) {
      console.error("Dashboard gagal dimuat:", error);
      renderError(error);
    } finally {
      state.loading = false;
    }
  }

  // =======================================================
  // INISIALISASI
  // =======================================================
function init() {
  ensureLayout();

  // Refresh ketika Dashboard dibuka.
  document.addEventListener("techops:pagechange", event => {
    if (event.detail?.page === "dashboard") {
      refresh();
    }
  });

  // Login/logout hanya me-refresh Dashboard
  // jika Dashboard sedang aktif.
  document.addEventListener("techops:authchange", () => {
    if (window.TechOps?.getActivePage?.() === "dashboard") {
      refresh();
    }
  });

  // Dashboard adalah halaman awal aplikasi.
  if (window.TechOps?.getActivePage?.() === "dashboard") {
    refresh();
  }
}
  

  document.addEventListener("DOMContentLoaded", init);

  window.DashboardPage = {
    refresh,
    render,
    getState: () => state
  };

})();
