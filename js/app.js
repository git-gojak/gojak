document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const pageTitles = {
    dashboard: {
      title: "Dashboard",
      subtitle: "Ringkasan operasional IT"
    },
    computers: {
      title: "Komputer",
      subtitle: "Inventaris dan spesifikasi komputer"
    },
    printers: {
      title: "Printer",
      subtitle: "Inventaris perangkat printer"
    },
    maintenance: {
      title: "Maintenance",
      subtitle: "Perawatan dan perbaikan perangkat"
    },
    guide: {
      title: "Panduan",
      subtitle: "Petunjuk penggunaan GoJak TechOps"
    }
  };

  const ADMIN_ONLY_PAGES = new Set();
  const navButtons = document.querySelectorAll("[data-page]");
  const sections = document.querySelectorAll(".page-section");

  let activePage = "dashboard";
  let exitApproved = false;

  const currentHistoryState =
    window.history.state && typeof window.history.state === "object"
      ? window.history.state
      : {};

  // Riwayat dasar Dashboard.
  window.history.replaceState(
    {
      ...currentHistoryState,
      techOpsPage: "dashboard",
      techOpsExitGuard: "base"
    },
    "",
    window.location.href
  );

  // Riwayat pengaman untuk konfirmasi keluar.
  window.history.pushState(
    {
      ...currentHistoryState,
      techOpsPage: "dashboard",
      techOpsExitGuard: "sentinel"
    },
    "",
    window.location.href
  );

  const pageTitle = document.getElementById("pageTitle");
  const pageSubtitle = document.getElementById("pageSubtitle");
  const sidebar = document.getElementById("sidebar");
  const menuToggle = document.getElementById("menuToggle");
  const sidebarOverlay = document.getElementById("sidebarOverlay");
  const mobileQrButton = document.getElementById("mobileQrButton");
// Default sidebar tertutup pada HP landscape.
const isPhoneLandscape = window.matchMedia(
  "(max-width: 1000px) and (max-height: 500px) and (orientation: landscape)"
).matches;

