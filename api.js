(function () {
  "use strict";

  const API_URL = "/api";
  const AUTH_URL = "/auth";
  const authListeners = [];
  const recoveryListeners = [];

  let currentUser = null;
  let profilePromise = null;

  function notifyAuth() {
    const state = {
      authenticated: isAuthenticated(),
      user: currentUser
    };

    authListeners.forEach(function (callback) {
      try {
        callback(state);
      } catch (error) {
        console.error("Auth listener:", error);
      }
    });
  }

  function clearUser() {
    currentUser = null;
    notifyAuth();
  }

  async function readJson(response) {
    const text = await response.text();
    if (!text) return {};

    try {
      return JSON.parse(text);
    } catch {
      throw new Error("Respons server tidak dapat dibaca.");
    }
  }

  async function authRequest(path, payload, method = "POST") {
    const options = {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        Accept: "application/json"
      }
    };

    if (payload !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(payload);
    }

    const response = await fetch(`${AUTH_URL}/${path}`, options);
    const data = await readJson(response);

    if (!response.ok || data?.error) {
      const message =
        data?.message ||
        data?.error?.message ||
        (typeof data?.error === "string" ? data.error : "") ||
        `Layanan login merespons HTTP ${response.status}.`;
      throw new Error(message);
    }

    return data;
  }

  async function getAccessToken() {
    const response = await fetch(`${AUTH_URL}/token`, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });

    if (response.status === 401 || response.status === 403) {
      return null;
    }

    const data = await readJson(response);

    if (!response.ok) {
      throw new Error(
        data?.message ||
        "Token sesi Neon Auth belum dapat diambil."
      );
    }

    if (!data?.token) {
      throw new Error("Neon Auth tidak mengembalikan token akses.");
    }

    return data.token;
  }

  async function apiFetch(path, options = {}) {
    const token = await getAccessToken().catch(function () {
      return null;
    });

    const headers = new Headers(options.headers || {});
    headers.set("Accept", "application/json");

    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: "same-origin",
      cache: "no-store",
      headers
    });

    const data = await readJson(response);

    if (!response.ok || data?.success === false) {
      if (response.status === 401 || response.status === 403) {
        clearUser();
      }

      throw new Error(
        data?.error ||
        data?.message ||
        `Server GoJak merespons HTTP ${response.status}.`
      );
    }

    return data;
  }

  async function loadProfile() {
    const token = await getAccessToken();

    if (!token) {
      currentUser = null;
      notifyAuth();
      return null;
    }

    const response = await fetch(`${API_URL}/session`, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`
      }
    });

    const data = await readJson(response);

    if (!response.ok || data?.authenticated !== true || !data?.user) {
      currentUser = null;
      notifyAuth();

      if (response.status === 401 || response.status === 403) {
        await authRequest("sign-out", {}).catch(() => {});
      }

      if (response.status === 403) {
        throw new Error("Akun tidak memiliki akses Admin aktif.");
      }

      if (!response.ok) {
        throw new Error(data?.error || "Gagal memeriksa profil Admin.");
      }

      return null;
    }

    currentUser = {
      id: data.user.id,
      authUserId: data.user.authUserId,
      nama: data.user.nama,
      email: data.user.email,
      role: data.user.role,
      is_active: data.user.is_active
    };

    notifyAuth();
    return currentUser;
  }

  async function ensureProfile() {
    if (profilePromise) return profilePromise;

    profilePromise = loadProfile().finally(function () {
      profilePromise = null;
    });

    return profilePromise;
  }

  async function login(email, password) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPassword = String(password || "");

    if (!cleanEmail || !cleanPassword) {
      throw new Error("Email dan password wajib diisi.");
    }

    await authRequest("sign-in/email", {
      email: cleanEmail,
      password: cleanPassword,
      rememberMe: true,
      callbackURL: window.location.origin + "/"
    });

    currentUser = null;
    const profile = await loadProfile();

    if (!profile || profile.role !== "Admin" || profile.is_active !== true) {
      await logout().catch(() => {});
      throw new Error("Akun ini tidak memiliki akses Admin aktif.");
    }

    return {
      success: true,
      user: profile
    };
  }

  async function logout() {
    try {
      await authRequest("sign-out", {});
    } finally {
      currentUser = null;
      notifyAuth();
    }

    return true;
  }

  async function changePassword(oldPassword, newPassword) {
    requireAdmin();

    oldPassword = String(oldPassword || "");
    newPassword = String(newPassword || "");

    if (!oldPassword || newPassword.length < 8) {
      throw new Error("Password lama wajib diisi dan password baru minimal 8 karakter.");
    }

    await authRequest("change-password", {
      currentPassword: oldPassword,
      newPassword: newPassword,
      revokeOtherSessions: false
    });

    return { success: true };
  }

  async function requestPasswordReset(email) {
    email = String(email || '').trim().toLowerCase();
    if (!email) throw new Error('Email Admin wajib diisi.');

    await authRequest('request-password-reset', {
      email,
      redirectTo: window.location.origin + '/?auth=reset'
    });

    return { success: true, pending: true };
  }

  async function setFirstPassword(newPassword) {
    requireAdmin();

    newPassword = String(newPassword || '');
    if (newPassword.length < 8) {
      throw new Error("Password baru minimal 8 karakter.");
    }

    const email = String(currentUser?.email || '').trim();
    if (!email) throw new Error("Email akun Admin tidak ditemukan.");

    return requestPasswordReset(email);
  }

  async function setRecoveryPassword(newPassword) {
    newPassword = String(newPassword || "");
    if (newPassword.length < 8) {
      throw new Error("Password baru minimal 8 karakter.");
    }

    const url = new URL(window.location.href);
    const token = url.searchParams.get("token");

    if (!token) {
      throw new Error("Tautan pengaturan password tidak valid atau sudah kedaluwarsa.");
    }

    await authRequest("reset-password", {
      newPassword,
      token
    });

    url.searchParams.delete("token");
    url.searchParams.delete("auth");
    url.searchParams.delete("error");
    window.history.replaceState(
      window.history.state,
      "",
      url.pathname + url.search + url.hash
    );

    currentUser = null;
    notifyAuth();
    return { success: true };
  }

  async function validateSession() {
    try {
      const profile = await ensureProfile();
      return !!profile && profile.role === "Admin" && profile.is_active === true;
    } catch (error) {
      console.warn("Validasi sesi:", error.message);
      return false;
    }
  }

  function isAuthenticated() {
    return !!currentUser &&
      currentUser.role === "Admin" &&
      currentUser.is_active === true;
  }

  function getUser() {
    return currentUser;
  }

  function onAuthChange(callback) {
    if (typeof callback !== "function") return;
    authListeners.push(callback);

    try {
      callback({ authenticated: isAuthenticated(), user: currentUser });
    } catch (error) {
      console.error("Auth listener:", error);
    }
  }

  function onPasswordRecovery(callback) {
    if (typeof callback !== "function") return;
    recoveryListeners.push(callback);

    const url = new URL(window.location.href);
    if (url.searchParams.has("token")) {
      try {
        callback();
      } catch (error) {
        console.error("Password recovery listener:", error);
      }
    }
  }

  function requireAdmin() {
    if (!isAuthenticated()) {
      throw new Error("Silakan login sebagai Admin.");
    }
  }

  async function createAdminUser() {
    requireAdmin();
    throw new Error(
      "Fitur undangan Admin tambahan belum diaktifkan pada Neon Auth. Akun Admin utama tetap dapat digunakan."
    );
  }

  async function resendAdminAccess() {
    requireAdmin();
    throw new Error(
      "Fitur kirim ulang undangan Admin belum diaktifkan pada Neon Auth."
    );
  }

  async function request(action, payload = {}) {
    // Bila sesi kedaluwarsa, data publik tetap boleh dibaca. Aksi Admin tetap
    // diverifikasi ulang oleh Pages Function dan database.
    await ensureProfile().catch(function () {
      currentUser = null;
      notifyAuth();
      return null;
    });

    const result = await apiFetch("/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, payload })
    });

    return result;
  }

  async function get(action, params = {}) {
    const result = await request(action, params);
    return result.data;
  }

  async function requestPublic(action, payload = {}) {
    return request(action, payload);
  }

  async function getPublic(action, params = {}) {
    const result = await requestPublic(action, params);
    return result.data;
  }

  window.TechOpsAPI = {
    login,
    logout,
    changePassword,
    setFirstPassword,
    requestPasswordReset,
    createAdminUser,
    resendAdminAccess,
    validateSession,
    isAuthenticated,
    getUser,
    onAuthChange,
    onPasswordRecovery,
    setRecoveryPassword,
    request,
    get,
    requestPublic,
    getPublic
  };

  // Pulihkan sesi saat aplikasi dibuka kembali.
  ensureProfile().catch(function (error) {
    console.warn("Pemulihan sesi:", error.message);
  });

  window.addEventListener("focus", function () {
    ensureProfile().catch(function () {
      currentUser = null;
      notifyAuth();
    });
  });
})();
