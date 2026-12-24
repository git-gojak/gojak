/* =========================================================
   GOJAK TECHOPS
   MAINTENANCE MODULE — TECHOPS UI
   Adaptasi dari techops-web/js/maintenance.js
   Backend dan kontrak API tetap menggunakan mekanisme lama.
   ========================================================= */

(function () {
  "use strict";

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  let pageSize = 10;
  let selectedDevice = null;
  let qrScanner = null;
  let scannerStarting = false;
  let currentQuery = "";
  let currentPage = 1;
  let lastUpdated = null;
  let initialized = false;
  let dataLoaded = false;
  let loadPromise = null;
  let loadVersion = 0;

  // Sorting tabel Maintenance.
  // direction: 0 = urutan asli, 1 = naik, -1 = turun.
  let sortKey = null;
  let sortDirection = 0;

  // =======================================================
  // UTILITAS
  // =======================================================

  function isAdmin() {
    return window.TechOpsAuth?.authenticated === true;
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function normalizeArray(value) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.items)) return value.items;

    if (value?.success === false) {
      throw new Error(value.message || "Permintaan API gagal.");
    }

    return [];
  }

  function getValue(obj, keys) {
    if (!obj) return "";

    for (const key of keys) {
      if (
        obj[key] !== undefined &&
        obj[key] !== null &&
        obj[key] !== ""
      ) {
        return String(obj[key]);
      }
    }

    const normalized = {};

    Object.keys(obj).forEach(key => {
      normalized[key.toLowerCase().replace(/[\s_-]/g, "")] =
        obj[key];
    });

    for (const key of keys) {
      const value =
        normalized[key.toLowerCase().replace(/[\s_-]/g, "")];

      if (value !== undefined && value !== null && value !== "") {
        return String(value);
      }
    }

    return "";
  }

  function api() {
    return window.TechOpsAPI;
  }

  function getRoot() {
    return $("#maintenanceRoot");
  }

  function toast(message) {
    const region = $("#toastRegion");

    if (!region) {
      alert(message);
      return;
    }

    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = message;

    region.appendChild(node);
    setTimeout(() => node.remove(), 3500);
  }

  // =======================================================
  // MASKING DATA PUBLIK
  // =======================================================

  function maskSerial(value) {
    const serial = String(value || "").trim();

    if (!serial) return "-";
    if (isAdmin()) return serial;

    if (serial.length <= 4) {
      return "*".repeat(serial.length);
    }

    return "*".repeat(serial.length - 4) +
      serial.slice(-4);
  }

  function maskComputerName(value) {
    const name = String(value || "").trim();

    if (!name) return "-";
    if (isAdmin()) return name;

    if (name.length <= 4) {
      return "*".repeat(name.length);
    }

    return name.slice(0, 2) +
      "*".repeat(name.length - 4) +
      name.slice(-2);
  }

  // =======================================================
  // TANGGAL
  // =======================================================

  function toInputDate(date) {
    const year = date.getFullYear();

    const month = String(
      date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
      date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

 
function formatDate(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "-";
  }

  const text = String(value).trim();

  // Ambil bagian tanggal saja dari format ISO
  const isoMatch = text.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})/
  );

  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);

    const date = new Date(year, month - 1, day);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return "-";
    }

    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric"
    }).format(date);
  }

  // Format DD/MM/YYYY atau DD-MM-YYYY
  const localMatch = text.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/
  );

  if (localMatch) {
    const day = Number(localMatch[1]);
    const month = Number(localMatch[2]);
    const year = Number(localMatch[3]);

    const date = new Date(year, month - 1, day);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return "-";
    }

    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric"
    }).format(date);
  }

  return text;
}

// Label berwarna untuk kolom Jenis, Kondisi, dan Penanganan pada
// tabel riwayat Maintenance, supaya tiap nilai mudah dibedakan
// sekilas tanpa harus membaca teksnya satu per satu.
const MAINTENANCE_PILL_STYLES = {
  asset: {
    komputer: "maintenance-pill-blue",
    printer: "maintenance-pill-teal"
  },
  condition: {
    baik: "maintenance-pill-green",
    "perlu perhatian": "maintenance-pill-yellow",
    rusak: "maintenance-pill-red"
  },
  handler: {
    teknisi: "maintenance-pill-blue-solid",
    vendor: "maintenance-pill-purple"
  }
};

