
(function () {
  "use strict";

  const SUPABASE_URL =
    "https://bvqurazhycwgrskksipg.supabase.co";

  // Gunakan Publishable key, bukan service_role atau secret key.
  const SUPABASE_KEY = "sb_publishable_a7_jFxSVXRfo7ptQdi-SxQ_0XIwdpa9";

  if (!window.supabase?.createClient) {
    console.error("Supabase JS belum dimuat. Periksa index.html.");
    return;
  }

  const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );

  let currentUser = null;
  let profilePromise = null;
  const authListeners = [];
  const recoveryListeners = [];
  // =========================================================
  // AUTHENTICATION
  // =========================================================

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

  function throwError(error, fallback) {
    if (error) {
      console.error(fallback, error);
      throw new Error(error.message || fallback);
    }
  }

  async function loadProfile(authUser) {
    if (!authUser) {
      currentUser = null;
      notifyAuth();
      return null;
    }

    const { data, error } = await db
      .from("users")
      .select("*")
      .eq("auth_user_id", authUser.id)
      .maybeSingle();

    throwError(error, "Gagal membaca profil pengguna.");

    if (!data || data.is_active !== true) {
      currentUser = null;
      notifyAuth();

      await db.auth.signOut();

      throw new Error(
        "Akun tidak aktif atau profil tidak ditemukan."
      );
    }

    currentUser = {
      id: data.id,
      authUserId: authUser.id,
      nama: data.nama,
      email: data.email || authUser.email,
      role: data.role,
      is_active: data.is_active
    };

    notifyAuth();
    return currentUser;
  }

  async function ensureProfile() {
    const { data, error } = await db.auth.getSession();

    throwError(error, "Gagal memeriksa sesi login.");

    const authUser = data.session?.user;

    if (!authUser) {
      currentUser = null;
      return null;
    }

    if (currentUser?.authUserId === authUser.id) {
      return currentUser;
    }

    if (!profilePromise) {
      profilePromise = loadProfile(authUser)
        .finally(function () {
          profilePromise = null;
        });
    }

    return profilePromise;
  }

  async function login(email, password) {
    const { data, error } = await db.auth.signInWithPassword({
      email: String(email || "").trim(),
      password: String(password || "")
    });

    throwError(error, "Login gagal.");

    try {
      const profile = await loadProfile(data.user);

      if (profile.role !== "Admin") {
        currentUser = null;
        notifyAuth();

        await db.auth.signOut();

        throw new Error(
          "Akun ini tidak memiliki akses Admin."
        );
      }

      return {
        success: true,
        user: profile
      };
    } catch (error) {
      currentUser = null;
      notifyAuth();

      await db.auth.signOut();

      throw error;
    }
  }

  async function logout() {
    const { error } = await db.auth.signOut();

    throwError(error, "Logout gagal.");

    currentUser = null;
    notifyAuth();

    return true;
  }

  async function changePassword(oldPassword, newPassword) {
    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    throwError(
      sessionError,
      "Gagal memeriksa sesi login."
    );

    const email = sessionData.session?.user?.email;

    if (!email) {
      throw new Error("Silakan login terlebih dahulu.");
    }

    const { error: verifyError } =
      await db.auth.signInWithPassword({
        email: email,
        password: oldPassword
      });

    throwError(
      verifyError,
      "Password lama tidak sesuai."
    );

    const { error } = await db.auth.updateUser({
      password: newPassword
    });

    throwError(
      error,
      "Gagal mengganti password."
    );

    return { success: true };
  }

  
  async function setFirstPassword(newPassword) {
    requireAdmin();

    if (String(newPassword || "").length < 8) {
      throw new Error("Password baru minimal 8 karakter.");
    }

    const { error } = await db.auth.updateUser({
      password: newPassword
    });

    throwError(
      error,
      "Gagal membuat password pertama."
    );

    return { success: true };
  }

    async function setRecoveryPassword(newPassword) {
    newPassword = String(newPassword || "");

    if (newPassword.length < 8) {
      throw new Error("Password baru minimal 8 karakter.");
    }

    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    throwError(
      sessionError,
      "Gagal memeriksa sesi pemulihan password."
    );

    const authUser = sessionData.session?.user;

    if (!authUser) {
      throw new Error(
        "Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan baru."
      );
    }

    const { data: profile, error: profileError } =
      await db
        .from("users")
        .select("role, is_active")
        .eq("auth_user_id", authUser.id)
        .maybeSingle();

    throwError(
      profileError,
      "Gagal memeriksa profil Admin."
    );

    if (
      !profile ||
      profile.role !== "Admin" ||
      profile.is_active !== true
    ) {
      throw new Error(
        "Akun ini tidak memiliki akses Admin aktif."
      );
    }

    const { error } = await db.auth.updateUser({
      password: newPassword
    });

    throwError(
      error,
      "Gagal menyimpan password baru."
    );

    return { success: true };
  }
  async function validateSession() {
    try {
      const profile = await ensureProfile();

      return !!profile &&
        profile.role === "Admin" &&
        profile.is_active === true;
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
    if (typeof callback !== "function") {
      return;
    }

    authListeners.push(callback);

    try {
      callback({
        authenticated: isAuthenticated(),
        user: currentUser
      });
    } catch (error) {
      console.error("Auth listener:", error);
    }
  }
  
  function onPasswordRecovery(callback) {
    if (typeof callback === "function") {
      recoveryListeners.push(callback);
    }
  }
  // =========================================================
  // INVENTARIS
  // =========================================================

  function requireAdmin() {
    if (!isAuthenticated()) {
      throw new Error("Silakan login sebagai Admin.");
    }
  }

    // =========================================================
  // MANAJEMEN PENGGUNA ADMIN
  // =========================================================

  async function createAdminUser(nama, email) {
    requireAdmin();

    nama = String(nama || "").trim();
    email = String(email || "").trim().toLowerCase();

    if (!nama || !email) {
      throw new Error("Nama dan email wajib diisi.");
    }

    const { data, error } = await db.functions.invoke(
      "admin-create-user",
      {
        body: {
          nama: nama,
          email: email
        }
      }
    );

    if (error) {
      console.error("Undangan Admin gagal:", error);
      throw new Error(
        error.message || "Gagal mengirim undangan Admin."
      );
    }

    if (data?.error) {
      throw new Error(data.error);
    }

    return data;
  }

async function resendAdminAccess(email) {
  requireAdmin();

  email = String(email || "").trim().toLowerCase();

  if (!email) {
    throw new Error("Email Admin wajib diisi.");
  }

  const { data, error } = await db.functions.invoke(
    "admin-create-user",
    {
      body: {
        action: "resend_access",
        nama: "resend",
        email: email
      }
    }
  );

  if (error) {
    console.error("Kirim ulang akses gagal:", error);
    throw new Error(
      data?.error || error.message ||
      "Gagal mengirim ulang tautan akses."
    );
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data;
}
  
  async function selectRows(table, includeArchived) {
    let query = db.from(table).select("*");

    if (!includeArchived) {
      query = query.neq("status", "Arsip");
    }

    const { data, error } = await query;

    throwError(
      error,
      "Gagal mengambil data " + table + "."
    );

    return data || [];
  }

  async function getComputers(params = {}) {
    if (isAuthenticated()) {
      return selectRows(
        "computers",
        params.includeArchived === true
      );
    }

    return selectRows(
      "computers_public_data",
      false
    );
  }

  async function getPrinters(params = {}) {
    if (isAuthenticated()) {
      return selectRows(
        "printers",
        params.includeArchived === true
      );
    }

    return selectRows(
      "printers_public_data",
      false
    );
  }

  function cleanAssetPayload(payload) {
    const row = { ...(payload || {}) };

    [
      "id",
      "legacy_id",
      "created_at",
      "updated_at",
      "created_by",
      "updated_by",
      "archived_at",
      "archived_by",
      "komputer_public",
      "serial_public"
    ].forEach(function (key) {
      delete row[key];
    });

    return row;
  }

  async function createAsset(table, payload) {
    requireAdmin();

    const row = cleanAssetPayload(payload.data);

    if (!row.serial) {
      throw new Error("Serial perangkat wajib diisi.");
    }

    row.status = row.status || "Aktif";
    row.created_by = currentUser.id;
    row.updated_by = currentUser.id;

    const { data, error } = await db
      .from(table)
      .insert(row)
      .select()
      .single();

    throwError(
      error,
      "Gagal menambahkan data inventaris."
    );

    return data;
  }

  async function updateAsset(table, payload) {
    requireAdmin();

    const row = cleanAssetPayload(payload.data);

    const originalSerial = String(
      payload.serial ||
      payload.originalSerial ||
      row.serial ||
      ""
    ).trim();

    if (!originalSerial) {
      throw new Error("Serial perangkat tidak ditemukan.");
    }

    row.updated_by = currentUser.id;

    const { data, error } = await db
      .from(table)
      .update(row)
      .eq("serial", originalSerial)
      .select()
      .single();

    throwError(
      error,
      "Gagal memperbarui data inventaris."
    );

    return data;
  }

  async function setArchive(table, payload, archived) {
    requireAdmin();

    const serial = String(
      payload.serial || ""
    ).trim();

    if (!serial) {
      throw new Error("Serial perangkat tidak ditemukan.");
    }

    const changes = archived
      ? {
          status: "Arsip",
          archived_at: new Date().toISOString(),
          archived_by: currentUser.id,
          updated_by: currentUser.id
        }
      : {
          status: "Aktif",
          archived_at: null,
          archived_by: null,
          updated_by: currentUser.id
        };

    const { data, error } = await db
      .from(table)
      .update(changes)
      .eq("serial", serial)
      .select()
      .single();

    throwError(
      error,
      archived
        ? "Gagal mengarsipkan perangkat."
        : "Gagal mengaktifkan perangkat kembali."
    );

    return data;
  }

  // =========================================================
  // MAINTENANCE
  // =========================================================

  async function getMaintenance() {
    const table = isAuthenticated()
      ? "maintenance"
      : "maintenance_public_data";

    const { data, error } = await db
      .from(table)
      .select("*")
      .order("tanggal", { ascending: false });

    throwError(
      error,
      "Gagal mengambil riwayat Maintenance."
    );

    return (data || []).map(function (row) {
      return {
        ...row,
        Tanggal: row.tanggal,
        jenis_kegiatan: row.kegiatan
      };
    });
  }

  async function createMaintenance(payload) {
    requireAdmin();

    const input = payload.data || {};

    const type = String(
      input.jenis_aset || ""
    ).trim().toLowerCase();

    const serial = String(
      input.serial || ""
    ).trim();

    if (
      !serial ||
      !["komputer", "printer"].includes(type)
    ) {
      throw new Error(
        "Data perangkat Maintenance tidak valid."
      );
    }

    const table = type === "komputer"
      ? "computers"
      : "printers";

    const assetColumns = type === "komputer"
      ? "id, serial, komputer"
      : "id, serial, unit";
    
    const { data: asset, error: assetError } = await db
      .from(table)
      .select(assetColumns)
      .eq("serial", serial)
      .maybeSingle();

    throwError(
      assetError,
      "Gagal mencari perangkat Maintenance."
    );

    if (!asset) {
      throw new Error("Perangkat tidak ditemukan.");
    }

    const row = {
      jenis_aset: type,
      nama_aset: input.nama_aset ||
        (type === "komputer" ? asset.komputer : asset.unit) ||
        "",
      serial: serial,

      computer_id: type === "komputer"
        ? asset.id
        : null,

      printer_id: type === "printer"
        ? asset.id
        : null,

      tanggal: input.Tanggal || input.tanggal,

      kegiatan:
        input.jenis_kegiatan ||
        input.kegiatan,

      kondisi: input.kondisi,

      keterangan:
        input.deskripsi_kegiatan ||
        input.keterangan ||
        "",

      refill: input.refill || "T",
      teknisi: input.teknisi || "Teknisi",
      created_by: currentUser.id
    };

    if (!row.tanggal || !row.kegiatan || !row.kondisi) {
      throw new Error(
        "Tanggal, kegiatan, dan kondisi wajib diisi."
      );
    }

    const { data, error } = await db
      .from("maintenance")
      .insert(row)
      .select()
      .single();

    throwError(
      error,
      "Gagal menyimpan Maintenance."
    );

    return {
      ...data,
      Tanggal: data.tanggal,
      jenis_kegiatan: data.kegiatan
    };
  }

  // =========================================================
  // DASHBOARD DAN QR
  // =========================================================

  async function getArchiveCounts() {
    const { data, error } = await db.rpc(
      "archive_counts"
    );

    throwError(
      error,
      "Gagal mengambil jumlah arsip."
    );

    return data;
  }

  async function getQrInfo(payload) {
    const { data, error } = await db.rpc(
      "qr_lookup",
      {
        p_qr: String(payload?.qr || "").trim()
      }
    );

    throwError(
      error,
      "Gagal mencari perangkat melalui QR."
    );

    return data;
  }

  // =========================================================
  // HARDWARE SCANNER
  // =========================================================

  async function saveHardwareScan(payload = {}) {
    requireAdmin();

    const computer = cleanAssetPayload(
      payload.computer
    );

    // Normalisasi waktu hasil scan sebelum dikirim ke Supabase.
    const rawTimestamp = String(
      computer.scan_terakhir || ""
    ).trim();

    const localMatch = rawTimestamp.match(
      /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2})[.:](\d{2})[.:](\d{2})$/
    );

    if (localMatch) {
      const [
        ,
        year,
        month,
        day,
        hour,
        minute,
        second
      ] = localMatch;

      const parsedDate = new Date(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute),
        Number(second)
      );

      if (
        parsedDate.getFullYear() !== Number(year) ||
        parsedDate.getMonth() !== Number(month) - 1 ||
        parsedDate.getDate() !== Number(day) ||
        parsedDate.getHours() !== Number(hour) ||
        parsedDate.getMinutes() !== Number(minute) ||
        parsedDate.getSeconds() !== Number(second)
      ) {
        throw new Error(
          "Tanggal atau waktu pemindaian tidak valid."
        );
      }

      computer.scan_terakhir = parsedDate.toISOString();

    } else {
      const parsedDate = new Date(rawTimestamp);

      if (
        !rawTimestamp ||
        Number.isNaN(parsedDate.getTime())
      ) {
        throw new Error(
          "Format waktu pemindaian tidak valid."
        );
      }

      computer.scan_terakhir = parsedDate.toISOString();
    }

    const scanId = String(
      payload.scanId || ""
    ).trim();

    if (!computer.serial) {
      throw new Error(
        "Serial komputer tidak ditemukan."
      );
    }

    if (!scanId) {
      throw new Error(
        "ID pemindaian tidak tersedia. Silakan scan ulang."
      );
    }

    const { data, error } = await db.rpc(
      "save_hardware_scan",
      {
        p_computer: computer,
        p_scan_id: scanId
      }
    );

    throwError(
      error,
      "Gagal menyimpan hasil scan dan riwayat pemindaian."
    );

    if (
      !data ||
      data.scan_id !== scanId ||
      !data.scan_history_id
    ) {
      throw new Error(
        "Penyimpanan riwayat scan belum berhasil dikonfirmasi."
      );
    }

    return data;
  }

  // =========================================================
  // API REQUEST ROUTER
  // =========================================================

  async function request(action, payload = {}) {
    await ensureProfile();

    let data;

    switch (action) {
      case "computers.list":
        data = await getComputers(payload);
        break;

      case "printers.list":
        data = await getPrinters(payload);
        break;

      case "maintenance.list":
        data = await getMaintenance();
        break;

      case "inventory.archiveCounts":
        data = await getArchiveCounts();
        break;

      case "qr.info":
        data = await getQrInfo(payload);
        break;

      case "computers.create":
        data = await createAsset(
          "computers",
          payload
        );
        break;

      case "printers.create":
        data = await createAsset(
          "printers",
          payload
        );
        break;

      case "computers.update":
        data = await updateAsset(
          "computers",
          payload
        );
        break;

      case "printers.update":
        data = await updateAsset(
          "printers",
          payload
        );
        break;

      case "computers.archive":
        data = await setArchive(
          "computers",
          payload,
          true
        );
        break;

      case "printers.archive":
        data = await setArchive(
          "printers",
          payload,
          true
        );
        break;

      case "computers.unarchive":
        data = await setArchive(
          "computers",
          payload,
          false
        );
        break;

      case "printers.unarchive":
        data = await setArchive(
          "printers",
          payload,
          false
        );
        break;

      case "maintenance.create":
        data = await createMaintenance(payload);
        break;

      case "hardwareScan.save":
        data = await saveHardwareScan(payload);
        break;

      default:
        throw new Error(
          "Aksi API tidak dikenal: " + action
        );
    }

    return {
      success: true,
      data: data
    };
  }

  async function get(action, params = {}) {
    const result = await request(action, params);
    return result.data;
  }

  async function requestPublic(action, payload = {}) {
    return request(action, payload);
  }

  async function getPublic(action, params = {}) {
    const result = await requestPublic(
      action,
      params
    );

    return result.data;
  }

  // =========================================================
  // EXPORT
  // =========================================================

  window.TechOpsAPI = {
    db,

    login,
    logout,
    changePassword,
    setFirstPassword,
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

  // =========================================================
  // AUTH STATE LISTENER
  // =========================================================

  db.auth.onAuthStateChange(function (event, session) {
    if (event === "PASSWORD_RECOVERY") {
      recoveryListeners.forEach(function (callback) {
        try {
          callback();
        } catch (error) {
          console.error("Password recovery listener:", error);
        }
      });
    }

    if (!session) {
      currentUser = null;
      notifyAuth();
      return;
    }

    if (
      event === "SIGNED_IN" ||
      event === "TOKEN_REFRESHED" ||
      event === "USER_UPDATED"
    ) {
      Promise.resolve().then(function () {
        loadProfile(session.user).catch(
          function (error) {
            console.error(
              "Gagal memuat profil:",
              error
            );
          }
        );
      });
    }
  });

  // Pulihkan sesi saat aplikasi dibuka kembali.
  ensureProfile().catch(function (error) {
    console.warn(
      "Pemulihan sesi:",
      error.message
    );
  });

})();
