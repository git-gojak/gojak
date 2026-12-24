(function () {
  "use strict";

  const CONFIG = {
    computers: {
      title: "Inventaris Komputer",
      subtitle: "Kelola data dan spesifikasi komputer",
      icon: "monitor",
      action: "computers",
      fields: [
        ["tahun", "Tahun Perolehan", "number"],
        ["komputer", "Computer Name", "text"],
        ["merek", "Manufacturer", "text"],
        ["model", "Model", "text"],
        ["serial", "Asset / Serial ID", "text"],
        ["cpu", "CPU", "text"],
        ["core", "Core", "number"],
        ["thread", "Thread", "number"],
        ["ram", "RAM", "text"],
        ["storage", "Storage", "text"],
        ["gpu", "GPU", "text"],
        ["os", "Operating System", "text"],
        ["pengguna", "Pengguna", "text"]
      ],
      required: ["komputer", "serial"],
      columns: [
        ["komputer", "Computer Name"],
        ["merek", "Manufacturer"],
        ["model", "Model"],
        ["serial", "Serial"],
        ["pengguna", "Pengguna"],
        ["tahun", "Tahun"]
      ]
    },

    printers: {
      title: "Inventaris Printer",
      subtitle: "Kelola data dan informasi operasional printer",
      icon: "printer",
      action: "printers",
      fields: [
        ["serial", "Serial Number", "text"],
        ["unit", "Unit", "text"],
        ["merek", "Merek", "text"],
        ["model", "Model", "text"],
        ["tinta", "Jenis Tinta", "text"],
        ["ftp", "Tanggal FTP", "date"]
      ],
      required: ["serial"],
      columns: [
        ["serial", "Serial Number"],
        ["unit", "Unit"],
        ["merek", "Merek"],
        ["model", "Model"],
        ["tinta", "Jenis Tinta"],
        ["ftp", "Tanggal FTP"],
        ["mp", "Masa Pakai"]
      ]
    }
  };

  const state = {
    computers: [],
    printers: [],
    query: {
      computers: "",
      printers: ""
    },
    page: {
      computers: 1,
      printers: 1
    },
    sort: {
      computers: {
        key: null,
        direction: 0
      },
      printers: {
        key: null,
        direction: 0
      }
    },
    pageSize: 10,
    busy: false,
      requestId: {
      computers: 0,
      printers: 0
    },
    selectedQR: {
      computers: new Set(),
      printers: new Set()
    },
    lastUpdated: {
      computers: null,
      printers: null
    }
  };

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  function escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function isAdmin() {
    return window.TechOpsAuth?.authenticated === true;
  }

  function normalizeDate(value) {
    if (!value) return "";

    const text = String(value).trim();

    let match = text.match(
      /^(\d{4})-(\d{1,2})-(\d{1,2})/
    );

    if (match) {
      return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
    }

    match = text.match(
      /^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/
    );

    if (match) {
      return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
    }

    return "";
  }

  function formatDate(value) {
    const normalized = normalizeDate(value);

    if (!normalized) return value || "-";

    const [year, month, day] =
      normalized.split("-").map(Number);

    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(new Date(year, month - 1, day));
  }

  function calculateMP(value) {
    const normalized = normalizeDate(value);

    if (!normalized) return "-";

    const [year, month, day] =
      normalized.split("-").map(Number);

    const start = new Date(year, month - 1, day);
    const now = new Date();

    if (start > now) return "Belum dimulai";

    let years = now.getFullYear() - start.getFullYear();
    let months = now.getMonth() - start.getMonth();
    let days = now.getDate() - start.getDate();

    if (days < 0) {
      months--;
      days += new Date(
        now.getFullYear(),
        now.getMonth(),
        0
      ).getDate();
    }

    if (months < 0) {
      years--;
      months += 12;
    }

    return `${years} th ${months} bln ${days} hr`;
  }

  function getRows(type) {
    return state[type] || [];
  }

  function getSerial(row) {
    return String(row.serial ?? "");
  }

  function getValue(type, row, key) {
    if (key === "ftp") return formatDate(row.ftp);
    if (key === "mp") return calculateMP(row.ftp);

    return row[key] ?? "-";
  }

  // =======================================================
  // SORTING TABEL
  // =======================================================

  function getSortValue(type, row, key) {
    if (key === "ftp" || key === "mp") {
      const normalized = normalizeDate(row.ftp);

      if (!normalized) return null;

      const [year, month, day] =
        normalized.split("-").map(Number);

      return new Date(
        year,
        month - 1,
        day
      ).getTime();
    }

    const value = row[key];

    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    if (key === "tahun") {
      const number = Number(value);

      return Number.isFinite(number)
        ? number
        : null;
    }

    return String(value)
      .trim()
      .toLocaleLowerCase("id-ID");
  }

  function sortRows(type, rows) {
    const sort = state.sort[type];

    if (!sort.key || !sort.direction) {
      return rows;
    }

    return rows
      .map((row, index) => ({
        row,
        index
      }))
      .sort((a, b) => {
        const valueA = getSortValue(
          type,
          a.row,
          sort.key
        );

        const valueB = getSortValue(
          type,
          b.row,
          sort.key
        );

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
          : result * sort.direction;
      })
      .map(item => item.row);
  }

  function toggleSort(type, key) {
    const sort = state.sort[type];

    if (sort.key !== key) {
      sort.key = key;
      sort.direction = 1;

    } else if (sort.direction === 1) {
      sort.direction = -1;

    } else {
      sort.key = null;
      sort.direction = 0;
    }

    state.page[type] = 1;

    drawTable(type);
  }

  function updateSortIndicators(type) {
    const sort = state.sort[type];

    document
      .querySelectorAll(`[data-sort-type="${type}"]`)
      .forEach(header => {
        const key = header.dataset.sortKey;
        const indicator = header.querySelector(
          ".inventory-sort-indicator"
        );

        if (!indicator) return;

        if (sort.key !== key) {
          indicator.textContent = "↕";
        } else {
          indicator.textContent =
            sort.direction === 1 ? "↑" : "↓";
        }
      });
  }

  // =======================================================
  // RENDER HALAMAN
  // =======================================================

  function renderPage(type) {
    const config = CONFIG[type];
    const section = $(`#page-${type}`);

    if (!section) return;

    section.innerHTML = `
      <div class="inventory-page">
        <div class="inventory-heading">
          ${type === "computers" ? `
            <button
              class="inventory-button"
              type="button"
              data-hardware-scan
              data-admin-action
              ${isAdmin() ? "" : "hidden"}>
              ${inventoryIcon("scan")}
              Scan
            </button>
          ` : ""}

          ${type === "printers" ? `
            <button
              class="inventory-button"
              type="button"
              data-ink-export="pdf"
              data-admin-action
              ${isAdmin() ? "" : "hidden"}>
              ${inventoryIcon("pdf")}
              PDF
            </button>
          ` : ""}

          <button
            class="inventory-button"
            type="button"
            data-qr-generate="${type}"
            data-admin-action
            ${isAdmin() ? "" : "hidden"}>
            ${inventoryIcon("qr-scanner")}
            QR
          </button>

          <button
            type="button"
            class="inventory-button"
            data-evaluate-type="${type}">
            ${inventoryIcon("evaluasi")}
            Evaluasi
          </button>
        </div>

        <div class="inventory-toolbar">
          <input
            type="search"
            class="inventory-search"
            id="${type}Search"
            placeholder="Cari data inventaris..."
            autocomplete="off">
        <button
          type="button"
          class="inventory-button inventory-refresh-icon"
          data-refresh="${type}"
          aria-label="Perbarui data"
          title="Perbarui data">
          ${inventoryIcon("refresh")}
        </button>

          <button
            class="inventory-button inventory-primary"
            type="button"
            data-add="${type}"
            data-admin-action
            ${isAdmin() ? "" : "hidden"}>
            ${inventoryIcon("tambah")}
            Add
          </button>
        </div>
        <div
          class="inventory-summary"
          id="${type}Summary">
          Memuat data...
        </div>

        <div class="inventory-table-wrap">
          <table class="inventory-table">

            <thead>
              <tr>
                <th>No.</th>
                <th>
                  <input
                    type="checkbox"
                    data-qr-select-all="${type}"
                    data-admin-action
                    ${isAdmin() ? "" : "hidden"}
                    aria-label="Pilih semua di halaman ini"
                    title="Pilih semua di halaman ini">
                </th>
                ${config.columns.map(([key, label]) => `
                  <th
                    data-sort-type="${type}"
                    data-sort-key="${key}"
                    title="Klik untuk mengurutkan"
                    role="button"
                    tabindex="0"
                    aria-label="Urutkan berdasarkan ${label}">
                    ${label}
                    <span class="inventory-sort-indicator">↕</span>
                  </th>
                `).join("")}

                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody id="${type}TableBody">
              <tr>
                <td colspan="${config.columns.length + 4}">
                  Memuat data...
                </td>
              </tr>
            </tbody>

          </table>
        </div>

        <div class="inventory-footer">
          <span id="${type}PageInfo">-</span>

          <div class="inventory-pagination">

            <select
              data-pagesize="${type}"
              aria-label="Jumlah data per halaman">

              <option value="10">10</option>
              <option value="20">20</option>
              <option value="50">50</option>
              <option value="all">all</option>

            </select>    
<button
  type="button"
  class="inventory-button"
  data-prev="${type}"
  aria-label="Halaman sebelumnya"
  title="Sebelumnya">
  ${window.TechOpsIcons.render("back")}
</button>
<button
  type="button"
  class="inventory-button"
  data-next="${type}"
  aria-label="Halaman berikutnya"
  title="Berikutnya">
  ${window.TechOpsIcons.render("next")}
</button>

          </div>
        </div>

      </div>
    `;

    $(`#${type}Search`).addEventListener(
      "input",
      event => {
        state.query[type] = event.target.value;
        state.page[type] = 1;

        drawTable(type);
      }
    );
  }

  // =======================================================
  // REQUEST API
  // =======================================================

  async function request(type, action, payload = {}) {
    const result = await window.TechOpsAPI.request(
      `${CONFIG[type].action}.${action}`,
      payload
    );

    if (!result || result.success !== true) {
      throw new Error(
        result?.message ||
        "Permintaan gagal diproses."
      );
    }

    return result.data;
  }

  // =======================================================
  // LOAD DATA
  // =======================================================

  async function load(type) {
    const requestId = ++state.requestId[type];

    const body = $(`#${type}TableBody`);
    const status = $(`#${type}LoadStatus`);

    if (!state[type].length && body) {
      body.innerHTML = `
        <tr>
          <td colspan="${CONFIG[type].columns.length + 4}">Memuat data...</td>
        </tr>
      `;
    }

    if (status) {
      status.textContent = "Memperbarui data...";
    }

    try {
      const rows = await request(type, "list", {
        includeArchived: isAdmin()
      });

      if (requestId !== state.requestId[type]) {
        return;
      }

    state[type] = Array.isArray(rows)
      ? rows
      : [];
    
    state.selectedQR[type].clear();
    state.lastUpdated[type] = new Date();
    drawTable(type);

      const currentStatus = $(`#${type}LoadStatus`);

      if (currentStatus) {
        currentStatus.textContent = "Data terbaru";
      }

    } catch (error) {
      if (requestId !== state.requestId[type]) {
        return;
      }

      if (!state[type].length && body) {
        body.innerHTML = `
          <tr>
            <td colspan="${CONFIG[type].columns.length + 4}">
              ${escape(error.message)}
            </td>
          </tr>
        `;
      }

      const currentStatus = $(`#${type}LoadStatus`);

      if (currentStatus) {
        currentStatus.textContent = "Pembaruan gagal";
      }

      console.error(
        `Gagal memuat ${type}:`,
        error
      );
    }
  }

  // =======================================================
  // GAMBAR TABEL
  // =======================================================

  function drawTable(type) {
    const config = CONFIG[type];
    const rows = getRows(type);

    const query = state.query[type]
      .toLowerCase()
      .trim();

    const filtered = rows.filter(row => {
      const searchable = config.columns
        .map(([key]) => getValue(type, row, key))
        .join(" ")
        .toLowerCase();

      return searchable.includes(query);
    });

    const sorted = sortRows(type, filtered);

    const activeCount = rows.filter(row =>
      String(row.status || "Aktif").toLowerCase() !== "arsip"
    ).length;

    const archivedCount = rows.length - activeCount;

    const summary = $(`#${type}Summary`);

    const updatedLabel = state.lastUpdated[type]
      ? new Intl.DateTimeFormat("id-ID", {
          dateStyle: "medium",
          timeStyle: "short"
        }).format(state.lastUpdated[type])
      : "Belum tersedia";
    
    if (summary) {
      summary.innerHTML = `
        <span>Total: <strong>${rows.length}</strong></span>
        <span>Aktif: <strong>${activeCount}</strong></span>
        <span>Arsip: <strong>${archivedCount}</strong></span>
        <span>Terbaru: <strong>${escape(updatedLabel)}</strong></span>
      `;
    }

    const size = state.pageSize === "all"
      ? Math.max(sorted.length, 1)
      : Number(state.pageSize);

    const totalPages = Math.max(
      1,
      Math.ceil(sorted.length / size)
    );

    state.page[type] = Math.min(
      state.page[type],
      totalPages
    );

    const start = (state.page[type] - 1) * size;

    const displayed = sorted.slice(
      start,
      start + size
    );

    const body = $(`#${type}TableBody`);

    if (!body) return;

    if (!displayed.length) {
      body.innerHTML = `
        <tr>
          <td colspan="${CONFIG[type].columns.length + 4}">
            Tidak ada data yang sesuai.
          </td>
        </tr>
      `;

    } else {
      body.innerHTML = displayed.map((row, index) => {
        const archived =
          String(row.status || "").toLowerCase() === "arsip";

        const rowIndex = rows.indexOf(row);

        return `
          <tr>
            <td>${start + index + 1}</td>
              <td>
              ${isAdmin() ? `
                <input
                  type="checkbox"
                  data-qr-select="${type}"
                  data-index="${rowIndex}"
                  aria-label="Pilih perangkat untuk QR"
                  ${state.selectedQR[type].has(rowIndex) ? "checked" : ""}>
              ` : ""}
            </td>

            ${config.columns.map(([key]) => `
              <td>${escape(getValue(type, row, key))}</td>
            `).join("")}

            <td>
              <span class="inventory-status ${archived ? "archived" : "active"}">
                ${archived ? "Arsip" : escape(row.status || "Aktif")}
              </span>
            </td>

            <td>
              
              <div class="inventory-actions">

                <button
                  type="button"
                  class="inventory-button"
                  data-detail="${type}"
                  data-index="${rowIndex}"
                  aria-label="Detail"
                  title="Detail">
                  ${inventoryIcon("detail")}
                </button>

                ${isAdmin() ? archived ? `
                  <button
                    type="button"
                    class="inventory-button"
                    data-unarchive="${type}"
                    data-index="${rowIndex}"
                    data-admin-action
                    aria-label="Aktifkan kembali"
                    title="Aktifkan kembali">
                    ${inventoryIcon("pulihkan")}
                  </button>
                ` : `
                  <button
                    type="button"
                    class="inventory-button"
                    data-edit="${type}"
                    data-index="${rowIndex}"
                    data-admin-action
                    aria-label="Edit"
                    title="Edit">
                    ${inventoryIcon("edit")}
                  </button>

                  <button
                    type="button"
                    class="inventory-button inventory-danger"
                    data-archive="${type}"
                    data-index="${rowIndex}"
                    data-admin-action
                    aria-label="Arsip"
                    title="Arsip">
                    ${inventoryIcon("arsip")}
                  </button>
                ` : ""}

              </div>

            </td>
          </tr>
        `;
      }).join("");
    }

    const info = $(`#${type}PageInfo`);

    if (info) {
      info.textContent = sorted.length
        ? `Menampilkan ${start + 1}–${Math.min(start + displayed.length, sorted.length)} dari ${sorted.length} data inventory`
        : "Tidak ada data";
    }

    const prev = $(`[data-prev="${type}"]`);
    const next = $(`[data-next="${type}"]`);

    if (prev) {
      prev.disabled = state.page[type] <= 1;
    }

    if (next) {
      next.disabled = state.page[type] >= totalPages;
    }

    const selectAll = $(`[data-qr-select-all="${type}"]`);

    if (selectAll && isAdmin()) {
      const visibleIndexes = displayed.map(row => rows.indexOf(row));
      const selectedCount = visibleIndexes.filter(
        index => state.selectedQR[type].has(index)
      ).length;

      selectAll.checked =
        visibleIndexes.length > 0 && selectedCount === visibleIndexes.length;
      selectAll.indeterminate =
        selectedCount > 0 && selectedCount < visibleIndexes.length;
    }

    updateSortIndicators(type);
  }

  // =======================================================
  // MODAL
  // =======================================================

  function openModal(title, content) {
    closeModal();

    const overlay = document.createElement("div");

    overlay.className = "inventory-modal-overlay";

    overlay.innerHTML = `
      <section
        class="inventory-modal"
        role="dialog"
        aria-modal="true">
        <button
          class="modal-close"
          type="button"
          aria-label="Tutup"
          title="Tutup">
          ${inventoryIcon("circle-x")}
        </button>

        <h3>${escape(title)}</h3>

        ${content}

      </section>
    `;

    document.body.appendChild(overlay);

    overlay.querySelector(
      ".modal-close"
    ).onclick = closeModal;

    overlay.addEventListener("click", event => {
      if (event.target === overlay) {
        closeModal();
      }
    });

    return overlay;
  }

  function closeModal() {
    $(".inventory-modal-overlay")?.remove();
  }
  // =======================================================
  // ICON
  // =======================================================
  function inventoryIcon(key) {
    return window.TechOpsIcons.render(key);
  }
  // =======================================================
  // DETAIL INVENTARIS — MODE BACA SAJA
  // =======================================================

  function showDetail(type, row) {
    openForm(type, row, true);
  }

  // =======================================================
  // FORM TAMBAH DAN EDIT
  // =======================================================

  function openForm(type, row = null, readonlyMode = false) {
    if (!readonlyMode && !isAdmin()) {
      alert("Silakan login sebagai Admin.");
      return;
    }

    const config = CONFIG[type];
    const editing = !!row;
    const viewing = readonlyMode === true;

    const fieldsByKey = new Map(
      config.fields.map(field => [field[0], field])
    );

    function renderField(key, fullWidth = false) {
      const field = fieldsByKey.get(key);

      if (!field) return "";

      const [, label, inputType] = field;

      let value = row?.[key] ?? "";

      if (key === "ftp") {
        value = normalizeDate(value);
      }

      const readonly = editing && key === "serial";
      const disabled = viewing;

      return `
        <label class="maintenance-field ${fullWidth ? "maintenance-field-wide" : ""}">

          <span>
            ${inventoryIcon(key)}
            ${escape(label)}
            ${config.required.includes(key) ? " *" : ""}
          </span>

          <input
            name="${key}"
            type="${inputType || "text"}"
            value="${escape(value)}"
            ${config.required.includes(key) ? "required" : ""}
            ${readonly ? "readonly" : ""}
            ${disabled ? "disabled" : ""}
            ${inputType === "number" ? 'min="0" step="1"' : ""}
            autocomplete="off">

        </label>
      `;
    }

    function renderSection(title, icon, keys, wideKeys = [], extra = "") {
      return `
        <section class="maintenance-form-section">

          <div class="maintenance-form-section-title">
            <span>${inventoryIcon(icon)}</span>
            <h3>${escape(title)}</h3>
          </div>

          <div class="maintenance-form-grid inventory-form-grid">

            ${keys.map(key =>
              renderField(key, wideKeys.includes(key))
            ).join("")}

            ${extra}

          </div>

        </section>
      `;
    }

    let sections = "";

    if (type === "computers") {
      sections = `
        ${renderSection(
          "Identitas Perangkat",
          "monitor",
          ["tahun", "komputer", "merek", "model", "serial"],
          ["serial"]
        )}

        ${renderSection(
          "Spesifikasi Hardware",
          "cpu",
          ["cpu", "core", "thread", "ram", "storage", "gpu"],
          ["cpu", "gpu"]
        )}

        ${renderSection(
          "Sistem dan Pengguna",
          "os",
          ["os", "pengguna"]
        )}
      `;

    } else {
      const mpCard = `
        <div class="maintenance-field">
          <span>
            ${inventoryIcon("mp")}
            Masa Pakai (otomatis)
          </span>

          <strong data-mp-preview>
            ${escape(calculateMP(row?.ftp))}
          </strong>
        </div>
      `;

      sections = `
        ${renderSection(
          "Identitas Perangkat",
          "printer",          
          ["unit", "merek", "model", "tinta", "serial"],
          ["serial"]
        )}

        ${renderSection(
          "Masa Pakai",
          "clock",
          ["ftp"],
          [],
          mpCard
        )}
      `;
    }

    const overlay = openModal(
      viewing
        ? `Detail ${type === "computers" ? "Komputer" : "Printer"}`
        : editing
          ? `Edit ${type === "computers" ? "Komputer" : "Printer"}`
          : `Tambah ${type === "computers" ? "Komputer" : "Printer"}`,

      `
        <form class="inventory-form maintenance-form">
          ${sections}
          <p
            class="inventory-form-message"
            role="alert">
          </p>
          <div class="inventory-form-footer">
            <button
              type="button"
              class="inventory-button"
              data-cancel>
              ${inventoryIcon("circle-x")}
              ${viewing ? "Tutup" : "Batal"}
            </button>

            ${viewing ? "" : `
              <button
                type="submit"
                class="inventory-button inventory-primary">
                ${inventoryIcon("check")}
                ${editing ? "Perubahan" : "Simpan"}
              </button>
            `}
          </div>
        </form>
      `
    );

    const form = $(".inventory-form", overlay);
    const message = $(".inventory-form-message", overlay);
    const mpPreview = $("[data-mp-preview]", overlay);

    const ftpInput = form.elements.namedItem("ftp");

    if (ftpInput && mpPreview) {
      ftpInput.addEventListener("input", () => {
        mpPreview.textContent = calculateMP(ftpInput.value);
      });
    }

    $("[data-cancel]", overlay).onclick = closeModal;

    // Detail hanya untuk membaca, tidak boleh menyimpan.
    if (viewing) return;

    form.addEventListener("submit", async event => {
      event.preventDefault();

      if (!isAdmin() || state.busy) return;

      const data = {};

      config.fields.forEach(([key]) => {
        const input = form.elements.namedItem(key);

        if (input) {
          data[key] = String(input.value || "").trim();
        }
      });

      if (type === "printers") {
        data.ftp = normalizeDate(data.ftp);
        data.mp = calculateMP(data.ftp);
      }

      if (editing) {
        data.serial = getSerial(row);
        data.status = row.status || "Aktif";
      } else {
        data.status = "Aktif";
      }

      state.busy = true;

      const button = $('button[type="submit"]', form);

      button.disabled = true;
      button.textContent = "Menyimpan...";

      try {
        await request(
          type,
          editing ? "update" : "create",
          { data }
        );

        closeModal();

        await load(type);

        alert("Data berhasil disimpan.");

      } catch (error) {
        message.textContent =
          error.message || "Gagal menyimpan data.";

        button.disabled = false;
        button.textContent = "Coba Lagi";

      } finally {
        state.busy = false;
      }
    });
  }

  // =======================================================
  // ARSIP DAN AKTIFKAN KEMBALI
  // =======================================================

  async function changeArchive(type, row, action) {
    if (!isAdmin()) return;

    const serial = getSerial(row);

    const label = type === "computers"
      ? "komputer"
      : "printer";

    const question = action === "archive"
      ? `Arsipkan ${label} ini? Data tidak akan dihapus.`
      : `Aktifkan kembali ${label} ini?`;

    if (!confirm(question)) return;

    try {
      await request(type, action, { serial });

      await load(type);

      alert("Status perangkat berhasil diperbarui.");

    } catch (error) {
      alert(
        error.message ||
        "Gagal memperbarui status."
      );
    }
  }


  const INK_COLOR_LABELS = {
    BK: "BK (Hitam)",
    C: "C (Cyan)",
    M: "M (Magenta)",
    Y: "Y (Yellow)"
  };

  // Dulu jumlah tinta per printer (BK/C/M/Y) tertulis tetap di kode
  // (js/ink.js). Sekarang ditanyakan lewat modal ini setiap kali
  // sebelum PDF dibuat, supaya bisa diubah tanpa mengubah kode kalau
  // kebijakan jumlah pengajuan berubah.
  async function startInkExport() {
    if (!isAdmin()) {
      alert("Fitur ini hanya dapat digunakan Admin.");
      return;
    }

    const engine = window.TechOpsInkExport;

    if (!engine || typeof engine.run !== "function") {
      alert("Mesin ekspor PDF belum tersedia.");
      return;
    }

    const colors = engine.colors || ["BK", "C", "M", "Y"];
    const defaults = engine.defaultQuantities || { BK: 2, C: 1, M: 1, Y: 1 };

    const overlay = openModal(
      "Jumlah Tinta per Printer",
      `
        <form class="inventory-form maintenance-form" data-ink-quantity-form>

          <p class="inventory-form-hint">
            Atur jumlah tinta yang diajukan untuk setiap printer
            aktif, per warna, sebelum laporan PDF dibuat.
          </p>

          <div class="maintenance-form-grid inventory-form-grid">
            ${colors.map(color => `
              <label class="maintenance-field">
                <span>${escape(INK_COLOR_LABELS[color] || color)}</span>
                <input
                  name="${color}"
                  type="number"
                  min="0"
                  step="1"
                  value="${escape(String(defaults[color] ?? 0))}"
                  required
                  autocomplete="off">
              </label>
            `).join("")}
          </div>

          <div class="inventory-form-footer">
            <button type="button" class="inventory-button" data-cancel>
              ${inventoryIcon("circle-x")}
              Batal
            </button>

            <button type="submit" class="inventory-button inventory-primary">
              ${inventoryIcon("pdf")}
              Buat PDF
            </button>
          </div>

        </form>
      `
    );

    $("[data-cancel]", overlay).onclick = closeModal;

    const form = $("[data-ink-quantity-form]", overlay);

    form.addEventListener("submit", async event => {
      event.preventDefault();

      const quantities = {};

      colors.forEach(color => {
        const input = form.elements.namedItem(color);
        quantities[color] = Number(input?.value) || 0;
      });

      closeModal();

      // Tab dibuka di dalam handler submit ini (klik tombol "Buat
      // PDF") supaya tetap dianggap aksi pengguna dan tidak
      // diblokir browser.
      const printWindow = window.open("about:blank", "_blank");

      if (!printWindow) {
        alert("Tab baru diblokir browser. Izinkan pop-up untuk situs ini.");
        return;
      }

      try {
        printWindow.document.write(
          "<!DOCTYPE html><html><body>Menyiapkan laporan Pengajuan Tinta...</body></html>"
        );

        await engine.run({ printWindow, quantities });

      } catch (error) {
        console.error("Pengajuan Tinta PDF gagal:", error);

        if (!printWindow.closed) {
          printWindow.close();
        }

        alert(error.message || "Gagal menyiapkan laporan.");
      }
    });
  }

  // =======================================================
  // INVENTORY QR
  // =======================================================

  function getSelectedQRRows(type) {
    return Array.from(state.selectedQR[type])
      .sort((a, b) => a - b)
      .map(index => getRows(type)[index])
      .filter(Boolean);
  }

  function toggleCurrentQRPage(type, checked) {
    if (!isAdmin()) return;

    const body = $(`#${type}TableBody`);

    if (!body) return;

    body.querySelectorAll("[data-qr-select]").forEach(
      checkbox => {
        const index = Number(checkbox.dataset.index);

        if (checked) {
          state.selectedQR[type].add(index);
        } else {
          state.selectedQR[type].delete(index);
        }
      }
    );

    drawTable(type);
  }

  async function startInventoryQR(type) {
    if (!isAdmin()) {
      alert("Fitur ini hanya dapat digunakan Admin.");
      return;
    }

    const engine = window.TechOpsInventoryQR;

    if (!engine || typeof engine.generate !== "function") {
      alert("Mesin QR belum tersedia. Periksa pemuatan inventory-qr.js.");
      return;
    }

    const selectedRows = getSelectedQRRows(type);

    if (!selectedRows.length) {
      alert("Pilih minimal satu perangkat terlebih dahulu.");
      return;
    }

    try {
      const result = await engine.generate(
        type,
        selectedRows
      );

      alert(
        `PDF berhasil dibuat.\n\n` +
        `File: ${result.filename}\n` +
        `Jumlah stiker: ${result.count}\n` +
        `Jumlah halaman: ${result.pages}`
      );

    } catch (error) {
      console.error("Pembuatan QR gagal:", error);

      alert(
        error.message || "Gagal membuat PDF QR."
      );
    }
  }

  // =======================================================
  // PILIHAN CHECKBOX QR
  // =======================================================

  document.addEventListener("change", event => {
    const checkbox = event.target.closest(
      "[data-qr-select]"
    );

    if (!checkbox) return;

    if (!isAdmin()) {
      checkbox.checked = false;
      return;
    }

    const type = checkbox.dataset.qrSelect;
    const index = Number(checkbox.dataset.index);

    if (checkbox.checked) {
      state.selectedQR[type].add(index);
    } else {
      state.selectedQR[type].delete(index);
    }
  });

  document.addEventListener("change", event => {
    const selectAll = event.target.closest(
      "[data-qr-select-all]"
    );

    if (!selectAll) return;

    toggleCurrentQRPage(
      selectAll.dataset.qrSelectAll,
      selectAll.checked
    );
  });
  // =======================================================
  // EVENT KLIK
  // =======================================================

  document.addEventListener("click", event => {
    const sortHeader = event.target.closest(
      "th[data-sort-type]"
    );

    if (sortHeader) {
      toggleSort(
        sortHeader.dataset.sortType,
        sortHeader.dataset.sortKey
      );

      return;
    }

    const button = event.target.closest("button");

    if (!button) return;

    if (button.dataset.qrGenerate) {
      startInventoryQR(
        button.dataset.qrGenerate
      );

      return;
    }
    if (button.dataset.inkExport === "pdf") {
      startInkExport();
      return;
    }

    const type =
      button.dataset.add ||
      button.dataset.refresh ||
      button.dataset.detail ||
      button.dataset.edit ||
      button.dataset.archive ||
      button.dataset.unarchive ||
      button.dataset.prev ||
      button.dataset.next ||
      button.dataset.pagesize;

    if (!type) return;

    if (button.dataset.add) {
      if (isAdmin()) {
        openForm(type);
      }

      return;
    }

    if (button.dataset.refresh) {
      load(type);
      return;
    }

    if (button.dataset.prev) {
      state.page[type]--;

      drawTable(type);

      return;
    }

    if (button.dataset.next) {
      state.page[type]++;

      drawTable(type);

      return;
    }

    if (button.dataset.detail) {
      const row = getRows(type)[
        Number(button.dataset.index)
      ];

      if (row) {
        showDetail(type, row);
      }

      return;
    }

    if (button.dataset.edit) {
      if (!isAdmin()) return;

      const row = getRows(type)[
        Number(button.dataset.index)
      ];

      if (row) {
        openForm(type, row);
      }

      return;
    }

    if (
      button.dataset.archive ||
      button.dataset.unarchive
    ) {
      if (!isAdmin()) return;

      const action = button.dataset.archive
        ? "archive"
        : "unarchive";

      const row = getRows(type)[
        Number(button.dataset.index)
      ];

      if (row) {
        changeArchive(type, row, action);
      }
    }
  });

  // Dukungan keyboard untuk header sorting.
  document.addEventListener("keydown", event => {
    if (
      event.key !== "Enter" &&
      event.key !== " "
    ) {
      return;
    }

    const header = event.target.closest(
      "th[data-sort-type]"
    );

    if (!header) return;

    event.preventDefault();

    toggleSort(
      header.dataset.sortType,
      header.dataset.sortKey
    );
  });

  // =======================================================
  // JUMLAH DATA PER HALAMAN
  // =======================================================

  document.addEventListener("change", event => {
    const select = event.target.closest(
      "[data-pagesize]"
    );

    if (!select) return;

    state.pageSize = select.value === "all"
      ? "all"
      : Number(select.value);

    state.page.computers = 1;
    state.page.printers = 1;

    drawTable("computers");
    drawTable("printers");
  });

  // =======================================================
  // TOMBOL ADMIN
  // =======================================================

  function refreshAdminButtons() {
    document
      .querySelectorAll(
        "[data-add], [data-hardware-scan], [data-ink-export], [data-qr-generate], [data-qr-select-all]"
      )
      .forEach(button => {
        button.hidden = !isAdmin();
      });
  }

  // =======================================================
  // AKSES DATA UNTUK HARDWARE SCANNER
  // =======================================================
      window.TechOpsInventory = {
        getComputers() {
          return state.computers;
        },

        getPrinters() {
          return state.printers;
        },

        refreshComputers() {
          return load("computers");
        }
      };
  // =======================================================
  // INISIALISASI
  // =======================================================

  function initialize() {
    renderPage("computers");
    renderPage("printers");

    refreshAdminButtons();

    function loadActivePage() {
      const page = window.TechOps?.getActivePage?.();

      if (page === "computers") {
        load("computers");

      } else if (page === "printers") {
        load("printers");
      }
    }

    document.addEventListener(
      "techops:pagechange",
      event => {
        const page = event.detail?.page;

        if (page === "computers") {
          load("computers");

        } else if (page === "printers") {
          load("printers");
        }
      }
    );

    document.addEventListener(
      "techops:authchange",
      () => {
        state.requestId.computers++;
        state.requestId.printers++;

        state.computers = [];
        state.printers = [];

        state.selectedQR.computers.clear();
        state.selectedQR.printers.clear();

        state.lastUpdated.computers = null;
        state.lastUpdated.printers = null;

        refreshAdminButtons();

        drawTable("computers");
        drawTable("printers");

        loadActivePage();
      }
    );

    document.addEventListener(
      "techops:admin-ui-updated",
      () => {
        refreshAdminButtons();

        drawTable("computers");
        drawTable("printers");
      }
    );

    loadActivePage();
  }

  document.addEventListener(
    "DOMContentLoaded",
    initialize
  );

})();
