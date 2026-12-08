(function () {
  "use strict";

  // =====================================================
  // ALIAS IKON
  // Nama lama tetap dipertahankan agar modul tidak rusak.
  // =====================================================

  const aliases = {
    // Navigasi
    dashboard: "dashboard",
    komputer: "monitor",
    computer: "monitor",
    printer: "printer",
    maintenance: "wrench",
    perawatan: "wrench",
    perbaikan: "wrench",
    ink: "droplet",
    tinta: "droplet",
    "ink-request": "droplet",
    "qr-scanner": "qr-code",
    "qr-code": "qr-code",
    evaluasi: "chart",
    evaluation: "chart",
    connectivity: "network",
    guide: "book-open",
    panduan: "book-open",

    // Identitas perangkat
    tahun: "calendar",
    merek: "package",
    model: "box",
    serial: "barcode",
    unit: "printer",

    // Spesifikasi komputer
    cpu: "cpu",
    core: "layers",
    thread: "network",
    ram: "memory",
    storage: "storage",
    gpu: "gpu",
    os: "app-window",
    pengguna: "user",

    // Informasi perangkat
    scan_terakhir: "scan",
    perubahan: "history",
    status: "shield",
    ftp: "calendar",
    mp: "clock",

    // Operasional
    calendar: "calendar",
    jadwal: "calendar-clock",
    riwayat: "history",
    history: "history",
    scan: "scan",

    // Aksi
    tambah: "plus",
    add: "plus",
    edit: "pencil",
    detail: "eye",
    lihat: "eye",
    arsip: "archive",
    pulihkan: "archive-restore",
    hapus: "trash",
    cari: "search",
    search: "search",
    filter: "filter",
    refresh: "refresh",
    "refresh-cw": "refresh",
    download: "download",
    pdf: "file-pdf",
    file: "file-text",
    back: "chevron-left",
previous: "chevron-left",
next: "chevron-right",
copy: "copy",

    // Admin
    admin: "user-cog",
    profil: "user-cog",
    pin: "key-round",
    keamanan: "shield",
    logout: "log-out",
    login: "log-in",
    lock: "lock",

    // Status
    check: "circle-check",
    sukses: "circle-check",
    berhasil: "circle-check",
    gagal: "circle-x",
    error: "circle-x",
    warning: "triangle-alert",
    peringatan: "triangle-alert",
    info: "info"
  };

  // =====================================================
  // WARNA IKON
  // Warna diterapkan melalui class CSS, bukan inline style.
  // =====================================================

  const colors = {
    // Navigasi
    dashboard: "--blue-light",
    monitor: "--blue-light",
    printer: "--teal",
    "qr-code": "--purple",
    wrench: "--yellow",
    droplet: "--teal",
    chart: "--purple",
    "book-open": "--blue-light",
    wifi: "--green",

    // Spesifikasi
    calendar: "--blue-light",
    barcode: "--purple",
    package: "--purple",
    box: "--teal",
    cpu: "--blue-light",
    gpu: "--purple",
    layers: "--purple",
    network: "--teal",
    memory: "--green",
    storage: "--yellow",
    window: "--blue-light",
    "app-window": "--blue-light",
    user: "--green",
    scan: "--purple",
    clock: "--yellow",
    "calendar-clock": "--yellow",

    // Riwayat dan status
    history: "--yellow",
    shield: "--green",
    "circle-check": "--green",
    "circle-x": "--red",
    "triangle-alert": "--yellow",
    info: "--blue-light",
    "circle-help": "--text-secondary",

    // Aksi
    plus: "--green",
    pencil: "--blue-light",
    eye: "--teal",
    archive: "--yellow",
    "archive-restore": "--green",
    trash: "--red",
    search: "--text-secondary",
    filter: "--blue-light",
    refresh: "--blue-light",
    download: "--green",
    "file-pdf": "--red",
    "file-text": "--blue-light",
    wallet: "--green",
    "shopping-cart": "--blue-light",
    "file-spreadsheet": "--green",
    "chevron-left": "--blue-light",
"chevron-right": "--blue-light",
copy: "--blue-light",

    // Admin
    lock: "--yellow",
    "log-in": "--green",
    "log-out": "--red",
    "user-cog": "--blue-light",
    "key-round": "--yellow"
  };

  function render(key) {
    const name = String(key || "").trim();
    const icon = aliases[name] || name;

    const validIcon = Object.prototype.hasOwnProperty.call(colors, icon)
      ? icon
      : "circle-help";

    const colorToken = colors[validIcon];
    const colorClass = colorToken.replace(/^--/, "");

    return `
      <svg
        class="techops-icon techops-icon-color-${colorClass}"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <use href="./icons/ui.svg#${validIcon}"></use>
      </svg>
    `;
  }

  window.TechOpsIcons = { render };

})();