function maintenancePill(group, value) {
  const label = String(value || "-").trim() || "-";
  const key = label.toLowerCase();
  const styleClass = MAINTENANCE_PILL_STYLES[group]?.[key];

  if (!styleClass) {
    return escapeHTML(label);
  }

  return `
    <span class="maintenance-pill ${styleClass}">
      ${escapeHTML(label)}
    </span>
  `;
}

  // =======================================================
  // HALAMAN MAINTENANCE
  // =======================================================

  function render() {
    const root = getRoot();

    if (!root) {
      console.error("Area #maintenanceRoot tidak ditemukan.");
      return;
    }

    const rows = Array.isArray(window.TechOpsMaintenanceData)
      ? window.TechOpsMaintenanceData
      : [];

    root.innerHTML = `
      <div class="inventory-page">

        <div class="inventory-toolbar">
          <input
            type="search"
            id="maintenanceSearch"
            class="inventory-search"
            placeholder="Cari perangkat, serial, kegiatan, teknisi..."
            value="${escapeHTML(currentQuery)}"
            aria-label="Cari riwayat Maintenance"
            autocomplete="off">

         <button
           type="button"
           class="inventory-button inventory-refresh-icon"
           id="maintenanceRefresh"
           aria-label="Perbarui data"
           title="Perbarui data">
           ${window.TechOpsIcons.render("refresh")}
         </button>
         </div>
        <div class="inventory-summary" id="maintenanceSummary">
          <span>Total riwayat: <strong>${rows.length}</strong></span>
          <span>Hasil pencarian: <strong>—</strong></span>
          <span>Data diperbarui: <strong>Belum tersedia</strong></span>
        </div>

        <div class="inventory-table-wrap">
          <table class="inventory-table">
            <thead>
              <tr>
                <th>No.</th>

                <th>
                  <button
                    type="button"
                    class="inventory-sort-button"
                    data-maintenance-sort="Tanggal">
                    Tanggal
                    <span class="inventory-sort-indicator" aria-hidden="true">↕</span>
                  </button>
                </th>

                <th>
                  <button
                    type="button"
                    class="inventory-sort-button"
                    data-maintenance-sort="jenis_aset">
                    Jenis
                    <span class="inventory-sort-indicator" aria-hidden="true">↕</span>
                  </button>
                </th>

                <th>
                  <button
                    type="button"
                    class="inventory-sort-button"
                    data-maintenance-sort="nama_aset">
                    Nama Perangkat
                    <span class="inventory-sort-indicator" aria-hidden="true">↕</span>
                  </button>
                </th>

                <th>
                  <button
                    type="button"
                    class="inventory-sort-button"
                    data-maintenance-sort="serial">
                    Serial
                    <span class="inventory-sort-indicator" aria-hidden="true">↕</span>
                  </button>
                </th>

                <th>
                  <button
                    type="button"
                    class="inventory-sort-button"
                    data-maintenance-sort="kegiatan">
                    Kegiatan
                    <span class="inventory-sort-indicator" aria-hidden="true">↕</span>
                  </button>
                </th>

                <th>
                  <button
                    type="button"
                    class="inventory-sort-button"
                    data-maintenance-sort="keterangan">
                    Keterangan
                    <span class="inventory-sort-indicator" aria-hidden="true">↕</span>
                  </button>
                </th>

                <th>
                  <button
                    type="button"
                    class="inventory-sort-button"
                    data-maintenance-sort="kondisi">
                    Kondisi
                    <span class="inventory-sort-indicator" aria-hidden="true">↕</span>
                  </button>
                </th>

                <th>
                  <button
                    type="button"
                    class="inventory-sort-button"
                    data-maintenance-sort="teknisi">
                    Penanganan
                    <span class="inventory-sort-indicator" aria-hidden="true">↕</span>
                  </button>
                </th>
              </tr>
            </thead>

            <tbody id="maintenanceTableBody">
              <tr>
                <td colspan="9">
                  ${dataLoaded ? "Menyiapkan tabel..." : "Memuat data..."}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="inventory-footer">
          <span id="maintenancePageInfo">Menyiapkan data...</span>

          <div class="inventory-pagination">
            <select
              id="maintenancePageSize"
              aria-label="Jumlah data per halaman">
              <option value="10" ${pageSize === 10 ? "selected" : ""}>10</option>
              <option value="20" ${pageSize === 20 ? "selected" : ""}>20</option>
              <option value="50" ${pageSize === 50 ? "selected" : ""}>50</option>
              <option value="all" ${pageSize === "all" ? "selected" : ""}>all</option>
            </select>
            
<button
  type="button"
  class="inventory-button"
  id="maintenancePrev"
  aria-label="Halaman sebelumnya"
  title="Sebelumnya">
  ${window.TechOpsIcons.render("back")}
</button>

<button
  type="button"
  class="inventory-button"
  id="maintenanceNext"
  aria-label="Halaman berikutnya"
  title="Berikutnya">
  ${window.TechOpsIcons.render("next")}
</button>
          </div>
        </div>

      </div>
    `;

    $("#maintenanceRefresh")?.addEventListener("click", () => {
      openPage(true);
    });

    $("#maintenanceSearch")?.addEventListener("input", event => {
      currentQuery = event.target.value;
      currentPage = 1;
      drawTable();
    });

    $("#maintenancePageSize")?.addEventListener("change", event => {
      pageSize = event.target.value === "all"
        ? "all"
        : Number(event.target.value);

      currentPage = 1;
      drawTable();
    });

    $("#maintenancePrev")?.addEventListener("click", () => {
      if (currentPage > 1) {
        currentPage--;
        drawTable();
      }
    });

    $("#maintenanceNext")?.addEventListener("click", () => {
      currentPage++;
      drawTable();
    });

    // Event sorting kolom.
    root.querySelectorAll("[data-maintenance-sort]")
      .forEach(button => {
        button.addEventListener("click", () => {
          toggleMaintenanceSort(
            button.dataset.maintenanceSort
          );
        });
      });

    drawTable();
   
  }

    // =======================================================
  // PENGURUTAN TABEL MAINTENANCE
  // =======================================================

  function getMaintenanceSortValue(row, key) {
    if (key === "Tanggal") {
      const value = row.Tanggal;

      if (value instanceof Date) {
        return value.getTime();
      }

      const text = String(value || "").trim();

      let match = text.match(
        /^(\d{4})-(\d{1,2})-(\d{1,2})/
      );

      let year;
      let month;
      let day;

      if (match) {
        year = Number(match[1]);
        month = Number(match[2]);
        day = Number(match[3]);

      } else {
        match = text.match(
          /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/
        );

        if (!match) return null;

        day = Number(match[1]);
        month = Number(match[2]);
        year = Number(match[3]);
      }

      const date = new Date(year, month - 1, day);

      if (
        date.getFullYear() !== year ||
        date.getMonth() !== month - 1 ||
        date.getDate() !== day
      ) {
        return null;
      }

      return date.getTime();
    }

    if (key === "kegiatan") {
      return String(
        row.jenis_kegiatan || row.kegiatan || ""
      ).trim().toLocaleLowerCase("id-ID");
    }

    return String(row[key] ?? "")
      .trim()
      .toLocaleLowerCase("id-ID");
  }

  function sortMaintenanceRows(rows) {
    if (!sortKey || !sortDirection) {
      return rows;
    }

    return rows
      .map((row, index) => ({ row, index }))
      .sort((a, b) => {
        const valueA = getMaintenanceSortValue(a.row, sortKey);
        const valueB = getMaintenanceSortValue(b.row, sortKey);

        if (valueA === null && valueB === null) {
          return a.index - b.index;
        }

        if (valueA === null) return 1;
        if (valueB === null) return -1;

        let result;

        if (
          typeof valueA === "number" &&
          typeof valueB === "number"
        ) {
          result = valueA - valueB;
        } else {
          result = String(valueA).localeCompare(
            String(valueB),
            "id",
            {
              numeric: true,
              sensitivity: "base"
            }
          );
        }

        return result === 0
          ? a.index - b.index
          : result * sortDirection;
      })
      .map(item => item.row);
  }

  function toggleMaintenanceSort(key) {
    if (sortKey !== key) {
      sortKey = key;
      sortDirection = 1;

    } else if (sortDirection === 1) {
      sortDirection = -1;

    } else if (sortDirection === -1) {
      sortKey = null;
      sortDirection = 0;

    } else {
      sortDirection = 1;
    }

    currentPage = 1;
    drawTable();
  }

  // =======================================================
  // TABEL RIWAYAT
  // =======================================================

  function drawTable() {
    const body = $("#maintenanceTableBody");
    if (!body) return;

    const all = Array.isArray(window.TechOpsMaintenanceData)
      ? window.TechOpsMaintenanceData
      : [];

    const query = String(currentQuery || "").toLowerCase().trim();

    const filteredRows = all.filter(row => [
      "Tanggal",
      "jenis_aset",
      "nama_aset",
      "serial",
      "kegiatan",
      "jenis_kegiatan",
      "kondisi",
      "keterangan",
      "teknisi",
      "jadwal"
    ].some(key =>
      String(row[key] ?? "").toLowerCase().includes(query)
    ));

    // Sorting dilakukan setelah pencarian dan sebelum pagination.
    const sortedRows = sortMaintenanceRows(filteredRows);

    const size = pageSize === "all"
      ? Math.max(sortedRows.length, 1)
      : pageSize;

    const totalPages = Math.max(
      1,
      Math.ceil(sortedRows.length / size)
    );

    currentPage = Math.min(
      Math.max(currentPage, 1),
      totalPages
    );

    const startIndex = (currentPage - 1) * size;

    const visibleRows = sortedRows.slice(
      startIndex,
      startIndex + size
    );

    const endIndex = startIndex + visibleRows.length;

      const countPerawatan = all.filter(row =>
        String(row.jenis_kegiatan || row.kegiatan || "")
          .trim()
          .toLowerCase() === "perawatan"
      ).length;
      
      const countPerbaikan = all.filter(row =>
        String(row.jenis_kegiatan || row.kegiatan || "")
          .trim()
          .toLowerCase() === "perbaikan"
      ).length;
      
      const updatedLabel = lastUpdated
        ? new Intl.DateTimeFormat("id-ID", {
            dateStyle: "medium",
            timeStyle: "short"
          }).format(new Date(lastUpdated))
        : "Belum tersedia";
      
      const summary = $("#maintenanceSummary");
      
      if (summary) {
        summary.innerHTML = `
          <span>Total: <strong>${all.length}</strong></span>
          <span>Perawatan: <strong>${countPerawatan}</strong></span>
          <span>Perbaikan: <strong>${countPerbaikan}</strong></span>
          <span>Terbaru: <strong>${escapeHTML(updatedLabel)}</strong></span>
        `;
      }

    if (!visibleRows.length) {
      body.innerHTML = `
        <tr>
          <td colspan="9">Tidak ada riwayat Maintenance yang cocok.</td>
        </tr>
      `;

    } else {
      body.innerHTML = visibleRows.map((row, index) => {
        const isPrinter =
          String(row.jenis_aset || "").toLowerCase() === "printer";

        return `
          <tr>
            <td>${startIndex + index + 1}</td>

            <td>${escapeHTML(formatDate(row.Tanggal))}</td>

            <td>${maintenancePill("asset", row.jenis_aset)}</td>

            <td>
              ${escapeHTML(
                isPrinter
                  ? row.nama_aset || "-"
                  : maskComputerName(row.nama_aset)
              )}
            </td>

            <td>${escapeHTML(maskSerial(row.serial))}</td>

            <td>
              ${escapeHTML(
                row.jenis_kegiatan ||
                row.kegiatan ||
                "-"
              )}
            </td>

            <td>${escapeHTML(row.keterangan || "-")}</td>

            <td>${maintenancePill("condition", row.kondisi)}</td>

            <td>${maintenancePill("handler", row.teknisi)}</td>
          </tr>
        `;
      }).join("");
    }

    const pageInfo = $("#maintenancePageInfo");

    if (pageInfo) {
      pageInfo.textContent = sortedRows.length
        ? `Menampilkan ${startIndex + 1}–${endIndex} dari ${sortedRows.length} kegiatan`
        : "Tidak ada data";
    }

    const prev = $("#maintenancePrev");
    const next = $("#maintenanceNext");

    if (prev) prev.disabled = currentPage <= 1;
    if (next) next.disabled = currentPage >= totalPages;

    // Perbarui indikator panah sorting.
    document
      .querySelectorAll("[data-maintenance-sort]")
      .forEach(button => {
        const indicator = button.querySelector(
          ".inventory-sort-indicator"
        );

        if (!indicator) return;

        const active =
          button.dataset.maintenanceSort === sortKey;

        indicator.textContent = !active
          ? "↕"
          : sortDirection === 1
            ? "↑"
            : "↓";

        button.setAttribute(
          "aria-pressed",
          String(active)
        );
      });
  }

  // =======================================================
  // QR SCANNER
  // =======================================================

  function openScanner() {
    selectedDevice = null;

    const content = `
      <div class="maintenance-scanner-content">

        <div
          id="maintenanceQrReader"
          class="maintenance-qr-reader"
        ></div>

        <div
          id="maintenanceScanMessage"
          class="maintenance-scan-message"
        >
          <span class="maintenance-scan-icon">
            ${window.TechOpsIcons.render("scan")}
          </span>

          <span id="maintenanceScanMessageText">
            Menyiapkan kamera...
          </span>
        </div>

        <div class="maintenance-scan-manual">
          <p class="maintenance-scan-manual-hint">
            QR rusak atau tidak dapat dipindai? Masukkan SN (serial
            number) perangkat secara manual.
          </p>

          <form
            id="maintenanceManualSerialForm"
            class="maintenance-scan-manual-form"
          >
            <input
              type="text"
              id="maintenanceManualSerialInput"
              placeholder="Masukkan SN perangkat"
              autocomplete="off"
            >

            <button type="submit" class="maintenance-button">
              ${window.TechOpsIcons.render("search")}
              Cari
            </button>
          </form>
        </div>

      </div>
    `;

    showModal("Scan QR Perangkat", content, true);

    startScanner();
    bindManualSerialForm();
  }

  function bindManualSerialForm() {
    const form = $("#maintenanceManualSerialForm");

    if (!form) return;

    form.addEventListener("submit", async event => {
      event.preventDefault();

      const input = $("#maintenanceManualSerialInput");
      const serial = input?.value.trim();

      if (!serial) {
        input?.focus();
        return;
      }

      await stopScanner();

      const messageText = $("#maintenanceScanMessageText");

      if (messageText) {
        messageText.textContent = "Memeriksa inventaris...";
      }

      await lookupDevice(serial);
    });
  }

  async function startScanner() {
    const message = $("#maintenanceScanMessageText");

    if (!message) return;

    if (!window.Html5Qrcode) {
      message.textContent =
        "Library QR Scanner tidak ditemukan. Periksa koneksi internet.";
      return;
    }

    if (scannerStarting) return;

    scannerStarting = true;

    try {
      qrScanner = new Html5Qrcode("maintenanceQrReader");

      await qrScanner.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: {
            width: 250,
            height: 250
          },
          aspectRatio: 1
        },
        async decodedText => {
          if (!qrScanner) return;

          await stopScanner();

          const currentMessage =
            $("#maintenanceScanMessageText");

          if (currentMessage) {
            currentMessage.textContent =
              "QR terbaca. Memeriksa inventaris...";
          }

          await lookupDevice(decodedText);
        },
        () => {}
      );

      const currentMessage =
        $("#maintenanceScanMessageText");

      if (currentMessage) {
        currentMessage.textContent = "Kamera aktif.";
      }

    } catch (error) {
      console.error("Maintenance QR scanner:", error);

      const currentMessage =
        $("#maintenanceScanMessageText");

      if (currentMessage) {
        currentMessage.textContent =
          "Kamera tidak dapat dibuka. Periksa izin kamera browser.";
      }

    } finally {
      scannerStarting = false;
    }
  }

  async function stopScanner() {
    if (!qrScanner) return;

    const scanner = qrScanner;
    qrScanner = null;

    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }

      await scanner.clear();

    } catch (error) {
      console.warn("QR scanner stop:", error);
    }
  }

    // =======================================================
  // PENCARIAN PERANGKAT MELALUI QR INFO
  // =======================================================

  async function lookupDevice(qrText) {
    const message = $("#maintenanceScanMessage");

    try {
      const result = await api().get("qr.info", {
        qr: String(qrText || "").trim()
      });

      if (!result || result.success === false) {
        throw new Error(
          result?.message ||
          "Perangkat tidak ditemukan dalam inventaris."
        );
      }

      const device =
        result.perangkat ||
        result.device ||
        result.data ||
        {};

      if (!Object.keys(device).length) {
        throw new Error("Data perangkat tidak ditemukan.");
      }

      const assetType = String(
        result.jenis_aset || ""
      ).toLowerCase();

      if (
        assetType !== "komputer" &&
        assetType !== "printer"
      ) {
        throw new Error("Jenis perangkat tidak dikenali.");
      }

      const isComputer = assetType === "komputer";

      selectedDevice = {
        type: isComputer ? "Komputer" : "Printer",
      
        serial: getValue(device, [
          "serial",
          "Asset/Serial ID",
          "Asset Serial ID",
          "asset_id",
          "sn_asset",
          "Serial Number"
        ]),
      
        name: isComputer
          ? getValue(device, [
              "komputer",
              "Computer Name",
              "computer_name",
              "computerName",
              "nama_aset"
            ])
          : [
              getValue(device, [
                "merek",
                "manufacturer",
                "Manufacturer"
              ]),
              getValue(device, ["model", "Model"])
            ].filter(Boolean).join(" "),
      
        manufacturer: getValue(device, [
          "merek",
          "manufacturer",
          "Manufacturer"
        ]),
      
        model: getValue(device, ["model", "Model"]),
      
        pengguna: getValue(device, [
          "pengguna",
          "Pengguna"
        ]),
      
        unit: getValue(device, ["unit", "Unit"]),
      
        // Data lengkap untuk tampilan detail QR
        data: device,
        result: result,
        isComputer: isComputer
      };

      if (!isAdmin()) {
        showQrDeviceDetail();
        return;
      }

      if (!selectedDevice.serial) {
        throw new Error("Serial perangkat tidak ditemukan.");
      }

      showDeviceConfirmation();

    } catch (error) {
      console.error("QR lookup:", error);

      if (message) {
        message.innerHTML = `
          <span class="maintenance-error">
            ${escapeHTML(
              error.message || "Gagal memeriksa QR."
            )}
          </span>

          <button
            type="button"
            class="maintenance-button"
            id="maintenanceScanAgain"
          >
            ${window.TechOpsIcons.render("refresh")}
            Scan Ulang
          </button>
        `;

        $("#maintenanceScanAgain")
          ?.addEventListener("click", openScanner);
      }
    }
  }
  
  // =======================================================
  // DETAIL QR — MENGIKUTI POLA TAMPILAN INVENTORY
  // =======================================================
  function renderQrField(label, value, key) {
    let displayValue = value || "-";

    if (key === "ftp" && displayValue !== "-") {
      displayValue = formatDate(displayValue);
    }

    return `
      <label class="maintenance-field">
        <span>
          ${window.TechOpsIcons.render(key)}
          ${escapeHTML(label)}
        </span>

        <input
          type="text"
          value="${escapeHTML(displayValue)}"
          disabled
        >
      </label>
    `;
  }

  function renderQrSection(title, icon, fields) {
    return `
      <section class="maintenance-form-section">

        <div class="maintenance-form-section-title">
          <span>${window.TechOpsIcons.render(icon)}</span>
          <h3>${escapeHTML(title)}</h3>
        </div>

        <div class="maintenance-form-grid inventory-form-grid">
          ${fields.join("")}
        </div>

      </section>
    `;
  }

  function buildQrInventoryDetail(device, isComputer) {
    const read = keys => {
      const value = getValue(device, keys);
      return value || "-";
    };

    if (isComputer) {
      return `
        ${renderQrSection("Identitas Perangkat", "monitor", [
          renderQrField("Tahun Perolehan",
            read(["tahun", "Tahun Perolehan"]), "tahun"),
          renderQrField("Computer Name",
            read(["komputer", "Computer Name", "computer_name"]), "komputer"),
          renderQrField("Manufacturer",
            read(["merek", "Manufacturer", "manufacturer"]), "merek"),
          renderQrField("Model",
            read(["model", "Model"]), "model"),
          renderQrField("Asset / Serial ID",
            read(["serial", "Asset/Serial ID", "asset_id"]), "serial")
        ])}

        ${renderQrSection("Spesifikasi Hardware", "cpu", [
          renderQrField("CPU", read(["cpu", "CPU"]), "cpu"),
          renderQrField("Core", read(["core", "Core"]), "core"),
          renderQrField("Thread", read(["thread", "Thread"]), "thread"),
          renderQrField("RAM", read(["ram", "RAM"]), "ram"),
          renderQrField("Storage", read(["storage", "Storage"]), "storage"),
          renderQrField("GPU", read(["gpu", "GPU"]), "gpu")
        ])}

        ${renderQrSection("Sistem dan Pengguna", "user", [
          renderQrField("Operating System", read(["os", "OS"]), "os"),
          renderQrField("Pengguna", read(["pengguna", "Pengguna"]), "pengguna")
        ])}
      `;
    }

    return `
      ${renderQrSection("Identitas Perangkat", "printer", [
        renderQrField("Serial Number",
          read(["serial", "sn_asset", "Serial Number"]), "serial"),
        renderQrField("Unit", read(["unit", "Unit"]), "unit"),
        renderQrField("Merek",
          read(["merek", "Manufacturer", "manufacturer"]), "merek"),
        renderQrField("Model", read(["model", "Model"]), "model"),
        renderQrField("Jenis Tinta", read(["tinta", "Tinta"]), "tinta")
      ])}

      ${renderQrSection("Masa Pakai", "clock", [
        renderQrField("Tanggal FTP", read(["ftp", "FTP"]), "ftp"),
        renderQrField("Masa Pakai (MP)", read(["mp", "MP"]), "mp")
      ])}
    `;
  }

  // =======================================================
  // RIWAYAT MAINTENANCE
  // =======================================================

  function renderQrMaintenanceHistory(result) {
    const history = Array.isArray(result?.riwayat)
      ? result.riwayat
      : [];

    if (!history.length) {
      return `<p>Belum ada riwayat Maintenance.</p>`;
    }

    return history.map(item => `
      <div class="maintenance-detail-field">

        <small>
          ${escapeHTML(
            getValue(item, ["Tanggal", "tanggal", "created_at"]) || "-"
          )}
        </small>

        <strong>
          ${escapeHTML(
            getValue(item, ["jenis_kegiatan", "kegiatan", "aktivitas"]) || "-"
          )}
        </strong>

        <div>
          ${escapeHTML(
            getValue(item, ["kondisi", "Kondisi"]) || "-"
          )}
        </div>

        <div>
          ${escapeHTML(
            getValue(item, ["keterangan", "Keterangan", "catatan"]) || "-"
          )}
        </div>

        <small>
          ${escapeHTML(
            getValue(item, ["teknisi", "Teknisi"]) || "-"
          )}
        </small>

      </div>
    `).join("");
  }

  // =======================================================
  // TAMPILAN HASIL SCAN QR
  // =======================================================

  function showQrDeviceDetail() {
    const device = selectedDevice;

    if (!device || !device.data) return;

    const isAdminUser = isAdmin();

    const detail = buildQrInventoryDetail(
      device.data,
      device.isComputer
    );

    const history = !isAdminUser
      ? `
          <section class="maintenance-form-section">

            <div class="maintenance-form-section-title">
              <h3>Riwayat Maintenance</h3>
            </div>

            <div class="maintenance-public-history">
              ${renderQrMaintenanceHistory(device.result)}
            </div>

          </section>
        `
      : "";

    const actions = isAdminUser
      ? `
          <div class="maintenance-modal-actions">

            <button
              type="button"
              class="maintenance-button"
              id="maintenanceRescan">
              ${window.TechOpsIcons.render("refresh")}
              Scan Ulang
            </button>

            <button
              type="button"
              class="maintenance-button maintenance-primary"
              id="maintenanceContinue">
              ${window.TechOpsIcons.render("plus")}
              Catat Maintenance
            </button>

          </div>
        `
      : `
          <div class="maintenance-modal-actions">

            <button
              type="button"
              class="maintenance-button"
              id="maintenanceScanAgain">
              ${window.TechOpsIcons.render("scan")}
              Scan Perangkat Lain
            </button>

          </div>
        `;

    const content = `
      <div class="maintenance-form inventory-form">

        ${detail}

        ${history}

        ${actions}

      </div>
    `;

    showModal(
      `Detail ${device.type}`,
      content
    );

    if (isAdminUser) {
      $("#maintenanceRescan")
        ?.addEventListener("click", openScanner);

      $("#maintenanceContinue")
        ?.addEventListener("click", () => openForm(device));

    } else {
      $("#maintenanceScanAgain")
        ?.addEventListener("click", openScanner);
    }
  }

  // =======================================================
  // KONFIRMASI PERANGKAT
  // =======================================================

  function showDeviceConfirmation() {
    showQrDeviceDetail();
  }

  // =======================================================
  // FORM MAINTENANCE
  // =======================================================

  function openForm(device) {
    if (!isAdmin() || !device) return;

    selectedDevice = device;

    const dateValue = toInputDate(new Date());

    const content = `
      <form
        id="maintenanceForm"
        class="maintenance-form"
      >

        <div class="maintenance-form-intro">
          Silakan isi detail kegiatan Maintenance.
        </div>

        <section class="maintenance-form-section">

          <div class="maintenance-form-section-title">
            <span>02</span>
            <h3>Detail Maintenance</h3>
          </div>

          <div class="maintenance-form-grid">

            <label class="maintenance-field">
              <span>
                Tanggal <b>*</b>
              </span>

              <input
                id="maintenanceDate"
                type="date"
                value="${dateValue}"
                required
              >
            </label>

            <div class="maintenance-field maintenance-field-wide">
              <span>
                Jenis Kegiatan <b>*</b>
              </span>

              <div class="maintenance-radio-group">
                <label>
                  <input
                    type="radio"
                    name="maintenanceActivity"
                    value="Perawatan"
                    checked
                  >
                  Perawatan
                </label>

                <label>
                  <input
                    type="radio"
                    name="maintenanceActivity"
                    value="Perbaikan"
                  >
                  Perbaikan
                </label>
              </div>
            </div>

            <div
              class="maintenance-field maintenance-field-wide"
              id="maintenanceRepairTypeWrap"
              hidden
            >
              <span>
                Jenis Kerusakan <b>*</b>
              </span>

              <div class="maintenance-radio-group">
                <label>
                  <input
                    type="radio"
                    name="maintenanceRepairType"
                    value="Hardware"
                  >
                  Hardware
                </label>

                <label>
                  <input
                    type="radio"
                    name="maintenanceRepairType"
                    value="Software"
                  >
                  Software
                </label>
              </div>
            </div>

            <label class="maintenance-field maintenance-field-wide">
              <span>
                Keterangan <b>*</b>
              </span>

              <input
                id="maintenanceNotes"
                type="text"
                placeholder="Tuliskan pekerjaan perawatan yang dilakukan"
                required
              >
            </label>

            <div class="maintenance-field maintenance-field-wide">
              <span>
                Kondisi Perangkat <b>*</b>
              </span>

              <div class="maintenance-radio-group">
                <label>
                  <input
                    type="radio"
                    name="maintenanceCondition"
                    value="Baik"
                    required
                  >
                  Baik
                </label>

                <label>
                  <input
                    type="radio"
                    name="maintenanceCondition"
                    value="Perlu Perhatian"
                    required
                  >
                  Perlu Perhatian
                </label>

                <label>
                  <input
                    type="radio"
                    name="maintenanceCondition"
                    value="Rusak"
                    required
                  >
                  Rusak
                </label>
              </div>
            </div>

            <div class="maintenance-field maintenance-field-wide">
              <span>Refill</span>

              <div class="maintenance-radio-group">
                <label>
                  <input
                    type="radio"
                    name="maintenanceRefill"
                    value="T"
                    checked
                  >
                  Tidak
                </label>

                <label>
                  <input
                    type="radio"
                    name="maintenanceRefill"
                    value="Y"
                  >
                  Ya
                </label>
              </div>
            </div>

          </div>
        </section>

        <section class="maintenance-form-section">

          <div class="maintenance-form-section-title">
            <span>03</span>
            <h3>Penanganan dan Jadwal</h3>
          </div>

          <div class="maintenance-form-grid">

            <div class="maintenance-field maintenance-field-wide">
              <span>Penanganan</span>

              <div class="maintenance-radio-group">
                <label>
                  <input
                    type="radio"
                    name="maintenanceHandler"
                    value="Teknisi"
                    checked
                  >
                  Teknisi
                </label>

                <label>
                  <input
                    type="radio"
                    name="maintenanceHandler"
                    value="Vendor"
                  >
                  Vendor
                </label>
              </div>
            </div>

            <label class="maintenance-field maintenance-field-wide">
              <span>Jadwal Maintenance Berikutnya</span>

              <input
                id="maintenanceSchedule"
                type="date"
                readonly
                placeholder="Dihitung otomatis"
              >

              <small>
                Komputer: 6 bulan. Printer: 3 bulan.
                Perbaikan tidak memiliki jadwal berikutnya.
              </small>
            </label>

          </div>
        </section>

        <div
          id="maintenanceFormMessage"
          class="maintenance-form-message"
          role="alert"
        ></div>

        <div class="maintenance-modal-actions">
          <button
            type="submit"
            class="maintenance-button maintenance-primary"
            id="maintenanceSubmit"
          >           
          ${window.TechOpsIcons.render("circle-check")}
            Simpan Maintenance
          </button>
        </div>

      </form>
    `;

    showModal("Catat Maintenance", content);

    bindFormEvents();
    updateActivityFields();
    updateSchedule();
  }

    // =======================================================
  // MODAL
  // =======================================================

  function showModal(title, content, isScanner = false) {
    closeModal();

    const backdrop = document.createElement("div");
    backdrop.className =
      "maintenance-modal-backdrop" +
      (isScanner ? " maintenance-scanner-modal" : "");
    backdrop.id = "maintenanceModal";

    backdrop.innerHTML = `
      <section
        class="maintenance-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="maintenanceModalTitle"
      >

        <header class="maintenance-modal-header">

          <div>
            ${isScanner ? "" : '<small>GOJAK TECHOPS · ASSET MANAGEMENT</small>'}

            <h2 id="maintenanceModalTitle">
              ${escapeHTML(title)}
            </h2>
          </div>

          <button
            type="button"
            class="modal-close"
            id="maintenanceModalClose"
            aria-label="Tutup"
          >
            ${window.TechOpsIcons.render("circle-x")}
          </button>

        </header>

        <div class="maintenance-modal-body">
          ${content}
        </div>

      </section>
    `;

    document.body.appendChild(backdrop);
    document.body.classList.add("maintenance-modal-open");

    backdrop.addEventListener("click", event => {
      if (event.target === backdrop) {
        closeModal();
      }
    });

    $("#maintenanceModalClose")
      ?.addEventListener("click", closeModal);
  }

  function closeModal() {
    stopScanner();

    $("#maintenanceModal")?.remove();

    document.body.classList.remove(
      "maintenance-modal-open"
    );
  }

  // =======================================================
  // EVENT FORM
  // =======================================================

  function bindFormEvents() {
    const form = $("#maintenanceForm");
    if (!form) return;

    form.querySelectorAll(
      'input[name="maintenanceActivity"], #maintenanceDate'
    ).forEach(input => {
      input.addEventListener("change", () => {
        updateActivityFields();
        updateSchedule();
      });
    });

    form.addEventListener("submit", submitMaintenance);
  }

  // =======================================================
  // JENIS KERUSAKAN
  // =======================================================

  function updateActivityFields() {
    const activity = $(
      'input[name="maintenanceActivity"]:checked'
    )?.value;

    const wrapper = $("#maintenanceRepairTypeWrap");
    const notes = $("#maintenanceNotes");

    const repairTypes = document.querySelectorAll(
      'input[name="maintenanceRepairType"]'
    );

    if (!wrapper || !notes) return;

    if (activity === "Perbaikan") {
      wrapper.hidden = false;

      repairTypes.forEach(input => {
        input.required = true;
      });

      notes.placeholder =
        "Jelaskan detail kerusakan dan tindakan perbaikan";

    } else {
      wrapper.hidden = true;

      repairTypes.forEach(input => {
        input.required = false;
        input.checked = false;
      });

      notes.placeholder =
        "Tuliskan pekerjaan perawatan yang dilakukan";
    }
  }

  // =======================================================
  // SIMPAN MAINTENANCE
  // =======================================================

  async function submitMaintenance(event) {
    event.preventDefault();

    if (!isAdmin()) {
      showFormMessage(
        "Sesi Admin tidak aktif. Silakan login kembali.",
        true
      );
      return;
    }

    if (!selectedDevice || !selectedDevice.serial) {
      showFormMessage(
        "Perangkat belum teridentifikasi.",
        true
      );
      return;
    }

    const form = $("#maintenanceForm");
    if (!form || !form.reportValidity()) return;

    const activity = form.querySelector(
      'input[name="maintenanceActivity"]:checked'
    )?.value;

    const condition = form.querySelector(
      'input[name="maintenanceCondition"]:checked'
    )?.value;

    const refill = form.querySelector(
      'input[name="maintenanceRefill"]:checked'
    )?.value || "T";

    const handler = form.querySelector(
      'input[name="maintenanceHandler"]:checked'
    )?.value || "Teknisi";

    const notes = $("#maintenanceNotes")
      ?.value.trim() || "";

    const repairType = form.querySelector(
      'input[name="maintenanceRepairType"]:checked'
    )?.value || "";

    if (!activity || !condition || !notes) {
      showFormMessage(
        "Lengkapi seluruh kolom wajib.",
        true
      );
      return;
    }

    if (
      activity === "Perbaikan" &&
      !repairType
    ) {
      showFormMessage(
        "Pilih jenis kerusakan Hardware atau Software.",
        true
      );
      return;
    }

    const finalNotes = activity === "Perbaikan"
      ? `${repairType} — ${notes}`
      : notes;

    const submitButton = $("#maintenanceSubmit");

    if (
      !api() ||
      typeof api().request !== "function"
    ) {
      showFormMessage(
        "Layanan API belum siap. Muat ulang halaman lalu coba kembali.",
        true
      );
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Menyimpan...";

    const payload = {
      jenis_aset: selectedDevice.type,
      serial: selectedDevice.serial,
      Tanggal: $("#maintenanceDate").value,

      jenis_kegiatan: activity,
      kegiatan: activity,
      deskripsi_kegiatan: finalNotes,

      kondisi: condition,
      keterangan: finalNotes,
      refill: refill,
      teknisi: handler

      // Jadwal tidak dikirim dari frontend.
      // Backend tetap menjadi sumber perhitungan jadwal.
    };

    try {
      const response = await api().request(
        "maintenance.create",
        {
          data: payload
        }
      );

      if (response && response.success === false) {
        throw new Error(
          response.message ||
          response.error ||
          "Backend menolak penyimpanan Maintenance."
        );
      }

    } catch (error) {
      console.error("Maintenance create gagal:", error);

      showFormMessage(
        error?.message ||
        "Gagal menyimpan Maintenance. Periksa koneksi dan server.",
        true
      );

      submitButton.disabled = false;
      submitButton.textContent = "Simpan Maintenance";

      return;
    }

    closeModal();

    try {
      await refresh();

    } catch (error) {
      console.warn(
        "Refresh riwayat Maintenance gagal:",
        error
      );
    }

    render();

    // Scanner dibuka kembali untuk perangkat berikutnya.
    openScanner();
  }

  function showFormMessage(message, isError) {
    const target = $("#maintenanceFormMessage");
    if (!target) return;

    target.textContent = message;
    target.classList.toggle("error", !!isError);
  }

  // =======================================================
  // JADWAL MAINTENANCE
  // =======================================================

  function updateSchedule() {
    const activity = $(
      'input[name="maintenanceActivity"]:checked'
    )?.value;

    const dateValue = $("#maintenanceDate")?.value;
    const output = $("#maintenanceSchedule");

    if (!output) return;

    output.value = "";

    if (
      !selectedDevice ||
      activity !== "Perawatan" ||
      !dateValue
    ) {
      return;
    }

    const months = selectedDevice.type === "Komputer"
      ? 6
      : 3;

    output.value = addMonthsClamped(dateValue, months);
  }

  function addMonthsClamped(value, months) {
    const parts = value.split("-").map(Number);

    const year = parts[0];
    const month = parts[1] - 1;
    const day = parts[2];

    const targetMonth = month + months;

    const targetYear =
      year + Math.floor(targetMonth / 12);

    const normalizedMonth = targetMonth % 12;

    const lastDay = new Date(
      targetYear,
      normalizedMonth + 1,
      0
    ).getDate();

    const result = new Date(
      targetYear,
      normalizedMonth,
      Math.min(day, lastDay)
    );

    return toInputDate(result);
  }

  // =======================================================
  // REFRESH DATA
  // =======================================================

  async function refresh() {
    if (!api() || typeof api().get !== "function") {
      throw new Error("TechOpsAPI belum tersedia.");
    }

    const requestVersion = ++loadVersion;
    const status = $("#maintenanceLoadStatus");

    if (status) {
      status.textContent = dataLoaded
        ? "Memperbarui data..."
        : "Memuat data...";
    }

    try {
      const result = await api().get("maintenance.list");
      const rows = normalizeArray(result);

      // Abaikan hasil request lama setelah status Admin berubah.
      if (requestVersion !== loadVersion) {
        return window.TechOpsMaintenanceData || [];
      }

      window.TechOpsMaintenanceData = rows;
      lastUpdated = new Date();
      dataLoaded = true;

      if (getRoot() && $("#maintenanceTableBody")) {
        drawTable();
      } else {
        render();
      }

      const currentStatus = $("#maintenanceLoadStatus");

      if (currentStatus) {
        currentStatus.textContent = "Data terbaru";
      }

      return window.TechOpsMaintenanceData;

    } catch (error) {
      if (requestVersion === loadVersion) {
        const currentStatus = $("#maintenanceLoadStatus");

        if (currentStatus) {
          currentStatus.textContent = "Pembaruan gagal";
        }
      }

      throw error;
    }
  }

  // =======================================================
  // CACHE DAN PENCEGAHAN REQUEST GANDA
  // =======================================================

  async function loadData(forceRefresh = false) {

    if (loadPromise) {
      if (!forceRefresh) {
        return loadPromise;
      }

      await loadPromise.catch(() => {});

      if (loadPromise) {
        return loadPromise;
      }
    }

    if (dataLoaded && !forceRefresh) {
      return window.TechOpsMaintenanceData;
    }

    const request = refresh();
    loadPromise = request;

    try {
      return await request;

    } finally {
      if (loadPromise === request) {
        loadPromise = null;
      }
    }
  }

  // =======================================================
  // INISIALISASI DAN NAVIGASI
  // =======================================================

  async function openPage(forceRefresh = false) {
    if (!initialized) {
      initialized = true;

      if (!Array.isArray(window.TechOpsMaintenanceData)) {
        window.TechOpsMaintenanceData = [];
      }
    }

    const root = getRoot();

    if (!root) return;

    if (!$("#maintenanceTableBody")) {
      render();
    } else {
      drawTable();
    }

    if (dataLoaded && !forceRefresh) {
      return;
    }

    const body = $("#maintenanceTableBody");
    const status = $("#maintenanceLoadStatus");

    if (!dataLoaded && body) {
      body.innerHTML = `
        <tr>
          <td colspan="9">Memuat data...</td>
        </tr>
      `;
    }

    if (status) {
      status.textContent = dataLoaded
        ? "Memperbarui data..."
        : "Memuat data...";
    }

    try {
      await loadData(forceRefresh);

    } catch (error) {
      console.error("Maintenance load:", error);

      if (!dataLoaded && body) {
        body.innerHTML = `
          <tr>
            <td colspan="9">
              Data belum dapat dimuat.
              ${escapeHTML(error.message || "Periksa koneksi API.")}
            </td>
          </tr>
        `;
      }

      const currentStatus = $("#maintenanceLoadStatus");

      if (currentStatus) {
        currentStatus.textContent = "Pembaruan gagal";
      }
    }
  }

  // =======================================================
  // INISIALISASI
  // =======================================================

  function initialize() {
    if (!Array.isArray(window.TechOpsMaintenanceData)) {
      window.TechOpsMaintenanceData = [];
    }

    document.addEventListener("techops:pagechange", event => {
      if (event.detail?.page === "maintenance") {
        openPage(true);
      }
    });

    document.addEventListener("techops:authchange", () => {
      loadVersion++;

      dataLoaded = false;
      lastUpdated = null;
      window.TechOpsMaintenanceData = [];

      if (
        window.TechOps?.getActivePage?.() === "maintenance"
      ) {
        openPage(true);
      }
    });
  }

  document.addEventListener(
    "DOMContentLoaded",
    initialize
  );

  // =======================================================
  // PUBLIC MODULE
  // =======================================================

  window.MaintenancePage = {
    render,
    refresh,
    openScanner,
    openPage
  };

})();
