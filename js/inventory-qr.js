
(function () {
  "use strict";

  // =======================================================
  // GOJAK TECHOPS — INVENTORY QR
  // Mesin QR khusus Inventaris Komputer dan Printer.
  // Data diterima dari inventory.js, tanpa request API.
  // =======================================================

  const CONFIG = {
    qrLibrary:
      "https://cdn.jsdelivr.net/npm/qr-code-styling@1.9.2/lib/qr-code-styling.js",

    pdfLibrary:
      "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js",

    pageWidth: 210,
    pageHeight: 297,

    marginLeft: 4,
    marginTop: 4,

    stickerWidth: 18.8,
    stickerHeight: 25.5,

    gapX: 1.5,
    gapY: 1.2,

    columns: 10,
    rowsPerPage: 11,

    qrSize: 512,
    qrMargin: 20
  };

  const state = {
    busy: false,
    librariesReady: false,
    libraryPromise: null
  };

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

  function serialOf(row) {
    return String(row?.serial ?? "").trim();
  }

  function nameOf(row, type) {
    if (type === "computers") {
      return String(
        row?.komputer ??
        row?.nama_komputer ??
        row?.computer_name ??
        ""
      ).trim();
    }

    return String(row?.unit ?? "").trim();
  }

  function getInventoryRows(type) {
    const inventory = window.TechOpsInventory;

    if (!inventory) return [];

    const getter = type === "computers"
      ? inventory.getComputers
      : inventory.getPrinters;

    if (typeof getter !== "function") return [];

    const rows = getter();

    return Array.isArray(rows) ? rows : [];
  }

  // =======================================================
  // VALIDASI DATA
  // =======================================================

  function validateRows(type, selectedRows) {
    if (!["computers", "printers"].includes(type)) {
      throw new Error("Jenis inventaris tidak valid.");
    }

    if (!Array.isArray(selectedRows) || !selectedRows.length) {
      throw new Error("Pilih minimal satu perangkat.");
    }

    const computers = getInventoryRows("computers");
    const printers = getInventoryRows("printers");

    const allRows = [
      ...computers,
      ...printers
    ];

    const serialCounts = new Map();

    allRows.forEach(row => {
      const serial = serialOf(row);

      if (!serial) return;

      const key = serial.toLocaleLowerCase("id-ID");

      serialCounts.set(
        key,
        (serialCounts.get(key) || 0) + 1
      );
    });

    const seen = new Set();
    const valid = [];

    selectedRows.forEach(selected => {
      const serial = serialOf(selected);
      const name = nameOf(selected, type);

      if (!serial) {
        throw new Error("Ada perangkat dengan serial kosong.");
      }

      const key = serial.toLocaleLowerCase("id-ID");

      if (seen.has(key)) {
        throw new Error(
          `Serial ${serial} terpilih lebih dari satu kali.`
        );
      }

      seen.add(key);

      if ((serialCounts.get(key) || 0) > 1) {
        throw new Error(
          `Serial ${serial} duplikat pada inventaris komputer/printer.`
        );
      }

      if (!name) {
        throw new Error(
          type === "computers"
            ? `Nama komputer untuk serial ${serial} kosong.`
            : `Unit printer untuk serial ${serial} kosong.`
        );
      }

      // Pastikan perangkat masih ada pada data inventaris terbaru.
      const currentRows = type === "computers"
        ? computers
        : printers;

      const current = currentRows.find(row =>
        serialOf(row).toLocaleLowerCase("id-ID") === key
      );

      if (!current) {
        throw new Error(
          `Data perangkat ${serial} sudah tidak tersedia. Muat ulang inventaris.`
        );
      }

      valid.push({
        serial,
        name: nameOf(current, type)
      });
    });

    return valid;
  }

  // =======================================================
  // PEMUATAN LIBRARY QR DAN PDF
  // =======================================================

  function loadScript(url, check, name) {
    if (check()) return Promise.resolve();

    return new Promise((resolve, reject) => {
      const existing = document.querySelector(
        `script[data-inventory-qr="${url}"]`
      );

      const script = existing || document.createElement("script");

      let finished = false;

      const timeout = setTimeout(() => {
        finish(
          new Error(`${name}: waktu pemuatan habis.`)
        );
      }, 20000);

      function finish(error) {
        if (finished) return;

        finished = true;
        clearTimeout(timeout);

        if (error) {
          if (!existing) script.remove();
          reject(error);
          return;
        }

        if (!check()) {
          reject(
            new Error(`${name}: fungsi tidak ditemukan.`)
          );
          return;
        }

        resolve();
      }

      script.onload = () => finish();
      script.onerror = () => finish(
        new Error(`${name}: CDN tidak dapat diakses.`)
      );

      if (!existing) {
        script.src = url;
        script.async = true;
        script.dataset.inventoryQr = url;
        document.head.appendChild(script);
      }
    });
  }

  async function loadLibraries() {
    if (
      typeof window.QRCodeStyling === "function" &&
      typeof window.jspdf?.jsPDF === "function"
    ) {
      state.librariesReady = true;
      return;
    }

    if (state.libraryPromise) {
      return state.libraryPromise;
    }

    state.libraryPromise = (async () => {
      const libraries = [
        {
          name: "Library QR",
          check: () =>
            typeof window.QRCodeStyling === "function",
          urls: [
            CONFIG.qrLibrary,
            "https://unpkg.com/qr-code-styling@1.9.2/lib/qr-code-styling.js"
          ]
        },
        {
          name: "Library PDF",
          check: () =>
            typeof window.jspdf?.jsPDF === "function",
          urls: [
            CONFIG.pdfLibrary,
            "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js",
            "https://unpkg.com/jspdf@2.5.2/dist/jspdf.umd.min.js"
          ]
        }
      ];

      for (const library of libraries) {
        if (library.check()) continue;

        let loaded = false;
        let lastError = null;

        for (const url of library.urls) {
          try {
            await loadScript(
              url,
              library.check,
              library.name
            );

            loaded = true;
            break;

          } catch (error) {
            lastError = error;

            console.warn(
              `${library.name} gagal dimuat dari ${url}`,
              error
            );
          }
        }

        if (!loaded) {
          throw new Error(
            `${library.name} gagal dimuat. ` +
            (lastError?.message || "")
          );
        }
      }

      state.librariesReady = true;

    })();

    try {
      await state.libraryPromise;

    } finally {
      state.libraryPromise = null;
    }
  }

  // =======================================================
  // IKON DARI ICONS/UI.SVG
  // =======================================================

  async function createIconDataURL(symbolId) {
    const response = await fetch("./icons/ui.svg", {
      cache: "no-cache"
    });

    if (!response.ok) {
      throw new Error(
        "File ikon TechOps tidak dapat dimuat."
      );
    }

    const spriteText = await response.text();

    const parsed = new DOMParser().parseFromString(
      spriteText,
      "image/svg+xml"
    );

    const symbol = parsed.querySelector(
      `symbol#${symbolId}`
    );

    if (!symbol) {
      throw new Error(
        `Ikon ${symbolId} tidak ditemukan di icons/ui.svg.`
      );
    }

    const viewBox =
      symbol.getAttribute("viewBox") || "0 0 24 24";

    const svg = `
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="256"
        height="256"
        viewBox="${escapeHTML(viewBox)}"
        fill="none"
        stroke="#111827"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        ${symbol.innerHTML}
      </svg>
    `;

    const blob = new Blob([svg], {
      type: "image/svg+xml;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);

    try {
      const image = new Image();

      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(
          new Error(`Ikon ${symbolId} gagal diproses.`)
        );

        image.src = url;
      });

      const canvas = document.createElement("canvas");

      canvas.width = 256;
      canvas.height = 256;

      const context = canvas.getContext("2d");

      if (!context) {
        throw new Error("Canvas ikon tidak tersedia.");
      }

      context.drawImage(image, 0, 0, 256, 256);

      return canvas.toDataURL("image/png");

    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // =======================================================
  // PEMBUATAN QR
  // =======================================================

  async function createQRImage(serial, label, iconDataURL) {
    const qr = new window.QRCodeStyling({
      width: CONFIG.qrSize,
      height: CONFIG.qrSize,

      type: "canvas",
      data: serial,

      margin: CONFIG.qrMargin,

      qrOptions: {
        errorCorrectionLevel: "H"
      },

      dotsOptions: {
        color: "#111111",
        type: "rounded"
      },

      cornersSquareOptions: {
        color: "#111111",
        type: "extra-rounded"
      },

      cornersDotOptions: {
        color: "#111111",
        type: "dot"
      },

      backgroundOptions: {
        color: "#ffffff"
      },

      image: iconDataURL,

      imageOptions: {
        hideBackgroundDots: true,
        imageSize: 0.18,
        margin: 5,
        crossOrigin: "anonymous"
      }
    });

    const qrBlob = await qr.getRawData("png");

    if (!qrBlob) {
      throw new Error("Gagal membuat gambar QR.");
    }

    const qrURL = URL.createObjectURL(qrBlob);

    try {
      const qrImage = new Image();

      await new Promise((resolve, reject) => {
        qrImage.onload = resolve;
        qrImage.onerror = () => reject(
          new Error("Gambar QR tidak dapat dibaca.")
        );

        qrImage.src = qrURL;
      });

      return composeStickerImage(
        qrImage,
        serial,
        label
      );

    } finally {
      URL.revokeObjectURL(qrURL);
    }
  }

  // =======================================================
  // KOMPOSISI QR + LABEL
  // =======================================================

  function composeStickerImage(qrImage, serial, label) {
    const qrWidth = qrImage.width;
    const qrHeight = qrImage.height;

    const labelPadding = 120;

    const canvas = document.createElement("canvas");

    canvas.width = qrWidth;
    canvas.height = qrHeight + labelPadding;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Canvas stiker tidak tersedia.");
    }

    context.fillStyle = "#ffffff";

    context.fillRect(
      0,
      0,
      canvas.width,
      canvas.height
    );

    context.drawImage(
      qrImage,
      0,
      0,
      qrWidth,
      qrHeight
    );

    function fitFont(text, maxWidth, initialSize) {
      let size = initialSize;

      while (size >= 8) {
        context.font = `bold ${size}px Arial`;

        if (context.measureText(text).width <= maxWidth) {
          return size;
        }

        size -= 2;
      }

      return 8;
    }

    const maxTextWidth = qrWidth * 0.96;

    const serialFontSize = fitFont(
      serial,
      maxTextWidth,
      36
    );

    const labelFontSize = fitFont(
      label,
      maxTextWidth,
      28
    );

    context.fillStyle = "#000000";
    context.textAlign = "center";
    context.textBaseline = "alphabetic";

    context.font = `bold ${serialFontSize}px Arial`;

    const serialMetrics = context.measureText(serial);

    const serialHeight =
      serialMetrics.actualBoundingBoxAscent +
      serialMetrics.actualBoundingBoxDescent;

    context.fillText(
      serial,
      qrWidth / 2,
      qrHeight + 6 + serialHeight * 0.75
    );

    context.font = `bold ${labelFontSize}px Arial`;

    context.fillText(
      label,
      qrWidth / 2,
      qrHeight + serialHeight + 16 + labelFontSize
    );

    return canvas.toDataURL("image/png");
  }

  // =======================================================
  // PEMBUATAN PDF
  // =======================================================

  async function generatePDF(type, rows, iconDataURL) {
    if (!rows.length) return null;

    const JsPDF = window.jspdf.jsPDF;

    const pdf = new JsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true
    });

    const perPage =
      CONFIG.columns * CONFIG.rowsPerPage;

    for (let index = 0; index < rows.length; index++) {
      if (index > 0 && index % perPage === 0) {
        pdf.addPage("a4", "portrait");
      }

      const item = rows[index];

      const stickerImage = await createQRImage(
        item.serial,
        item.name,
        iconDataURL
      );

      const position = index % perPage;

      const col = position % CONFIG.columns;
      const row = Math.floor(position / CONFIG.columns);

      const x =
        CONFIG.marginLeft +
        col * (CONFIG.stickerWidth + CONFIG.gapX);

      const y =
        CONFIG.marginTop +
        row * (CONFIG.stickerHeight + CONFIG.gapY);

      pdf.addImage(
        stickerImage,
        "PNG",
        x,
        y,
        CONFIG.stickerWidth,
        CONFIG.stickerHeight,
        undefined,
        "FAST"
      );

      pdf.setLineWidth(0.25);
      pdf.setDrawColor(100, 100, 100);
      pdf.setLineDashPattern([1, 1], 0);

      pdf.rect(
        x,
        y,
        CONFIG.stickerWidth,
        CONFIG.stickerHeight
      );
    }

    pdf.setLineDashPattern([], 0);

    const filename = type === "computers"
      ? "Cetak_Stiker_Komputer.pdf"
      : "Cetak_Stiker_Printer.pdf";

    pdf.save(filename);

    return {
      filename,
      count: rows.length,
      pages: Math.ceil(rows.length / perPage)
    };
  }

  // =======================================================
  // FUNGSI UTAMA
  // Dipanggil oleh inventory.js.
  // =======================================================

  async function generate(type, selectedRows) {
    if (!isAdmin()) {
      throw new Error(
        "Fitur ini hanya dapat digunakan Admin."
      );
    }

    if (state.busy) {
      throw new Error(
        "Proses pembuatan QR sedang berlangsung."
      );
    }

    state.busy = true;

    try {
      const rows = validateRows(type, selectedRows);

      await loadLibraries();

      const iconName = type === "computers"
        ? "monitor"
        : "printer";

      const iconDataURL = await createIconDataURL(iconName);

      const result = await generatePDF(
        type,
        rows,
        iconDataURL
      );

      if (!result) {
        throw new Error("PDF tidak berhasil dibuat.");
      }

      document.dispatchEvent(
        new CustomEvent("techops:inventory-qr-complete", {
          detail: {
            type,
            ...result
          }
        })
      );

      return result;

    } catch (error) {
      console.error("Inventory QR:", error);
      throw error;

    } finally {
      state.busy = false;
    }
  }

  // =======================================================
  // PUBLIC API
  // =======================================================

  window.TechOpsInventoryQR = {
    generate,

    isBusy() {
      return state.busy;
    }
  };

})();
