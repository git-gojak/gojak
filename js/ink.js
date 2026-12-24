/* =========================================================
   GOJAK TECHOPS — PENGAJUAN TINTA
   File: js/ink.js

- Mesin perhitungan kebutuhan tinta
- Data dari API printers.list
- Printer Arsip tidak dihitung
- Jumlah tinta per printer (BK/C/M/Y) bisa diatur lewat modal
  sebelum PDF dibuat (lihat startInkExport() di js/inventory.js),
  bukan lagi angka tetap di kode
- Pembagian pembelian menjadi 4 tahap
- Laporan PDF melalui tab baru (Ctrl + P)
   ========================================================= */

(function () {
  "use strict";

  const COLORS = ["BK", "C", "M", "Y"];
  const STAGE_NAMES = ["Tahap 1", "Tahap 2", "Tahap 3", "Tahap 4"];

  const PRICES = {
    "001": { BK: 225000, C: 110000, M: 110000, Y: 110000 },
    "003": { BK: 110000, C: 110000, M: 110000, Y: 110000 },
    "664": { BK: 100000, C: 100000, M: 100000, Y: 100000 }
  };

  const state = { loading: false };

  // Jumlah tinta yang diajukan untuk setiap printer aktif, per warna.
  // Dulu ditulis langsung di kode (BK += 2, C/M/Y += 1 masing-masing).
  // Sekarang jadi nilai baku yang bisa diganti pengguna lewat modal
  // sebelum PDF dibuat (lihat startInkExport() di js/inventory.js).
  const DEFAULT_QUANTITIES = { BK: 2, C: 1, M: 1, Y: 1 };

  function normalizeQuantities(quantities) {
    const source = quantities || {};

    return COLORS.reduce((result, color) => {
      const value = Number(source[color]);

      result[color] = Number.isFinite(value) && value >= 0
        ? Math.floor(value)
        : DEFAULT_QUANTITIES[color];

      return result;
    }, {});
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

  function formatNumber(value) {
    return new Intl.NumberFormat("id-ID").format(Number(value) || 0);
  }

  function formatMoney(value) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(Number(value) || 0);
  }

  function isAdmin() {
    return window.TechOpsAPI?.isAuthenticated() === true;
  }

  function normalizeType(value) {
    const matches = [
      ...new Set(String(value || "").match(/\b001\b|\b003\b|\b664\b/g) || [])
    ];

    return matches.length === 1 ? matches[0] : "";
  }

  function isArchived(printer) {
    return String(printer.status || "").trim().toLowerCase() === "arsip";
  }

  function getUnit(printer) {
    return String(printer.unit || "").trim();
  }

  function calculate(printers, quantitiesPerPrinter) {
    const perPrinter = normalizeQuantities(quantitiesPerPrinter);
    const groups = new Map();
    const unsupported = [];
    const activePrinters = printers.filter(printer => !isArchived(printer));

    activePrinters.forEach(printer => {
      const unit = getUnit(printer);
      const type = normalizeType(printer.tinta);

      if (!unit || !type) {
        unsupported.push({
          unit: unit || "(Unit kosong)",
          serial: printer.serial || "-",
          tinta: printer.tinta || "(Tipe tinta tidak dikenali)",
          reason: !unit && !type
            ? "Unit dan tipe tinta belum valid"
            : !unit
              ? "Nama unit kosong"
              : "Tipe tinta tidak dikenali"
        });

        return;
      }

      const key = `${unit}||${type}`;

      if (!groups.has(key)) {
        groups.set(key, {
          unit,
          type,
          printers: 0,
          quantities: { BK: 0, C: 0, M: 0, Y: 0 },
          stages: Array.from(
            { length: STAGE_NAMES.length },
            () => ({ BK: 0, C: 0, M: 0, Y: 0 })
          )
        });
      }

      const row = groups.get(key);

      row.printers += 1;
      row.quantities.BK += perPrinter.BK;
      row.quantities.C += perPrinter.C;
      row.quantities.M += perPrinter.M;
      row.quantities.Y += perPrinter.Y;
    });

    const rows = [...groups.values()].sort((a, b) =>
      a.unit.localeCompare(b.unit, "id") ||
      a.type.localeCompare(b.type)
    );

    // Setiap tipe dan warna dibagi merata ke empat tahap.
    // Jika jumlah sama, pilih tahap dengan nilai anggaran terkecil.
    const stageTotals = Array(STAGE_NAMES.length).fill(0);
    const typeColorStageCounts = new Map();

    COLORS.forEach(color => {
      rows.forEach(row => {
        const price = PRICES[row.type][color];
        const key = `${row.type}||${color}`;

        if (!typeColorStageCounts.has(key)) {
          typeColorStageCounts.set(
            key,
            Array(STAGE_NAMES.length).fill(0)
          );
        }

        const counts = typeColorStageCounts.get(key);

        for (let i = 0; i < row.quantities[color]; i++) {
          let selectedStage = 0;

          for (let j = 1; j < STAGE_NAMES.length; j++) {
            if (
              counts[j] < counts[selectedStage] ||
              (
                counts[j] === counts[selectedStage] &&
                stageTotals[j] < stageTotals[selectedStage]
              )
            ) {
              selectedStage = j;
            }
          }

          row.stages[selectedStage][color] += 1;
          counts[selectedStage] += 1;
          stageTotals[selectedStage] += price;
        }
      });
    });

    const summaryMap = new Map();

    rows.forEach(row => {
      if (!summaryMap.has(row.type)) {
        summaryMap.set(row.type, {
          type: row.type,
          printers: 0,
          quantities: { BK: 0, C: 0, M: 0, Y: 0 },
          total: 0
        });
      }

      const summary = summaryMap.get(row.type);
      summary.printers += row.printers;

      COLORS.forEach(color => {
        const qty = row.quantities[color];

        summary.quantities[color] += qty;
        summary.total += qty * PRICES[row.type][color];
      });
    });

    const typeSummary = [...summaryMap.values()].sort(
      (a, b) => a.type.localeCompare(b.type)
    );

    const totalBottles = rows.reduce(
      (total, row) => total + COLORS.reduce(
        (sum, color) => sum + row.quantities[color], 0
      ),
      0
    );

    const totalCost = typeSummary.reduce(
      (sum, item) => sum + item.total,
      0
    );

    return {
      rows,
      typeSummary,
      stageTotals,
      unsupported,
      activeCount: activePrinters.length,
      countedPrinters: rows.reduce(
        (sum, row) => sum + row.printers,
        0
      ),
      totalBottles,
      totalCost
    };
  }

  async function loadData(onProgress, quantitiesPerPrinter) {
    onProgress?.("Mengambil data printer terbaru...");

    const printers = await window.TechOpsAPI.get(
      "printers.list",
      { includeArchived: true }
    );

    onProgress?.("Memvalidasi data printer...");

    if (!Array.isArray(printers)) {
      throw new Error("Data printer tidak berbentuk daftar.");
    }

    onProgress?.("Menghitung kebutuhan dan pembagian tinta...");

    return calculate(printers, quantitiesPerPrinter);
  }

  function getRowCost(row) {
    return COLORS.reduce(
      (sum, color) =>
        sum + row.quantities[color] * PRICES[row.type][color],
      0
    );
  }

  function getRowBottleCount(row) {
    return COLORS.reduce(
      (sum, color) => sum + row.quantities[color],
      0
    );
  }

  function getStageTypeSummary(rows, stageIndex) {
    const summary = new Map();

    rows.forEach(row => {
      if (!summary.has(row.type)) {
        summary.set(row.type, {
          type: row.type,
          quantities: { BK: 0, C: 0, M: 0, Y: 0 },
          total: 0
        });
      }

      const item = summary.get(row.type);
      const stage = row.stages[stageIndex];

      COLORS.forEach(color => {
        item.quantities[color] += stage[color];
        item.total += stage[color] * PRICES[row.type][color];
      });
    });

    return [...summary.values()].sort(
      (a, b) => a.type.localeCompare(b.type)
    );
  }

  function buildPrintDocument(data) {
    const totalByColor = color => data.rows.reduce(
      (sum, row) => sum + row.quantities[color],
      0
    );

    const { stageTotals } = data;

    const detailRows = data.rows.map(row => `
      <tr>
        <td class="text-left">${escapeHTML(row.unit)}</td>
        <td>${escapeHTML(row.type)}</td>
        <td>${formatNumber(row.printers)}</td>
        ${COLORS.map(color =>
          `<td>${formatNumber(row.quantities[color])}</td>`
        ).join("")}
        <td>${formatNumber(getRowBottleCount(row))}</td>
        <td class="text-right">${formatMoney(getRowCost(row))}</td>
      </tr>
    `).join("");

    const recapRows = data.typeSummary.map(item => `
      <tr>
        <td>${escapeHTML(item.type)}</td>
        <td>${formatNumber(item.printers)}</td>
        ${COLORS.map(color =>
          `<td>${formatNumber(item.quantities[color])}</td>`
        ).join("")}
        <td>${formatNumber(
          COLORS.reduce(
            (sum, color) => sum + item.quantities[color],
            0
          )
        )}</td>
        <td class="text-right">${formatMoney(item.total)}</td>
      </tr>
    `).join("");

    const stageRows = STAGE_NAMES.map((name, index) => `
      <tr>
        <td>${name}</td>
        <td class="text-right">${formatMoney(stageTotals[index])}</td>
        <td>${data.totalCost
          ? (
              stageTotals[index] / data.totalCost * 100
            ).toFixed(2).replace(".", ",") + "%"
          : "0%"
        }</td>
      </tr>
    `).join("");

    const stageSections = STAGE_NAMES.map((name, index) => {
      const summary = getStageTypeSummary(data.rows, index);
      const totals = { BK: 0, C: 0, M: 0, Y: 0 };

      const rows = summary.map(item => {
        COLORS.forEach(color => {
          totals[color] += item.quantities[color];
        });

        const bottles = COLORS.reduce(
          (sum, color) => sum + item.quantities[color],
          0
        );

        return `
          <tr>
            <td>${escapeHTML(item.type)}</td>
            ${COLORS.map(color =>
              `<td>${formatNumber(item.quantities[color])}</td>`
            ).join("")}
            <td>${formatNumber(bottles)}</td>
            <td class="text-right">${formatMoney(item.total)}</td>
          </tr>
        `;
      }).join("");

      const bottles = COLORS.reduce(
        (sum, color) => sum + totals[color],
        0
      );

      const cost = summary.reduce(
        (sum, item) => sum + item.total,
        0
      );

      return `
        <section class="print-stage">
          <h3>${name} — ${formatMoney(stageTotals[index])}</h3>

          <table>
            <thead>
              <tr>
                <th>Tipe</th>
                <th>BK</th>
                <th>C</th>
                <th>M</th>
                <th>Y</th>
                <th>Total Tinta</th>
                <th>Biaya</th>
              </tr>
            </thead>

            <tbody>
              ${rows || '<tr><td colspan="7">Belum ada data.</td></tr>'}

              <tr class="total">
                <td>TOTAL</td>
                ${COLORS.map(color =>
                  `<td>${formatNumber(totals[color])}</td>`
                ).join("")}
                <td>${formatNumber(bottles)}</td>
                <td class="text-right">${formatMoney(cost)}</td>
              </tr>
            </tbody>
          </table>
        </section>
      `;
    }).join("");

    const unsupportedRows = data.unsupported.map(item => `
      <tr>
        <td class="text-left">${escapeHTML(item.unit)}</td>
        <td>${escapeHTML(item.serial)}</td>
        <td>${escapeHTML(item.tinta)}</td>
        <td class="text-left">${escapeHTML(item.reason)}</td>
      </tr>
    `).join("");

    const generatedAt = new Intl.DateTimeFormat("id-ID", {
      dateStyle: "long",
      timeStyle: "short"
    }).format(new Date());

    return `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Pengajuan Tinta GoJak TechOps</title>
      </head>

      <body class="ink-print-document">
        <header class="print-header">
          <h1>Pengajuan Kebutuhan Tinta Printer</h1>
          <p>Data dibuat: ${escapeHTML(generatedAt)}</p>
        </header>

        <div class="print-summary">
          <div>
            <span>Printer Aktif</span>
            <strong>${formatNumber(data.activeCount)}</strong>
          </div>
          <div>
            <span>Printer Terhitung</span>
            <strong>${formatNumber(data.countedPrinters)}</strong>
          </div>
          <div>
            <span>Total Tinta</span>
            <strong>${formatNumber(data.totalBottles)}</strong>
          </div>
          <div>
            <span>Total Anggaran</span>
            <strong>${formatMoney(data.totalCost)}</strong>
          </div>
        </div>

        <section class="print-section">
          <h2>A. Rincian Pengajuan per Unit</h2>

          <table>
            <thead>
              <tr>
                <th>Unit</th>
                <th>Tipe</th>
                <th>Printer</th>
                <th>BK</th>
                <th>C</th>
                <th>M</th>
                <th>Y</th>
                <th>Total Tinta</th>
                <th>Total Biaya</th>
              </tr>
            </thead>

            <tbody>
              ${detailRows || '<tr><td colspan="9">Belum ada data.</td></tr>'}

              <tr class="total">
                <td colspan="2">TOTAL</td>
                <td>${formatNumber(data.countedPrinters)}</td>
                ${COLORS.map(color =>
                  `<td>${formatNumber(totalByColor(color))}</td>`
                ).join("")}
                <td>${formatNumber(data.totalBottles)}</td>
                <td class="text-right">${formatMoney(data.totalCost)}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="print-section print-page-break">
          <h2>B. Rekapitulasi Berdasarkan Tipe Tinta</h2>

          <table>
            <thead>
              <tr>
                <th>Tipe</th>
                <th>Printer</th>
                <th>BK</th>
                <th>C</th>
                <th>M</th>
                <th>Y</th>
                <th>Total Tinta</th>
                <th>Total Biaya</th>
              </tr>
            </thead>

            <tbody>
              ${recapRows || '<tr><td colspan="8">Belum ada data.</td></tr>'}

              <tr class="total">
                <td>TOTAL</td>
                <td>${formatNumber(data.countedPrinters)}</td>
                ${COLORS.map(color =>
                  `<td>${formatNumber(totalByColor(color))}</td>`
                ).join("")}
                <td>${formatNumber(data.totalBottles)}</td>
                <td class="text-right">${formatMoney(data.totalCost)}</td>
              </tr>
            </tbody>
          </table>

          <h2 class="print-subheading">
            Ringkasan Anggaran Empat Tahap
          </h2>

          <table>
            <thead>
              <tr>
                <th>Tahap</th>
                <th>Total Biaya</th>
                <th>Persentase</th>
              </tr>
            </thead>

            <tbody>${stageRows}</tbody>
          </table>
        </section>

        <section class="print-section">
          <h2>C. Rencana Pembelian Empat Tahap</h2>
          ${stageSections}
        </section>

        ${data.unsupported.length ? `
          <section class="print-section print-page-break">
            <h2>D. Data Printer Tidak Terhitung</h2>

            <p>
              ${formatNumber(data.unsupported.length)}
              printer perlu diperiksa dan belum masuk perhitungan.
            </p>

            <table>
              <thead>
                <tr>
                  <th>Unit</th>
                  <th>Serial</th>
                  <th>Tipe Tinta</th>
                  <th>Keterangan</th>
                </tr>
              </thead>

              <tbody>${unsupportedRows}</tbody>
            </table>
          </section>
        ` : ""}
      </body>
      </html>
    `;
  }

  async function exportPDF(data, onProgress, printWindow) {
    if (!data) {
      throw new Error("Data kebutuhan tinta belum tersedia.");
    }

    if (!printWindow || printWindow.closed) {
      throw new Error(
        "Tab laporan tidak tersedia. Klik tombol PDF kembali."
      );
    }

    const documentHTML = buildPrintDocument(data);

    const printCSS = `
      @page {
        size: A4 portrait;
        margin: 10mm;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body.ink-print-document {
        width: 100%;
        min-height: 100%;
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #172033;
        font-family: Arial, Helvetica, sans-serif;
        font-size: 11px;
        line-height: 1.45;
        color-scheme: light;
      }

      @media screen {
        body.ink-print-document {
          max-width: 210mm;
          margin: 0 auto;
          padding: 20px;
        }
      }

      .ink-print-document h1 {
        margin: 0 0 6px;
        color: #172033;
        font-size: 22px;
        font-weight: 700;
      }

      .ink-print-document h2 {
        margin: 20px 0 10px;
        color: #172033;
        font-size: 15px;
        font-weight: 700;
      }

      .ink-print-document h3 {
        margin: 14px 0 8px;
        color: #172033;
        font-size: 13px;
        font-weight: 700;
      }

      .ink-print-document p {
        margin: 4px 0 10px;
        color: #475569;
      }

      .ink-print-document .print-summary {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 8px;
        margin: 16px 0;
      }

      .ink-print-document .print-summary > div {
        padding: 10px;
        border: 1px solid #d8dee8;
        border-radius: 5px;
        background: #f5f7fa;
      }

      .ink-print-document .print-summary span {
        display: block;
        margin-bottom: 4px;
        color: #475569;
      }

      .ink-print-document .print-summary strong {
        display: block;
        color: #172033;
        font-size: 15px;
      }

      .ink-print-document table {
        width: 100%;
        margin: 8px 0 16px;
        border-collapse: collapse;
        border-spacing: 0;
        background: #ffffff;
        color: #172033;
        font-size: 9px;
      }

      .ink-print-document th,
      .ink-print-document td {
        padding: 6px 5px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #172033;
        text-align: center;
        vertical-align: middle;
      }

      .ink-print-document th {
        background: #e8eef6;
        color: #172033;
        font-weight: 700;
      }

      .ink-print-document td.text-left {
        text-align: left;
      }

      .ink-print-document td.text-right {
        text-align: right;
        white-space: nowrap;
      }

      .ink-print-document tr.total td {
        background: #eef2f7;
        color: #172033;
        font-weight: 700;
      }

      .ink-print-document .print-section,
      .ink-print-document .print-stage {
        margin-bottom: 18px;
        background: #ffffff;
        color: #172033;
      }

      .ink-print-document .print-page-break {
        break-before: page;
        page-break-before: always;
      }

      .ink-print-document .print-subheading {
        margin-top: 18px;
      }

      @media print {
        html,
        body.ink-print-document {
          padding: 0;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        thead {
          display: table-header-group;
        }

        tr,
        .print-stage,
        .print-summary {
          break-inside: avoid;
          page-break-inside: avoid;
        }

        h2,
        h3 {
          break-after: avoid;
          page-break-after: avoid;
        }
      }
    `;

    const styledHTML = documentHTML.replace(
      "</head>",
      `<style>${printCSS}</style></head>`
    );

    if (!styledHTML.includes("</head>")) {
      throw new Error("Struktur dokumen laporan tidak valid.");
    }

    printWindow.document.open();
    printWindow.document.write(styledHTML);
    printWindow.document.close();
    printWindow.focus();

    onProgress?.("Laporan siap dicetak (tekan Ctrl + P untuk simpan PDF).");

    return true;
  }

  async function run(options = {}) {
    if (!isAdmin()) {
      throw new Error("Ekspor PDF hanya dapat digunakan Admin.");
    }

    if (state.loading) {
      throw new Error("Proses ekspor sedang berjalan.");
    }

    if (!options.printWindow || options.printWindow.closed) {
      throw new Error(
        "Tab laporan tidak tersedia. Klik tombol PDF kembali."
      );
    }

    state.loading = true;

    try {
      const data = await loadData(options.onProgress, options.quantities);

      await exportPDF(
        data,
        options.onProgress,
        options.printWindow
      );

      return true;
    } catch (error) {
      if (options.printWindow && !options.printWindow.closed) {
        options.printWindow.close();
      }
      throw error;
    } finally {
      state.loading = false;
    }
  }

  window.TechOpsInkExport = {
    run,
    colors: COLORS,
    defaultQuantities: { ...DEFAULT_QUANTITIES }
  };
})();