if (isPhoneLandscape) {
  sidebar?.classList.add("collapsed");
  document.querySelector(".main-area")?.classList.add("sidebar-expanded");

  menuToggle?.setAttribute("aria-expanded", "false");
  menuToggle?.setAttribute("aria-label", "Buka menu");
}
  function isAdmin() {
    return window.TechOpsAuth?.authenticated === true;
  }

  function requireAdmin(message = "Fitur ini hanya dapat digunakan Admin.") {
    if (isAdmin()) return true;
    alert(message);
    return false;
  }

  function refreshAdminUI() {
    const authenticated = isAdmin();

    document.querySelectorAll("[data-admin-only]").forEach(element => {
      element.hidden = !authenticated;
      element.setAttribute("aria-hidden", String(!authenticated));
    });

    document.querySelectorAll("[data-admin-action]").forEach(element => {
      element.setAttribute("aria-disabled", String(!authenticated));
      if ("disabled" in element) {
        element.disabled = !authenticated;
      }
    });

    document.dispatchEvent(
      new CustomEvent("techops:admin-ui-updated", {
        detail: { authenticated }
      })
    );

    if (!authenticated && ADMIN_ONLY_PAGES.has(activePage)) {
      navigateTo("dashboard", { replaceHistory: true });
    }
  }

  function navigateTo(page, options = {}) {
    if (!pageTitles[page]) return;

    if (page === "qr-generator" && !requireAdmin("QR Generator hanya dapat digunakan Admin.")) {
      return;
    }

    if (page === activePage) {
      closeSidebar();
      return;
    }

    const currentState =
      window.history.state && typeof window.history.state === "object"
        ? window.history.state
        : {};

    if (options.replaceHistory) {
      window.history.replaceState(
        { ...currentState, techOpsPage: page },
        "",
        window.location.href
      );
    } else if (!options.fromHistory) {
      window.history.pushState(
        { ...currentState, techOpsPage: page },
        "",
        window.location.href
      );
    }

    activePage = page;

    sections.forEach(section => {
      section.classList.toggle("active", section.id === `page-${page}`);
    });

    navButtons.forEach(button => {
      button.classList.toggle("active", button.dataset.page === page);
    });

    if (pageTitle) {
      pageTitle.textContent = pageTitles[page].title;
    }

    if (pageSubtitle) {
      pageSubtitle.textContent = pageTitles[page].subtitle;
    }

    closeSidebar();

    document.dispatchEvent(
      new CustomEvent("techops:pagechange", {
        detail: { page: activePage }
      })
    );

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  function closeSidebar() {
    sidebar?.classList.remove("open");
    sidebarOverlay?.classList.remove("show");
    menuToggle?.setAttribute("aria-expanded", "false");
  }

  window.addEventListener("popstate", event => {
    if (exitApproved) return;

    let page = event.state?.techOpsPage;

    const isDashboardExit =
      activePage === "dashboard" &&
      (
        !pageTitles[page] ||
        (page === "dashboard" && event.state?.techOpsExitGuard !== "sentinel")
      );

    if (isDashboardExit) {
      const confirmExit = window.confirm("Apakah Anda yakin ingin keluar dari GJOPS?");

      if (confirmExit) {
        exitApproved = true;
        window.history.back();
        return;
      }

      const currentState =
        window.history.state && typeof window.history.state === "object"
          ? window.history.state
          : {};

      window.history.pushState(
        {
          ...currentState,
          techOpsPage: "dashboard",
          techOpsExitGuard: "sentinel"
        },
        "",
        window.location.href
      );

      return;
    }

    if (!pageTitles[page]) {
      page = "dashboard";
    }

    if (!isAdmin() && ADMIN_ONLY_PAGES.has(page)) {
      const currentState =
        window.history.state && typeof window.history.state === "object"
          ? window.history.state
          : {};

      window.history.replaceState(
        { ...currentState, techOpsPage: "dashboard" },
        "",
        window.location.href
      );

      page = "dashboard";
    }

    navigateTo(page, { fromHistory: true });
  });

  navButtons.forEach(button => {
    button.addEventListener("click", () => {
      navigateTo(button.dataset.page);
    });
  });
  
menuToggle?.addEventListener("click", () => {
  const isLandscape = window.matchMedia(
    "(max-width: 1000px) and (max-height: 500px) and (orientation: landscape)"
  ).matches;

  if (isLandscape) {
    const collapsed = sidebar?.classList.toggle("collapsed");

    document.querySelector(".main-area")?.classList.toggle(
      "sidebar-expanded",
      !!collapsed
    );

    menuToggle.setAttribute("aria-expanded", String(!collapsed));
    menuToggle.setAttribute(
      "aria-label",
      collapsed ? "Buka menu" : "Tutup menu"
    );
    return;
  }

  const opened = sidebar?.classList.toggle("open");
  sidebarOverlay?.classList.toggle("show", !!opened);
  menuToggle.setAttribute("aria-expanded", String(!!opened));
  menuToggle.setAttribute(
    "aria-label",
    opened ? "Tutup menu" : "Buka menu"
  );
});

  sidebarOverlay?.addEventListener("click", closeSidebar);

  document.addEventListener("click", event => {
    if (
      window.innerWidth <= 760 &&
      sidebar?.classList.contains("open") &&
      !sidebar.contains(event.target) &&
      !menuToggle?.contains(event.target)
    ) {
      closeSidebar();
    }
  });

  function guardAdminEvent(event) {
    const action = event.target.closest("[data-admin-action]");
    if (!action) return;

    if (!requireAdmin()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }

  document.addEventListener("click", guardAdminEvent, true);
  document.addEventListener("submit", guardAdminEvent, true);

  mobileQrButton?.addEventListener("click", () => {
    if (window.MaintenancePage?.openScanner) {
      window.MaintenancePage.openScanner();
      return;
    }

    alert("Modul QR belum siap. Silakan muat ulang halaman.");
  });

  document.addEventListener("techops:authchange", refreshAdminUI);

  window.TechOps = {
    navigateTo,
    getActivePage: () => activePage,
    isAdmin,
    requireAdmin,
    refreshAdminUI
  };

  refreshAdminUI();
});
