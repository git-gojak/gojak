
(function () {
  "use strict";

  const state = {
    type: "computers",
    category: "attention",
    rows: [],
    page: 1,
    busy: false
  };

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const standard = () =>
    window.TechOpsEvalStandard;

  function escapeHTML(value) {
    return String(value ?? "-").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function normalizeRows(value) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.items)) return value.items;
    return [];
  }

  function apiMethod() {
    const api = window.TechOpsAPI;

    if (!api) {
      throw new Error("TechOpsAPI belum tersedia.");
    }

    const admin =
      typeof api.isAuthenticated === "function" &&
      api.isAuthenticated();

    const method = admin
      ? api.get
      : api.getPublic;

    if (typeof method !== "function") {
      throw new Error("API pembacaan data tidak tersedia.");
    }

    return method.bind(api);
  }

  async function fetchData(type) {
    const get = apiMethod();

    const devices = await get(
      type === "computers"
        ? "computers.list"
        : "printers.list",
      {
        includeArchived: false
      }
    );

    let maintenance = null;

    if (type === "printers") {
      try {
        maintenance = normalizeRows(
          await get("maintenance.list")
        );
      } catch (error) {
        console.warn(
          "Riwayat Maintenance tidak tersedia untuk evaluasi printer:",
          error
        );
      }
    }

    const rows = normalizeRows(devices).filter(row =>
      String(row.status || "Aktif")
        .trim()
        .toLowerCase() !== "arsip"
    );

    return {
      rows,
      maintenance
    };
  }

  // -----------------------------------------------------
  // PEMBACAAN DAN NORMALISASI DATA MENTAH
  // -----------------------------------------------------

  function ageFromYear(value) {
    const year = Number(
      String(value ?? "").trim()
    );

    const currentYear = new Date().getFullYear();

    return Number.isInteger(year) &&
      year >= 1900 &&
      year <= currentYear
        ? currentYear - year
        : null;
  }

  function parseDate(value) {
    if (!value) return null;

    const text = String(value).trim();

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

    const date = new Date(
      year,
      month - 1,
      day
    );

    return date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day
        ? date
        : null;
  }

  function ageFromDate(value) {
    const date = parseDate(value);
    const today = new Date();

    if (!date || date > today) {
      return null;
    }

    let age =
      today.getFullYear() -
      date.getFullYear();

    const anniversary = new Date(
      today.getFullYear(),
      date.getMonth(),
      date.getDate()
    );

    if (today < anniversary) {
      age--;
    }

    return age >= 0 ? age : null;
  }

  function getCpuClass(value) {
    const text = String(value ?? "").toUpperCase();

    let match = text.match(
      /\bCORE\s*I([3579])\b|\bI([3579])[-\s]?\d{4,5}\b/
    );

    if (match) {
      return Number(match[1] || match[2]);
    }

    match = text.match(
      /\bRYZEN\s*([3579])\b/
    );

    return match
      ? Number(match[1])
      : null;
  }
     function getIntelGeneration(value) {
    const text = String(value ?? "").toUpperCase();

    const match = text.match(
      /\bI[3579][-\s]?(\d{4,5})(?:G\d)?\b/
    );

    if (!match) return null;

    const model = match[1];
    const firstTwo = Number(model.slice(0, 2));

    if (
      model.length === 5 ||
      (firstTwo >= 10 && firstTwo <= 19)
    ) {
      return firstTwo;
    }

    return Number(model.charAt(0));
  }
  function getRam(value) {
    const text = String(value ?? "").toUpperCase();

    const typeMatch = text.match(
      /\bDDR\s*([345])\b/
    );

    const capacityMatch = text.match(
      /(\d+(?:[.,]\d+)?)\s*GB\b/
    );

    return {
      type: typeMatch
        ? `DDR${typeMatch[1]}`
        : null,

      capacity: capacityMatch
        ? Number(
            capacityMatch[1].replace(",", ".")
          )
        : null
    };
  }

  function isValidStatus(status, cfg) {
    return Boolean(cfg?.status?.labels?.[status]);
  }

  function statusLabel(status, cfg) {
    return cfg.status.labels[status] ||
      cfg.status.labels[cfg.status.defaultMissing];
  }

  function makeParam(name, value, status, reason, cfg) {
    const safeStatus = isValidStatus(status, cfg)
      ? status
      : cfg.status.defaultMissing;

    return {
      name,
      value: value ?? "Tidak tercatat",
      status: safeStatus,
      label: statusLabel(safeStatus, cfg),
      reason: reason || ""
    };
  }

  // -----------------------------------------------------
  // MESIN ATURAN UMUM
  // Membaca band/status dari eval-standard.js
  // -----------------------------------------------------

  function evaluateBands(
    value,
    rules,
    missingStatus,
    missingReason,
    name,
    displayValue,
    cfg
  ) {
    if (
      !Number.isFinite(value) ||
      !Array.isArray(rules) ||
      !rules.length
    ) {
      return makeParam(
        name,
        displayValue ?? "Tidak diketahui",
        missingStatus,
        missingReason,
        cfg
      );
    }

    const rule = rules.find(item =>
      item.max === undefined ||
      value <= Number(item.max)
    );

    if (!rule) {
      return makeParam(
        name,
        displayValue,
        missingStatus,
        missingReason,
        cfg
      );
    }

    return makeParam(
      name,
      displayValue,
      rule.status,
      rule.reason,
      cfg
    );
  }

  function evaluateAge(value, rules, cfg, name) {
    let age = null;

    if (rules.field === "tahun") {
      age = ageFromYear(value);
    } else {
      age = ageFromDate(value);
    }

    if (age === null) {
      return makeParam(
        name,
        "Tidak diketahui",
        rules.missingStatus,
        rules.missingReason,
        cfg
      );
    }

    return evaluateBands(
      age,
      rules.bands,
      rules.missingStatus,
      rules.missingReason,
      name,
      `${age} ${rules.unit || "tahun"}`,
      cfg
    );
  }

  function weightedResult(parameters, weights, cfg) {
    const totals = {};

    cfg.status.order.forEach(key => {
      totals[key] = 0;
    });

    parameters.forEach(item => {
      const weight = Number(
        weights?.[item.key] ?? 1
      );

      if (
        Number.isFinite(weight) &&
        weight > 0 &&
        Object.prototype.hasOwnProperty.call(
          totals,
          item.status
        )
      ) {
        totals[item.status] += weight;
      }
    });

    const max = Math.max(
      0,
      ...Object.values(totals)
    );

    const tied = cfg.status.order.filter(
      key => totals[key] === max
    );

    const status = cfg.status.tie === "better"
      ? tied[0]
      : tied[tied.length - 1];

    return {
      status: status || cfg.status.defaultMissing,
      totals
    };
  }

  // -----------------------------------------------------
  // EVALUASI KOMPUTER
  // -----------------------------------------------------

  function evaluateComputer(row, rules, cfg) {
    const parameters = [];

    const age = rules.age.field === "tahun"
      ? ageFromYear(row[rules.age.field])
      : ageFromDate(row[rules.age.field]);

    parameters.push({
      key: "age",
      ...evaluateAge(
        row[rules.age.field],
        rules.age,
        cfg,
        "Usia perangkat"
      )
    });

       const cpuRaw = row[rules.cpu.field];
    const cpuClass = getCpuClass(cpuRaw);
    const intelGeneration = getIntelGeneration(cpuRaw);

    const cpuStatus = cpuClass === null
      ? rules.cpu.unknownStatus
      : (
          rules.cpu.classMap[String(cpuClass)] ||
          rules.cpu.unknownStatus
        );

    const cpuReason = cpuClass === null
      ? rules.cpu.unknownReason
      : (
          rules.cpu.reasons?.[String(cpuClass)] ||
          `Kelas prosesor ${cpuRaw || "tidak diketahui"} dinilai ${statusLabel(cpuStatus, cfg)}.`
        );

    const coreValue = row[rules.core.field];

    const coreNumber =
      coreValue === "" || coreValue == null
        ? NaN
        : Number(coreValue);

    const coreParam = evaluateBands(
      coreNumber,
      rules.core.bands,
      rules.core.missingStatus,
      rules.core.missingReason,
      "Core",
      coreValue,
      cfg
    );

    const threadValue = row[rules.thread.field];

    const threadNumber =
      threadValue === "" || threadValue == null
        ? NaN
        : Number(threadValue);

    const threadParam = evaluateBands(
      threadNumber,
      rules.thread.bands,
      rules.thread.missingStatus,
      rules.thread.missingReason,
      "Thread",
      threadValue,
      cfg
    );

    let processorParam;

    if (intelGeneration !== null) {
      processorParam = evaluateBands(
        intelGeneration,
        rules.processor.intelGeneration,
        rules.cpu.unknownStatus,
        rules.cpu.unknownReason,
        "Prosesor",
        `${cpuRaw} (Generasi ${intelGeneration})`,
        cfg
      );
    } else {
      const processorResult = weightedResult(
        [
          { key: "cpu", status: cpuStatus },
          { key: "core", status: coreParam.status },
          { key: "thread", status: threadParam.status }
        ],
        {
          cpu: 1,
          core: 1,
          thread: 1
        },
        cfg
      );

      processorParam = makeParam(
        "Prosesor",
        [
          cpuRaw || "CPU tidak tercatat",
          `Core: ${coreValue ?? "Tidak tercatat"}`,
          `Thread: ${threadValue ?? "Tidak tercatat"}`
        ].join(" · "),
        processorResult.status,
        "Penilaian prosesor AMD atau prosesor non-Intel menggunakan gabungan aturan kelas CPU, Core, dan Thread yang lama.",
        cfg
      );
    }

    parameters.push({
      key: "processor",
      ...processorParam
    });
    
    const ramRaw = row[rules.ram.field];
    const ram = getRam(ramRaw);

    let ramParam;

    const below = rules.ram.belowMinimum;

    if (
      ram.capacity !== null &&
      below &&
      ram.capacity < Number(below.maxExclusiveGb)
    ) {
      ramParam = makeParam(
        "RAM",
        ramRaw,
        below.status,
        below.reason,
        cfg
      );

    } else if (
      !ramRaw ||
      (ram.type === null && ram.capacity === null)
    ) {
      ramParam = makeParam(
        "RAM",
        ramRaw,
        rules.ram.missingStatus,
        rules.ram.missingReason,
        cfg
      );

    } else if (
      !ram.type ||
      !rules.ram.types[ram.type]
    ) {
      ramParam = makeParam(
        "RAM",
        ramRaw,
        rules.ram.unknownTypeStatus,
        rules.ram.unknownTypeReason,
        cfg
      );

    } else {
      const typeRule = rules.ram.types[ram.type];

      if (typeRule.status) {
        ramParam = makeParam(
          "RAM",
          ramRaw,
          typeRule.status,
          typeRule.reason,
          cfg
        );
      } else {
        ramParam = evaluateBands(
          ram.capacity,
          typeRule.bands,
          rules.ram.missingStatus,
          rules.ram.missingReason,
          "RAM",
          ramRaw,
          cfg
        );
      }
    }

    parameters.push({
      key: "ram",
      ...ramParam
    });

    const storageRaw = row[rules.storage.field];

    const storageText = String(
      storageRaw ?? ""
    ).toLowerCase();

    const storageRule = (
      rules.storage.rules || []
    ).find(rule =>
      (rule.matches || []).some(token =>
        storageText.includes(
          String(token).toLowerCase()
        )
      )
    );

    parameters.push({
      key: "storage",
      ...makeParam(
        "Storage",
        storageRaw,
        storageRule?.status ||
          rules.storage.unknownStatus,
        storageRule?.reason ||
          rules.storage.unknownReason,
        cfg
      )
    });

    // Aturan khusus platform tidak layak di-upgrade.
    const special = rules.specialRule;
    const conditions = special.conditions || {};

    // Intel generasi 1 sampai 5 langsung Perlu Diganti.
    const oldIntelPlatform =
      intelGeneration !== null &&
      intelGeneration >= 1 &&
      intelGeneration <= 5;

    // Aturan khusus AMD/non-Intel tetap menggunakan aturan lama.
    const specialMatched = Boolean(
      special.enabled &&
      intelGeneration === null &&
      age !== null &&
      age >= Number(conditions.minAge) &&
      cpuClass === Number(conditions.cpuClass) &&
      coreValue !== "" &&
      coreValue != null &&
      Number.isFinite(coreNumber) &&
      coreNumber <= Number(conditions.maxCore) &&
      ram.type === conditions.ramType
    );

    const result = weightedResult(
      parameters,
      rules.weights,
      cfg
    );

    return {
      status: oldIntelPlatform
        ? "replacement"
        : specialMatched
          ? special.outcome
          : result.status,

      parameters,

      specialReason: oldIntelPlatform
        ? `Prosesor Intel generasi ${intelGeneration} termasuk platform lama dan tidak layak di-upgrade hanya dengan mengganti CPU.`
        : specialMatched
          ? special.reason
          : "",

      totals: result.totals
    };
  }
  // -----------------------------------------------------
  // EVALUASI PRINTER
  // -----------------------------------------------------

  function countRepairs(row, maintenance, rules) {
    const serial = String(
      row[rules.serialField] ?? ""
    ).trim().toUpperCase();

    if (
      !serial ||
      !Array.isArray(maintenance)
    ) {
      return null;
    }

    const assetValues = (
      rules.assetValues || []
    ).map(value =>
      String(value).trim().toLowerCase()
    );

    const activityValue = String(
      rules.activityValue || ""
    ).trim().toLowerCase();

    return maintenance.filter(item => {
      const itemSerial = String(
        item[rules.serialField] ?? ""
      ).trim().toUpperCase();

      const asset = String(
        item[rules.assetField] ?? ""
      ).trim().toLowerCase();

      const activity = String(
        item[rules.activityField] ?? ""
      ).trim().toLowerCase();

      return itemSerial === serial &&
        assetValues.includes(asset) &&
        activity === activityValue;
    }).length;
  }

  function evaluatePrinter(row, maintenance, rules, cfg) {
    const parameters = [];

    parameters.push({
      key: "age",
      ...evaluateAge(
        row[rules.age.field],
        rules.age,
        cfg,
        "Usia printer"
      )
    });

    const repairs = countRepairs(
      row,
      maintenance,
      rules.repairs
    );

    parameters.push({
      key: "repairs",
      ...evaluateBands(
        repairs === null ? NaN : repairs,
        rules.repairs.bands,
        rules.repairs.missingStatus,
        rules.repairs.missingReason,
        "Riwayat perbaikan",
        repairs === null
          ? "Tidak diketahui"
          : `${repairs} kali`,
        cfg
      )
    });

    const result = weightedResult(
      parameters,
      rules.weights,
      cfg
    );

    return {
      status: result.status,
      parameters,
      specialReason: "",
      totals: result.totals
    };
  }

  // -----------------------------------------------------
  // PROSES SEMUA PERANGKAT
  // -----------------------------------------------------

  function evaluateRows(type, rows, maintenance) {
    const cfg = standard();

    if (
      !cfg ||
      !cfg.status ||
      !cfg.computer ||
      !cfg.printer
    ) {
      throw new Error(
        "File standar evaluasi belum termuat."
      );
    }

    const rules = type === "computers"
      ? cfg.computer
      : cfg.printer;

    return rows.map(row => ({
      row,

      evaluation: type === "computers"
        ? evaluateComputer(row, rules, cfg)
        : evaluatePrinter(
            row,
            maintenance,
            rules,
            cfg
          )
    }));
  }

  function deviceName(item) {
    const row = item.row;

    return state.type === "computers"
      ? (
          row.komputer ||
          row.serial ||
          "Komputer tanpa nama"
        )
      : (
          [row.merek, row.model]
            .filter(Boolean)
            .join(" ") ||
          row.serial ||
          "Printer tanpa nama"
        );
  }

  function pageSize() {
    const value = Number(
      standard()?.pageSize
    );

    return Number.isInteger(value) && value > 0
      ? value
      : 5;
  }

  // -----------------------------------------------------
  // MODAL EVALUASI
  // -----------------------------------------------------

  function openModal() {
    closeModal();

    const overlay = document.createElement("div");

    overlay.className =
      "inventory-modal-overlay";

    overlay.id = "techopsEvalModal";

    overlay.innerHTML = `
      <section
        class="inventory-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="evalModalTitle">

        <button
          class="modal-close"
          type="button"
          data-eval-close
          aria-label="Tutup">

          ${window.TechOpsIcons.render("circle-x")}

        </button>

        <h3 id="evalModalTitle">
          Evaluasi ${
            state.type === "computers"
              ? "Komputer"
              : "Printer"
          }
        </h3>

        <div
          class="inventory-summary"
          id="evalCategorySummary">
        </div>

        <div id="evalListArea">
          <p>Memuat hasil evaluasi...</p>
        </div>

      </section>
    `;

    document.body.appendChild(overlay);

    overlay.addEventListener("click", event => {
      if (event.target === overlay) {
        closeModal();
      }
    });

    renderCategories();
  }

  function closeModal() {
    $("#techopsEvalModal")?.remove();
  }

  // -----------------------------------------------------
  // KATEGORI DAN JUMLAH PERANGKAT
  // -----------------------------------------------------

    function renderCategories() {
    const cfg = standard();
    const counts = {};

    cfg.status.order.forEach(key => {
      counts[key] = 0;
    });

    state.rows.forEach(item => {
      counts[item.evaluation.status] =
        (counts[item.evaluation.status] || 0) + 1;
    });

    const target = $("#evalCategorySummary");

    if (!target) return;

    target.innerHTML = `
      <div class="inventory-summary" role="tablist">
        ${cfg.status.order.map(key => `
          <button
            type="button"
            class="inventory-button ${
              state.category === key
                ? "inventory-primary"
                : ""
            }"
            role="tab"
            aria-selected="${state.category === key}"
            data-eval-category="${escapeHTML(key)}">

            ${escapeHTML(cfg.status.labels[key])}:
            <strong>${counts[key] || 0}</strong>

          </button>
        `).join("")}
      </div>
    `;

    renderList();
  }
  // -----------------------------------------------------
  // DAFTAR HASIL DAN PAGINATION
  // -----------------------------------------------------

  function renderList() {
    const target = $("#evalListArea");

    if (!target) return;

    const cfg = standard();

    const filtered = state.rows
      .filter(item =>
        item.evaluation.status === state.category
      )
      .sort((a, b) => {
        // Printer tetap menggunakan urutan lama.
        if (state.type !== "computers") {
          const unit = String(
            a.row.unit || ""
          ).localeCompare(
            String(b.row.unit || ""),
            "id",
            { sensitivity: "base" }
          );

          if (unit) return unit;

          return String(a.row.serial || "").localeCompare(
            String(b.row.serial || ""),
            "id",
            {
              numeric: true,
              sensitivity: "base"
            }
          );
        }

        const rules = standard().computer;

        function getSpecOrder(row) {
          const cpu = row[rules.cpu.field] || "";
          const cpuClass = getCpuClass(cpu) || 0;
          const generation = getIntelGeneration(cpu) || 0;

          const core = Number(row[rules.core.field]) || 0;
          const thread = Number(row[rules.thread.field]) || 0;

          const ram = getRam(row[rules.ram.field]);

          const ramTypeOrder = {
            DDR3: 1,
            DDR4: 2,
            DDR5: 3
          };

          const ramType = ramTypeOrder[ram.type] || 0;
          const ramCapacity = ram.capacity || 0;

          const storage = String(
            row[rules.storage.field] || ""
          ).toLowerCase();

          let storageOrder = 0;

          if (storage.includes("hdd")) {
            storageOrder = 1;
          } else if (storage.includes("ssd")) {
            storageOrder = 2;
          } else if (storage.includes("nvme")) {
            storageOrder = 3;
          }

          return [
            cpuClass,
            generation,
            core,
            thread,
            ramType,
            ramCapacity,
            storageOrder
          ];
        }

        const left = getSpecOrder(a.row);
        const right = getSpecOrder(b.row);

        // Layak: tertinggi lebih dahulu.
        // Kategori lainnya: terendah lebih dahulu.
        const direction =
          state.category === "suitable" ? -1 : 1;

        for (let i = 0; i < left.length; i++) {
          if (left[i] !== right[i]) {
            return (left[i] - right[i]) * direction;
          }
        }

        // Jika spesifikasi sama, urutkan berdasarkan Unit.
        const unit = String(
          a.row.unit || ""
        ).localeCompare(
          String(b.row.unit || ""),
          "id",
          { sensitivity: "base" }
        );

        if (unit) return unit;

        // Jika Unit sama, urutkan berdasarkan nama komputer.
        return String(a.row.komputer || "").localeCompare(
          String(b.row.komputer || ""),
          "id",
          {
            numeric: true,
            sensitivity: "base"
          }
        );
      });

    const size = pageSize();

    const pages = Math.max(
      1,
      Math.ceil(filtered.length / size)
    );

    state.page = Math.min(
      state.page,
      pages
    );

    const start =
      (state.page - 1) * size;

    const pageRows = filtered.slice(
      start,
      start + size
    );

      const cards = pageRows.map(item => {
      const row = item.row;
      const resultIndex = state.rows.indexOf(item);

      const statusColorClass = {
        suitable: "techops-icon-color-green",
        attention: "techops-icon-color-yellow",
        replacement: "techops-icon-color-red"
      }[item.evaluation.status] || "";

      const identity = state.type === "computers"
        ? `
          <div>
            <strong class="${statusColorClass}">
              ${escapeHTML(row.komputer || "-")}
            </strong>
            <small>
              ${escapeHTML(row.pengguna || "-")}
            </small>
          </div>
        `
        : `
          <div>
            <strong class="${statusColorClass}">
              ${escapeHTML(row.serial || "-")}
            </strong>
            <small>
              ${escapeHTML(
                [
                  row.unit,
                  row.merek,
                  row.model
                ].filter(Boolean).join(" · ") || "-"
              )}
            </small>
          </div>
        `;

      return `
        <div class="flex-between">
          ${identity}

          <button
            type="button"
            class="inventory-sort-button"
            data-eval-detail="${resultIndex}"
            aria-label="Detail evaluasi"
            title="Detail">

            ${window.TechOpsIcons.render("detail")}

          </button>
        </div>
      `;
    }).join("");

    target.innerHTML = `
      ${
        cards ||
        '<p class="empty-state">Tidak ada perangkat pada kategori ini.</p>'
      }

      <div class="inventory-footer">

        <span>
          Halaman ${state.page} dari ${pages}
          · ${filtered.length} perangkat
        </span>

        <div class="inventory-pagination">

          <button
            type="button"
            class="inventory-button"
            data-eval-prev
            ${state.page <= 1 ? "disabled" : ""}>

            ${window.TechOpsIcons.render("back")}

          </button>

          <button
            type="button"
            class="inventory-button"
            data-eval-next
            ${state.page >= pages ? "disabled" : ""}>

            ${window.TechOpsIcons.render("next")}

          </button>

        </div>
      </div>
    `;
  }

  // -----------------------------------------------------
  // DETAIL HASIL EVALUASI
  // -----------------------------------------------------

  function showDetail(index) {
    const item = state.rows[Number(index)];

    if (!item) return;

    const cfg = standard();
    const result = item.evaluation;

    const html = `
      <div class="eval-detail">

        <p>
          <strong>
            ${escapeHTML(deviceName(item))}
          </strong>
        </p>

        <p>
          Hasil akhir:
          <strong>
            ${escapeHTML(cfg.status.labels[result.status])}
          </strong>
        </p>

        ${
          result.specialReason
            ? `<p>${escapeHTML(result.specialReason)}</p>`
            : ""
        }

        <div class="inventory-table-wrap">

          <table class="inventory-table">

            <thead>
              <tr>
                <th>Parameter</th>
                <th>Data perangkat</th>
                <th>Hasil</th>
                <th>Alasan</th>
              </tr>
            </thead>

            <tbody>
              ${result.parameters.map(parameter => `
                <tr>
                  <td>${escapeHTML(parameter.name)}</td>
                  <td>${escapeHTML(parameter.value)}</td>
                  <td>${escapeHTML(parameter.label)}</td>
                  <td>
                    ${escapeHTML(
                      parameter.reason || "Memenuhi standar."
                    )}
                  </td>
                </tr>
              `).join("")}
            </tbody>

          </table>

        </div>

        <button
          type="button"
          class="inventory-button"
          data-eval-back>

          ${window.TechOpsIcons.render("back")}
          Kembali

        </button>

      </div>
    `;

    const area = $("#evalListArea");

    if (area) {
      area.innerHTML = html;
    }
  }

  // -----------------------------------------------------
  // MULAI EVALUASI
  // -----------------------------------------------------

  async function start(type) {
    if (state.busy) return;

    if (!standard()) {
      alert("Standar evaluasi belum dimuat.");
      return;
    }

    state.busy = true;
    state.type = type;
    state.category = "attention";
    state.page = 1;
    state.rows = [];

    openModal();

    try {
      const data = await fetchData(type);

      state.rows = evaluateRows(
        type,
        data.rows,
        data.maintenance
      );

      renderCategories();

    } catch (error) {
      const area = $("#evalListArea");

      if (area) {
        area.innerHTML = `
          <p role="alert">
            ${escapeHTML(
              error.message ||
              "Gagal mengambil data evaluasi."
            )}
          </p>
        `;
      }

      console.error(
        "Evaluasi perangkat gagal:",
        error
      );

    } finally {
      state.busy = false;
    }
  }

  // -----------------------------------------------------
  // EVENT KLIK
  // -----------------------------------------------------

  document.addEventListener("click", event => {
    const button = event.target.closest("button");

    if (!button) return;

    if (button.dataset.evaluateType) {
      start(button.dataset.evaluateType);
      return;
    }

    if (button.hasAttribute("data-eval-close")) {
      closeModal();
      return;
    }

    if (button.dataset.evalCategory) {
      state.category = button.dataset.evalCategory;
      state.page = 1;
      renderCategories();
      return;
    }

    if (button.hasAttribute("data-eval-prev")) {
      state.page = Math.max(
        1,
        state.page - 1
      );

      renderList();
      return;
    }

    if (button.hasAttribute("data-eval-next")) {
      state.page++;
      renderList();
      return;
    }

    if (button.dataset.evalDetail !== undefined) {
      showDetail(button.dataset.evalDetail);
      return;
    }

    if (button.hasAttribute("data-eval-back")) {
      renderList();
    }
  });

  // Akses pengujian tetap tersedia tanpa mengubah alur aplikasi.
  window.TechOpsEvaluation = {
    evaluateRows
  };

})();
