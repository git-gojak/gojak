
(function () {
  "use strict";

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const state = {
    user: null,
    authenticated: false,
    checking: true
  };

  const avatar = $("#profileButton");
  const modal = $("#loginModal");
  const loginForm = $("#loginForm");
  const emailInput = $("#adminEmail");
  const passwordInput = $("#adminPassword");
  const loginButton = $("#loginButton");
  const loginError = $("#loginError");

  if (
    !avatar ||
    !modal ||
    !loginForm ||
    !emailInput ||
    !passwordInput ||
    !loginButton ||
    !window.TechOpsAPI
  ) {
    console.error(
      "Auth gagal diinisialisasi: elemen atau API tidak ditemukan."
    );
    return;
  }

  // =====================================================
  // UTILITAS
  // =====================================================

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function initials(user) {
    const name = String(
      user?.nama ||
      user?.name ||
      user?.email ||
      "Admin"
    ).trim();

    const words = name.split(/\s+/).filter(Boolean);

    if (words.length > 1) {
      return (
        words[0][0] +
        words[words.length - 1][0]
      ).toUpperCase();
    }

    return name.slice(0, 2).toUpperCase();
  }

  function notify(message) {
    alert(message);
  }

  function setLoginError(message = "") {
    if (loginError) {
      loginError.textContent = message;
    }
  }

  function dispatchAuthChange() {
    document.dispatchEvent(
      new CustomEvent("techops:authchange", {
        detail: {
          authenticated: state.authenticated,
          user: state.user
        }
      })
    );
  }

  // =====================================================
  // STATUS DAN AVATAR
  // =====================================================

  function updateAvatar() {
    avatar.innerHTML = state.authenticated
      ? escapeHTML(initials(state.user))
      : `<img src="icons/app-icon.svg" alt="">`;

    avatar.title = state.authenticated
      ? "Profil Admin"
      : "Login Admin";

    avatar.setAttribute("aria-label", avatar.title);
    avatar.setAttribute("aria-expanded", "false");
  }

  function setAuthenticated(authenticated, user = null) {
    state.authenticated = !!authenticated;

    state.user = state.authenticated
      ? (user || state.user || {
          nama: "Admin",
          role: "Admin"
        })
      : null;

    updateAvatar();

    if (!state.authenticated) {
      closeDynamicModal();
      closeLogin();
    }

    dispatchAuthChange();
  }

  // =====================================================
  // MODAL LOGIN
  // =====================================================

  function closeLogin() {
    modal.classList.remove("open");
    passwordInput.value = "";
    setLoginError("");
  }

  function openLogin() {
    if (state.checking) {
      notify("Sedang memeriksa sesi Admin. Silakan tunggu.");
      return;
    }

    setLoginError("");
    modal.classList.add("open");
    emailInput.focus();
  }

  // =====================================================
  // MODAL DINAMIS
  // =====================================================

  function closeDynamicModal() {
    document.querySelectorAll(
      "#techOpsProfileModal, " +
      "#techOpsProfileMenu, " +
      "#techOpsCreateAdminModal, " +
      "#techOpsChangePasswordModal",
      "#techOpsRecoveryPasswordModal"
    ).forEach(element => element.remove());
  }

  function showProfile() {
    closeDynamicModal();

    const user = state.user || {};

    const fields = [
      ["Nama", user.nama || user.name],
      ["Email", user.email],
      ["Role", user.role]
    ].filter(([, value]) => value);

    const overlay = document.createElement("div");
    overlay.className = "modal-overlay open";
    overlay.id = "techOpsProfileModal";

    overlay.innerHTML = `
      <section class="modal-card">
        <button class="modal-close" type="button"
          aria-label="Tutup">×</button>

        <div class="modal-logo initials-badge">
          ${escapeHTML(initials(user))}
        </div>

        <h2>Profil Admin</h2>

        <p class="modal-description">
          Informasi akun yang sedang digunakan
        </p>

        <div class="profile-details">
          ${fields.map(([label, value]) => `
            <div class="profile-detail">
              <small>${escapeHTML(label)}</small>
              <strong>${escapeHTML(value)}</strong>
            </div>
          `).join("")}
        </div>
      </section>
    `;

    document.body.appendChild(overlay);

    overlay.querySelector(".modal-close")
      .addEventListener("click", () => overlay.remove());

    overlay.addEventListener("click", event => {
      if (event.target === overlay) {
        overlay.remove();
      }
    });
  }

    // =====================================================
  // TAMBAH ADMIN BARU
  // =====================================================

  function showCreateAdminUser() {
    closeDynamicModal();

    const overlay = document.createElement("div");
    overlay.className = "modal-overlay open";
    overlay.id = "techOpsCreateAdminModal";

    overlay.innerHTML = `
      <section class="modal-card">
        <button class="modal-close" type="button"
          aria-label="Tutup">×</button>

        <img class="modal-logo" src="icons/app-icon.svg" alt="GoJak TechOps">

        <h2>Manajemen Pengguna</h2>

        <p class="modal-description">
          Tambahkan Admin baru. Undangan untuk membuat password
          akan dikirim ke alamat email tersebut.
        </p>

        <form id="createAdminForm">

          <label for="newAdminName">Nama Admin</label>
          <input
            id="newAdminName"
            type="text"
            placeholder="Masukkan nama Admin"
            required>

          <label for="newAdminEmail">Email Admin</label>
          <input
            id="newAdminEmail"
            type="email"
            placeholder="Masukkan email Admin"
            required>

          <p
            id="createAdminError"
            class="auth-error"
            role="alert"
            aria-live="polite">
          </p>

          <button class="primary-button" type="submit">
            Kirim Undangan
          </button>

        </form>
                <hr>

        <h3>Kirim Ulang Tautan Akses</h3>

        <p class="modal-description">
          Untuk Admin yang sudah terdaftar tetapi membutuhkan
          tautan pengaturan password.
        </p>

        <form id="resendAdminForm">

          <label for="resendAdminEmail">Email Admin</label>
          <input
            id="resendAdminEmail"
            type="email"
            placeholder="Masukkan email Admin"
            required>

          <p
            id="resendAdminError"
            class="auth-error"
            role="alert"
            aria-live="polite">
          </p>

          <button class="primary-button" type="submit">
            Kirim Ulang Tautan
          </button>

        </form>
      </section>
    `;

    document.body.appendChild(overlay);

    overlay.querySelector(".modal-close")
      .addEventListener("click", () => overlay.remove());

    overlay.addEventListener("click", event => {
      if (event.target === overlay) {
        overlay.remove();
      }
    });

    $("#createAdminForm", overlay)
      .addEventListener("submit", handleCreateAdmin);
    $("#resendAdminForm", overlay)
      .addEventListener("submit", handleResendAdminAccess);
  }

  async function handleCreateAdmin(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const nama = $("#newAdminName", form).value.trim();
    const email = $("#newAdminEmail", form).value.trim();

    const error = $("#createAdminError", form);
    const button = form.querySelector('[type="submit"]');

    if (!nama || !email) {
      error.textContent = "Nama dan email wajib diisi.";
      return;
    }

    button.disabled = true;
    button.textContent = "Mengirim undangan...";

    error.textContent = "";

    try {
      await TechOpsAPI.createAdminUser(nama, email);

      closeDynamicModal();

      notify(
        "Undangan Admin berhasil dikirim ke " + email
      );

    } catch (err) {
      error.textContent =
        err.message || "Gagal mengirim undangan Admin.";

      button.disabled = false;
      button.textContent = "Kirim Undangan";
    }
  }

    async function handleResendAdminAccess(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const email = $("#resendAdminEmail", form).value.trim();
    const error = $("#resendAdminError", form);
    const button = form.querySelector('[type="submit"]');

    button.disabled = true;
    button.textContent = "Mengirim...";
    error.textContent = "";

    try {
      await TechOpsAPI.resendAdminAccess(email);

      closeDynamicModal();

      notify(
        "Tautan pengaturan password berhasil diminta untuk dikirim ke " +
        email
      );

    } catch (err) {
      error.textContent =
        err.message || "Gagal mengirim tautan akses.";

      button.disabled = false;
      button.textContent = "Kirim Ulang Tautan";
    }
  }

  function profileMenu() {
    // Dulu tampil sebagai modal di tengah layar. Diubah jadi dropdown
    // yang menempel di bawah avatar pojok kanan atas, seperti menu
    // akun pada umumnya — bukan dialog yang menutupi layar.
    const wasOpen = Boolean($("#techOpsProfileMenu"));

    closeDynamicModal();

    if (wasOpen) return;

    const dropdown = document.createElement("div");
    dropdown.className = "profile-dropdown";
    dropdown.id = "techOpsProfileMenu";
    dropdown.setAttribute("role", "menu");

    dropdown.innerHTML = `
      <div class="profile-dropdown-header">
        <div class="brand-logo initials-badge">
          ${escapeHTML(initials(state.user))}
        </div>

        <div>
          <strong>Admin</strong>
          <span>Pengelolaan akun</span>
        </div>
      </div>

      <button class="profile-action" data-action="profile" role="menuitem">
        Profil Admin
      </button>

      <button class="profile-action" data-action="password" role="menuitem">
        Ganti Password
      </button>

      <button class="profile-action" data-action="admin-create" role="menuitem">
        Manajemen Pengguna
      </button>

      <button class="profile-action danger" data-action="logout" role="menuitem">
        Keluar
      </button>
    `;

    $(".topbar-right").appendChild(dropdown);

    avatar.setAttribute("aria-expanded", "true");

    function closeMenu() {
      dropdown.remove();
      avatar.setAttribute("aria-expanded", "false");
      document.removeEventListener("click", handleOutsideClick, true);
      document.removeEventListener("keydown", handleEscape);
    }

    function handleOutsideClick(event) {
      if (dropdown.contains(event.target) || event.target === avatar) {
        return;
      }
      closeMenu();
    }

    function handleEscape(event) {
      if (event.key === "Escape") closeMenu();
    }

    // Ditunda satu tick supaya klik yang baru saja membuka menu ini
    // tidak langsung terhitung sebagai "klik di luar" dan menutupnya
    // lagi seketika.
    setTimeout(() => {
      document.addEventListener("click", handleOutsideClick, true);
      document.addEventListener("keydown", handleEscape);
    }, 0);

    dropdown.querySelectorAll("[data-action]")
      .forEach(button => {
        button.addEventListener("click", () => {
          const action = button.dataset.action;

          closeMenu();

          if (action === "profile") showProfile();
          if (action === "password") showChangePassword();
          if (action === "admin-create") showCreateAdminUser();
          if (action === "logout") logout();
        });
      });
  }

  // =====================================================
  // GANTI PASSWORD
  // =====================================================

  function showChangePassword() {
    closeDynamicModal();

    const overlay = document.createElement("div");
    overlay.className = "modal-overlay open";
    overlay.id = "techOpsChangePasswordModal";

    overlay.innerHTML = `
      <section class="modal-card">
        <button class="modal-close" type="button"
          aria-label="Tutup">×</button>

        <img class="modal-logo" src="icons/app-icon.svg" alt="GoJak TechOps">

        <h2>Ganti Password</h2>

        <p class="modal-description">
          Buat password pertama jika akun baru menerima undangan,
          atau ganti password jika sudah memilikinya.
        </p>

        <button
          id="firstPasswordModeToggle"
          class="profile-action"
          type="button">
          Belum punya password? Buat password pertama
        </button>

        <form id="changePasswordForm">

          <div id="oldPasswordField">
            <label for="oldPassword">Password Lama</label>
            <input
              id="oldPassword"
              type="password"
              autocomplete="current-password"
              placeholder="Masukkan password lama"
              required>
          </div>

          <label for="newPassword">Password Baru</label>
          <input
            id="newPassword"
            type="password"
            autocomplete="new-password"
            minlength="8"
            placeholder="Minimal 8 karakter"
            required>

          <label for="confirmPassword">
            Konfirmasi Password Baru
          </label>
          <input
            id="confirmPassword"
            type="password"
            autocomplete="new-password"
            minlength="8"
            placeholder="Ulangi password baru"
            required>

          <p
            id="changePasswordError"
            class="auth-error"
            role="alert"
            aria-live="polite">
          </p>

          <button class="primary-button" type="submit">
            Simpan Password
          </button>

        </form>
      </section>
    `;

    document.body.appendChild(overlay);

    overlay.querySelector(".modal-close")
      .addEventListener("click", () => overlay.remove());

    overlay.addEventListener("click", event => {
      if (event.target === overlay) {
        overlay.remove();
      }
    });

    $("#changePasswordForm", overlay)
      .addEventListener("submit", handleChangePassword);
        const modeToggle = $("#firstPasswordModeToggle", overlay);
    const oldPasswordField = $("#oldPasswordField", overlay);
    const oldPasswordInput = $("#oldPassword", overlay);
    const form = $("#changePasswordForm", overlay);

    modeToggle.addEventListener("click", () => {
      const firstMode = form.dataset.firstPassword !== "true";

      form.dataset.firstPassword = String(firstMode);
      oldPasswordField.hidden = firstMode;
      oldPasswordInput.required = !firstMode;

      if (firstMode) {
        oldPasswordInput.value = "";
        modeToggle.textContent = "Kembali ke Ganti Password";
      } else {
        modeToggle.textContent =
          "Belum punya password? Buat password pertama";
      }
    });
  }

  async function handleChangePassword(event) {
    event.preventDefault();

    const form = event.currentTarget;

    const firstPassword = form.dataset.firstPassword === "true";

    const oldPassword = $("#oldPassword", form).value;
    const newPassword = $("#newPassword", form).value;
    const confirmPassword = $("#confirmPassword", form).value;

    const error = $("#changePasswordError", form);
    const button = form.querySelector('[type="submit"]');

    if ((!firstPassword && !oldPassword) || !newPassword) {
      error.textContent = "Kolom password wajib diisi.";
      return;
    }

    if (newPassword.length < 8) {
      error.textContent = "Password baru minimal 8 karakter.";
      return;
    }

    if (newPassword !== confirmPassword) {
      error.textContent = "Konfirmasi password tidak cocok.";
      return;
    }

    if (!firstPassword && oldPassword === newPassword) {
      error.textContent =
        "Password baru harus berbeda dari password lama.";
      return;
    }

    button.disabled = true;
    button.textContent = "Menyimpan...";

    try {

      if (firstPassword) {
        const result = await TechOpsAPI.setFirstPassword(newPassword);
        closeDynamicModal();

        notify(
          result?.pending
            ? "Tautan untuk membuat password pertama telah diminta dikirim ke email Admin. Periksa kotak masuk dan folder spam."
            : "Password pertama berhasil dibuat."
        );
        return;
      }

      await TechOpsAPI.changePassword(oldPassword, newPassword);
      closeDynamicModal();
      notify("Password berhasil diganti.");

    } catch (err) {
      error.textContent =
        err.message || "Gagal mengganti password.";

      button.disabled = false;
      button.textContent = "Simpan Password";
    }
  }

    function showRecoveryPassword() {
    closeDynamicModal();

    const overlay = document.createElement("div");
    overlay.className = "modal-overlay open";
    overlay.id = "techOpsRecoveryPasswordModal";

    overlay.innerHTML = `
      <section class="modal-card">
        <img class="modal-logo" src="icons/app-icon.svg" alt="GoJak TechOps">

        <h2>Atur Password Baru</h2>

        <p class="modal-description">
          Buat password baru untuk akun Admin Anda.
          Password minimal 8 karakter.
        </p>

        <form id="recoveryPasswordForm">

          <label for="recoveryNewPassword">
            Password Baru
          </label>
          <input
            id="recoveryNewPassword"
            type="password"
            autocomplete="new-password"
            minlength="8"
            placeholder="Minimal 8 karakter"
            required>

          <label for="recoveryConfirmPassword">
            Konfirmasi Password Baru
          </label>
          <input
            id="recoveryConfirmPassword"
            type="password"
            autocomplete="new-password"
            minlength="8"
            placeholder="Ulangi password baru"
            required>

          <p
            id="recoveryPasswordError"
            class="auth-error"
            role="alert"
            aria-live="polite">
          </p>

          <button class="primary-button" type="submit">
            Simpan Password Baru
          </button>

        </form>
      </section>
    `;

    document.body.appendChild(overlay);

    $("#recoveryPasswordForm", overlay)
      .addEventListener("submit", handleRecoveryPassword);
  }


  async function handleRecoveryPassword(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const newPassword =
      $("#recoveryNewPassword", form).value;
    const confirmPassword =
      $("#recoveryConfirmPassword", form).value;

    const error = $("#recoveryPasswordError", form);
    const button = form.querySelector('[type="submit"]');

    error.textContent = "";

    if (newPassword.length < 8) {
      error.textContent =
        "Password baru minimal 8 karakter.";
      return;
    }

    if (newPassword !== confirmPassword) {
      error.textContent =
        "Konfirmasi password tidak cocok.";
      return;
    }

    button.disabled = true;
    button.textContent = "Menyimpan...";

    try {
      await TechOpsAPI.setRecoveryPassword(newPassword);

      closeDynamicModal();

      notify(
        "Password berhasil diatur. Silakan login kembali menggunakan password baru."
      );

    } catch (err) {
      error.textContent =
        err.message || "Gagal menyimpan password baru.";

      button.disabled = false;
      button.textContent = "Simpan Password Baru";
    }
  }

  // =====================================================
  // LOGIN
  // =====================================================

  async function handleLogin(event) {
    event.preventDefault();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      setLoginError("Email dan password wajib diisi.");
      return;
    }

    loginButton.disabled = true;
    loginButton.textContent = "Memeriksa...";
    setLoginError("");

    try {
      const result = await TechOpsAPI.login(email, password);

      if (result?.success === false) {
        throw new Error(result.message || "Login Admin gagal.");
      }

      const user =
        result?.user ||
        TechOpsAPI.getUser() ||
        {
          email: email,
          nama: "Admin",
          role: "Admin"
        };

      if (user.role && user.role !== "Admin") {
        await TechOpsAPI.logout();
        throw new Error("Akun ini tidak memiliki akses Admin.");
      }

      setAuthenticated(true, user);
      closeLogin();

      notify("Login Admin berhasil.");

    } catch (err) {
      setLoginError(err.message || "Login gagal.");
      passwordInput.value = "";
      passwordInput.focus();

    } finally {
      loginButton.disabled = false;
      loginButton.textContent = "Masuk";
    }
  }

  // =====================================================
  // LOGOUT
  // =====================================================

  async function logout() {
    if (!confirm("Yakin ingin keluar dari GoJak TechOps?")) {
      return;
    }

    try {
      await TechOpsAPI.logout();

      setAuthenticated(false);

      notify("Logout berhasil.");

    } catch (err) {
      if (!TechOpsAPI.isAuthenticated()) {
        setAuthenticated(false);
      }

      notify(
        "Logout tidak dapat dikonfirmasi: " + err.message
      );
    }
  }

  // =====================================================
  // PEMULIHAN SESI
  // =====================================================

  async function restoreSession() {
    try {
      const valid = await TechOpsAPI.validateSession();

      if (valid === true) {
        setAuthenticated(
          true,
          TechOpsAPI.getUser()
        );

      } else {
        setAuthenticated(false);
      }

    } catch (err) {
      console.warn("Pemulihan sesi Admin:", err);
      setAuthenticated(false);

    } finally {
      state.checking = false;
    }
  }

  // =====================================================
  // EVENT AVATAR DAN MODAL
  // =====================================================

  avatar.addEventListener("click", () => {
    if (state.authenticated) {
      profileMenu();
    } else {
      openLogin();
    }
  });

  $("#closeLoginModal")
    ?.addEventListener("click", closeLogin);

  modal.addEventListener("click", event => {
    if (event.target === modal) {
      closeLogin();
    }
  });


  const resetAccessButton = document.createElement("button");
  resetAccessButton.type = "button";
  resetAccessButton.className = "profile-action";
  resetAccessButton.textContent = "Atur Password Pertama / Lupa Password";
  resetAccessButton.addEventListener("click", async () => {
    const email = String(emailInput.value || "").trim().toLowerCase();

    if (!email) {
      setLoginError("Masukkan email Admin terlebih dahulu.");
      emailInput.focus();
      return;
    }

    resetAccessButton.disabled = true;
    resetAccessButton.textContent = "Mengirim tautan...";
    setLoginError("");

    try {
      await TechOpsAPI.requestPasswordReset(email);
      notify("Jika email tersebut terdaftar, tautan pengaturan password akan dikirim. Periksa kotak masuk dan folder spam.");
    } catch (error) {
      setLoginError(error.message || "Gagal meminta tautan password.");
    } finally {
      resetAccessButton.disabled = false;
      resetAccessButton.textContent = "Atur Password Pertama / Lupa Password";
    }
  });

  loginForm.appendChild(resetAccessButton);

  loginForm.addEventListener("submit", handleLogin);

  // =====================================================
  // SINKRONISASI STATUS AUTH
  // =====================================================

  TechOpsAPI.onAuthChange(auth => {
    if (auth.authenticated) {
      setAuthenticated(
        true,
        auth.user || TechOpsAPI.getUser()
      );
    } else {
      setAuthenticated(false);
    }
  });

  TechOpsAPI.onPasswordRecovery(() => {
    showRecoveryPassword();
  });
  // =====================================================
  // TUTUP MODAL DENGAN ESCAPE
  // =====================================================

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeLogin();
      closeDynamicModal();
      avatar.setAttribute("aria-expanded", "false");
    }
  });

  // =====================================================
  // PUBLIC AUTH STATE UNTUK MODUL LAIN
  // =====================================================

  window.TechOpsAuth = {
    get authenticated() {
      return state.authenticated;
    },

    get user() {
      return state.user;
    },

    logout: logout
  };

  // =====================================================
  // MULAI
  // =====================================================

  restoreSession();

})();
