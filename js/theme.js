(function () {
  "use strict";

  // =====================================================
  // TOGGLE TEMA GELAP / TERANG
  // Pemilihan tema sudah diterapkan ke <html data-theme="light">
  // lebih awal lewat skrip inline di <head> (supaya tidak ada "kedipan"
  // tema salah saat halaman baru dimuat). Modul ini hanya menangani
  // tombolnya: klik untuk berganti tema + simpan pilihan.
  // =====================================================

  const STORAGE_KEY = "techops-tema";

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "light"
      ? "light"
      : "dark";
  }

  function applyTheme(theme, button) {
    if (theme === "light") {
      document.documentElement.setAttribute("data-theme", "light");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }

    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (e) {
      // localStorage tidak tersedia (mode privat dll) — tema tetap
      // berfungsi untuk sesi ini saja, cukup diabaikan.
    }

    if (button) {
      const label = theme === "light" ? "Ganti ke tema gelap" : "Ganti ke tema terang";
      button.setAttribute("aria-label", label);
      button.setAttribute("title", label);
      button.setAttribute("aria-pressed", theme === "light" ? "true" : "false");
    }
  }

  function init() {
    const button = document.getElementById("themeToggle");
    if (!button) return;

    applyTheme(currentTheme(), button);

    button.addEventListener("click", function () {
      const next = currentTheme() === "light" ? "dark" : "light";
      applyTheme(next, button);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
