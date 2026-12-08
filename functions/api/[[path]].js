import { neon } from '@neondatabase/serverless';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const MAX_BODY_BYTES = 1024 * 1024;
let cachedJwksUrl = '';
let cachedJwks = null;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

function getSql(env) {
  if (!env.DATABASE_URL) {
    throw new HttpError(503, 'Koneksi database belum dikonfigurasi.');
  }
  return neon(env.DATABASE_URL);
}

function getJwks(env) {
  const jwksUrl = env.NEON_AUTH_JWKS_URL;
  if (!jwksUrl) {
    throw new HttpError(503, 'Konfigurasi verifikasi login belum lengkap.');
  }
  if (!cachedJwks || cachedJwksUrl !== jwksUrl) {
    cachedJwksUrl = jwksUrl;
    cachedJwks = createRemoteJWKSet(new URL(jwksUrl));
  }
  return cachedJwks;
}

async function readIdentity(request, env) {
  const header = request.headers.get('Authorization');
  if (!header) return null;

  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new HttpError(401, 'Sesi login tidak valid.');

  try {
    // Neon Auth menggunakan base URL lengkap sebagai issuer.
    // Jangan menghilangkan path /neondb/auth menjadi origin saja.
    const issuer = env.NEON_AUTH_BASE_URL.replace(/\/+$/, '');
    const { payload } = await jwtVerify(match[1], getJwks(env), {
      issuer,
      audience: issuer,
      algorithms: ['EdDSA']
    });

    if (typeof payload.sub !== 'string' || !payload.sub) {
      throw new Error('JWT subject tidak tersedia.');
    }

    return { authUserId: payload.sub };
  } catch (error) {
    console.warn('JWT verification failed:', error?.code || error?.name || 'invalid');
    throw new HttpError(401, 'Sesi login tidak valid atau sudah kedaluwarsa.');
  }
}

function runPublic(sql, buildQueries) {
  return sql.transaction((txn) => [
    txn`SET LOCAL ROLE gojak_public`,
    txn`SELECT set_config('app.auth_user_id', '', true)`,
    ...buildQueries(txn)
  ]);
}

function runAdmin(sql, authUserId, buildQueries) {
  return sql.transaction((txn) => [
    txn`SET LOCAL ROLE gojak_api`,
    txn`SELECT set_config('app.auth_user_id', ${authUserId}, true)`,
    txn`SELECT app_private.require_admin() AS admin_id`,
    ...buildQueries(txn)
  ]);
}

function pick(source, allowed) {
  const result = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(source || {}, key)) {
      result[key] = source[key];
    }
  }
  return result;
}

function normalizeAssetRow(table, source) {
  const isComputer = table === 'computers';
  const row = pick(source, isComputer ? COMPUTER_FIELDS : PRINTER_FIELDS);

  if (isComputer) {
    for (const key of ['tahun', 'core', 'thread']) {
      if (row[key] === '' || row[key] === undefined || row[key] === null) {
        row[key] = null;
      } else {
        const value = Number(row[key]);
        if (!Number.isInteger(value)) {
          throw new HttpError(400, `Nilai ${key} harus berupa bilangan bulat.`);
        }
        row[key] = value;
      }
    }
    if (row.scan_terakhir === '') row.scan_terakhir = null;
  } else if (row.ftp === '') {
    row.ftp = null;
  }

  return row;
}

const COMPUTER_FIELDS = [
  'tahun', 'komputer', 'merek', 'model', 'serial', 'cpu', 'core', 'thread',
  'ram', 'storage', 'gpu', 'os', 'pengguna', 'scan_terakhir', 'perubahan', 'status'
];

const PRINTER_FIELDS = [
  'serial', 'unit', 'merek', 'model', 'tinta', 'ftp', 'status'
];

function firstRow(results, index) {
  return results[index]?.[0] || null;
}

async function getSession(request, env) {
  const identity = await readIdentity(request, env);
  if (!identity) return json({ authenticated: false, user: null });

  const sql = getSql(env);
  const results = await runAdmin(sql, identity.authUserId, (txn) => [
    txn`SELECT id, auth_user_id, nama, email, role, is_active
        FROM public.users
        WHERE auth_user_id = ${identity.authUserId}
          AND role = 'Admin' AND is_active = true
        LIMIT 1`
  ]);

  const profile = firstRow(results, 3);
  if (!profile) throw new HttpError(403, 'Akun tidak memiliki akses Admin aktif.');

  return json({
    authenticated: true,
    user: {
      id: profile.id,
      authUserId: profile.auth_user_id,
      nama: profile.nama,
      email: profile.email,
      role: profile.role,
      is_active: profile.is_active
    }
  });
}

async function listRows(sql, identity, table, includeArchived) {
  const admin = !!identity;
  let results;

  if (table === 'computers') {
    if (admin) {
      results = await runAdmin(sql, identity.authUserId, (txn) => includeArchived
        ? [txn`SELECT * FROM public.computers ORDER BY created_at DESC`]
        : [txn`SELECT * FROM public.computers WHERE lower(status) <> 'arsip' ORDER BY created_at DESC`]);
      return results[3] || [];
    }
    results = await runPublic(sql, (txn) => [
      txn`SELECT * FROM public.computers_public_data ORDER BY created_at DESC`
    ]);
    return results[2] || [];
  }

  if (table === 'printers') {
    if (admin) {
      results = await runAdmin(sql, identity.authUserId, (txn) => includeArchived
        ? [txn`SELECT * FROM public.printers ORDER BY created_at DESC`]
        : [txn`SELECT * FROM public.printers WHERE lower(status) <> 'arsip' ORDER BY created_at DESC`]);
      return results[3] || [];
    }
    results = await runPublic(sql, (txn) => [
      txn`SELECT * FROM public.printers_public_data ORDER BY created_at DESC`
    ]);
    return results[2] || [];
  }

  if (table === 'maintenance') {
    if (admin) {
      results = await runAdmin(sql, identity.authUserId, (txn) => [
        txn`SELECT * FROM public.maintenance ORDER BY tanggal DESC, created_at DESC`
      ]);
      return results[3] || [];
    }
    results = await runPublic(sql, (txn) => [
      txn`SELECT * FROM public.maintenance_public_data ORDER BY tanggal DESC, created_at DESC`
    ]);
    return results[2] || [];
  }

  throw new HttpError(400, 'Jenis data tidak dikenal.');
}

async function createAsset(sql, identity, table, input) {
  const isComputer = table === 'computers';
  const fields = isComputer ? COMPUTER_FIELDS : PRINTER_FIELDS;
  const row = normalizeAssetRow(table, input?.data);
  row.serial = String(row.serial || '').trim();

  if (!row.serial) throw new HttpError(400, 'Serial perangkat wajib diisi.');
  row.status = String(row.status || 'Aktif').trim();

  const payloadJson = JSON.stringify(row);
  const results = isComputer
    ? await runAdmin(sql, identity.authUserId, (txn) => [txn`
        WITH actor AS (SELECT app_private.require_admin() AS id),
        input AS (SELECT * FROM jsonb_populate_record(NULL::public.computers, ${payloadJson}::jsonb))
        INSERT INTO public.computers (
          tahun, komputer, merek, model, serial, cpu, core, thread, ram, storage,
          gpu, os, pengguna, scan_terakhir, perubahan, status, created_by, updated_by
        )
        SELECT x.tahun, x.komputer, x.merek, x.model, x.serial, x.cpu, x.core, x.thread,
          x.ram, x.storage, x.gpu, x.os, x.pengguna, x.scan_terakhir, x.perubahan,
          coalesce(nullif(x.status, ''), 'Aktif'), actor.id, actor.id
        FROM input x CROSS JOIN actor
        RETURNING *
      `])
    : await runAdmin(sql, identity.authUserId, (txn) => [txn`
        WITH actor AS (SELECT app_private.require_admin() AS id),
        input AS (SELECT * FROM jsonb_populate_record(NULL::public.printers, ${payloadJson}::jsonb))
        INSERT INTO public.printers (
          serial, unit, merek, model, tinta, ftp, status, created_by, updated_by
        )
        SELECT x.serial, x.unit, x.merek, x.model, x.tinta, x.ftp,
          coalesce(nullif(x.status, ''), 'Aktif'), actor.id, actor.id
        FROM input x CROSS JOIN actor
        RETURNING *
      `]);

  const created = firstRow(results, 3);
  if (!created) throw new HttpError(500, 'Data inventaris tidak berhasil disimpan.');
  return created;
}

async function updateAsset(sql, identity, table, input) {
  const isComputer = table === 'computers';
  const fields = isComputer ? COMPUTER_FIELDS : PRINTER_FIELDS;
  const row = normalizeAssetRow(table, input?.data);
  const originalSerial = String(input?.serial || input?.originalSerial || row.serial || '').trim();

  if (!originalSerial) throw new HttpError(400, 'Serial perangkat tidak ditemukan.');
  if (!String(row.serial || '').trim()) throw new HttpError(400, 'Serial perangkat wajib diisi.');

  const payloadJson = JSON.stringify(row);
  const results = isComputer
    ? await runAdmin(sql, identity.authUserId, (txn) => [txn`
        WITH actor AS (SELECT app_private.require_admin() AS id),
        input AS (SELECT * FROM jsonb_populate_record(NULL::public.computers, ${payloadJson}::jsonb))
        UPDATE public.computers c SET
          tahun=x.tahun, komputer=x.komputer, merek=x.merek, model=x.model, serial=x.serial,
          cpu=x.cpu, core=x.core, thread=x.thread, ram=x.ram, storage=x.storage, gpu=x.gpu,
          os=x.os, pengguna=x.pengguna, scan_terakhir=x.scan_terakhir, perubahan=x.perubahan,
          status=coalesce(nullif(x.status, ''), c.status), updated_by=actor.id
        FROM input x CROSS JOIN actor
        WHERE c.serial=${originalSerial}
        RETURNING c.*
      `])
    : await runAdmin(sql, identity.authUserId, (txn) => [txn`
        WITH actor AS (SELECT app_private.require_admin() AS id),
        input AS (SELECT * FROM jsonb_populate_record(NULL::public.printers, ${payloadJson}::jsonb))
        UPDATE public.printers p SET
          serial=x.serial, unit=x.unit, merek=x.merek, model=x.model, tinta=x.tinta,
          ftp=x.ftp, status=coalesce(nullif(x.status, ''), p.status), updated_by=actor.id
        FROM input x CROSS JOIN actor
        WHERE p.serial=${originalSerial}
        RETURNING p.*
      `]);

  const updated = firstRow(results, 3);
  if (!updated) throw new HttpError(404, 'Perangkat tidak ditemukan.');
  return updated;
}

async function setArchive(sql, identity, table, input, archived) {
  const serial = String(input?.serial || '').trim();
  if (!serial) throw new HttpError(400, 'Serial perangkat tidak ditemukan.');

  const results = table === 'computers'
    ? await runAdmin(sql, identity.authUserId, (txn) => [archived
        ? txn`UPDATE public.computers SET status='Arsip', archived_at=now(),
              archived_by=app_private.require_admin(), updated_by=app_private.require_admin()
            WHERE serial=${serial} RETURNING *`
        : txn`UPDATE public.computers SET status='Aktif', archived_at=NULL,
              archived_by=NULL, updated_by=app_private.require_admin()
            WHERE serial=${serial} RETURNING *`])
    : await runAdmin(sql, identity.authUserId, (txn) => [archived
        ? txn`UPDATE public.printers SET status='Arsip', archived_at=now(),
              archived_by=app_private.require_admin(), updated_by=app_private.require_admin()
            WHERE serial=${serial} RETURNING *`
        : txn`UPDATE public.printers SET status='Aktif', archived_at=NULL,
              archived_by=NULL, updated_by=app_private.require_admin()
            WHERE serial=${serial} RETURNING *`]);

  const updated = firstRow(results, 3);
  if (!updated) throw new HttpError(404, 'Perangkat tidak ditemukan.');
  return updated;
}

async function createMaintenance(sql, identity, input) {
  const type = String(input?.jenis_aset || '').trim().toLowerCase();
  const serial = String(input?.serial || '').trim();
  const tanggal = input?.Tanggal || input?.tanggal;
  const kegiatan = input?.jenis_kegiatan || input?.kegiatan;
  const kondisi = input?.kondisi;

  if (!serial || !['komputer', 'printer'].includes(type)) {
    throw new HttpError(400, 'Data perangkat Maintenance tidak valid.');
  }
  if (!tanggal || !kegiatan || !kondisi) {
    throw new HttpError(400, 'Tanggal, kegiatan, dan kondisi wajib diisi.');
  }

  const namaAset = input?.nama_aset || null;
  const keterangan = input?.deskripsi_kegiatan || input?.keterangan || '';
  const refill = ['Y', 'T'].includes(input?.refill) ? input.refill : 'T';
  const teknisi = input?.teknisi || 'Teknisi';

  const results = await runAdmin(sql, identity.authUserId, (txn) => [txn`
    WITH actor AS (SELECT app_private.require_admin() AS id),
    asset AS (
      SELECT id, serial, komputer AS asset_name, 'komputer'::text AS asset_type
      FROM public.computers
      WHERE ${type}='komputer' AND serial=${serial}
      UNION ALL
      SELECT id, serial, unit AS asset_name, 'printer'::text AS asset_type
      FROM public.printers
      WHERE ${type}='printer' AND serial=${serial}
    ),
    inserted AS (
      INSERT INTO public.maintenance (
        tanggal, jenis_aset, nama_aset, serial, computer_id, printer_id,
        kegiatan, kondisi, keterangan, refill, teknisi, created_by
      )
      SELECT ${tanggal}::date, ${type}, coalesce(${namaAset}, asset.asset_name, ''),
        asset.serial,
        CASE WHEN asset.asset_type='komputer' THEN asset.id END,
        CASE WHEN asset.asset_type='printer' THEN asset.id END,
        ${kegiatan}, ${kondisi}, ${keterangan}, ${refill}, ${teknisi}, actor.id
      FROM asset CROSS JOIN actor
      RETURNING *
    )
    SELECT * FROM inserted
  `]);

  const created = firstRow(results, 3);
  if (!created) throw new HttpError(404, 'Perangkat tidak ditemukan.');
  return { ...created, Tanggal: created.tanggal, jenis_kegiatan: created.kegiatan };
}

async function executeAction(request, env, action, payload) {
  const identity = await readIdentity(request, env);
  const sql = getSql(env);

  switch (action) {
    case 'computers.list':
      return listRows(sql, identity, 'computers', payload.includeArchived === true);

    case 'printers.list':
      return listRows(sql, identity, 'printers', payload.includeArchived === true);

    case 'maintenance.list': {
      const rows = await listRows(sql, identity, 'maintenance', false);
      return rows.map((row) => ({ ...row, Tanggal: row.tanggal, jenis_kegiatan: row.kegiatan }));
    }

    case 'inventory.archiveCounts': {
      const results = await runPublic(sql, (txn) => [
        txn`SELECT public.archive_counts() AS data`
      ]);
      return firstRow(results, 2)?.data || { computers: 0, printers: 0 };
    }

    case 'qr.info': {
      const qr = String(payload?.qr || '').trim();
      const results = identity
        ? await runAdmin(sql, identity.authUserId, (txn) => [txn`SELECT public.qr_lookup(${qr}) AS data`])
        : await runPublic(sql, (txn) => [txn`SELECT public.qr_lookup(${qr}) AS data`]);
      return firstRow(results, identity ? 3 : 2)?.data || {
        success: false,
        message: 'Perangkat tidak ditemukan.'
      };
    }

    case 'computers.create':
      if (!identity) throw new HttpError(401, 'Silakan login sebagai Admin.');
      return createAsset(sql, identity, 'computers', payload);

    case 'printers.create':
      if (!identity) throw new HttpError(401, 'Silakan login sebagai Admin.');
      return createAsset(sql, identity, 'printers', payload);

    case 'computers.update':
      if (!identity) throw new HttpError(401, 'Silakan login sebagai Admin.');
      return updateAsset(sql, identity, 'computers', payload);

    case 'printers.update':
      if (!identity) throw new HttpError(401, 'Silakan login sebagai Admin.');
      return updateAsset(sql, identity, 'printers', payload);

    case 'computers.archive':
    case 'computers.unarchive':
      if (!identity) throw new HttpError(401, 'Silakan login sebagai Admin.');
      return setArchive(sql, identity, 'computers', payload, action.endsWith('.archive'));

    case 'printers.archive':
    case 'printers.unarchive':
      if (!identity) throw new HttpError(401, 'Silakan login sebagai Admin.');
      return setArchive(sql, identity, 'printers', payload, action.endsWith('.archive'));

    case 'maintenance.create':
      if (!identity) throw new HttpError(401, 'Silakan login sebagai Admin.');
      return createMaintenance(sql, identity, payload?.data || {});

    case 'hardwareScan.save': {
      if (!identity) throw new HttpError(401, 'Silakan login sebagai Admin.');
      const computer = pick(payload?.computer, COMPUTER_FIELDS);
      const scanId = String(payload?.scanId || '').trim();
      if (!computer.serial || !scanId) {
        throw new HttpError(400, 'Serial komputer dan ID pemindaian wajib tersedia.');
      }
      const results = await runAdmin(sql, identity.authUserId, (txn) => [
        txn`SELECT public.save_hardware_scan(${JSON.stringify(computer)}::jsonb, ${scanId}) AS data`
      ]);
      const data = firstRow(results, 3)?.data;
      if (!data || data.scan_id !== scanId || !data.scan_history_id) {
        throw new HttpError(500, 'Penyimpanan hasil scan belum berhasil dikonfirmasi.');
      }
      return data;
    }

    default:
      throw new HttpError(400, `Aksi API tidak dikenal: ${String(action || '')}`);
  }
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api\/?/, '');

  try {
    if (request.method === 'GET' && route === 'health') {
      const sql = getSql(env);
      const results = await runPublic(sql, (txn) => [
        txn`SELECT 1 AS database_ok, (SELECT count(*) FROM public.computers_public_data) AS computers,
            (SELECT count(*) FROM public.printers_public_data) AS printers`
      ]);
      return json({ success: true, data: firstRow(results, 2) || {} });
    }

    if (request.method === 'GET' && route === 'session') {
      return await getSession(request, env);
    }

    if (request.method !== 'POST' || route !== 'request') {
      throw new HttpError(404, 'Endpoint API tidak ditemukan.');
    }

    const rawBody = await request.text();
    if (rawBody.length > MAX_BODY_BYTES) {
      throw new HttpError(413, 'Ukuran permintaan terlalu besar.');
    }

    let body;
    try {
      body = JSON.parse(rawBody || '{}');
    } catch {
      throw new HttpError(400, 'Format permintaan tidak valid.');
    }

    const data = await executeAction(
      request,
      env,
      String(body.action || ''),
      body.payload && typeof body.payload === 'object' ? body.payload : {}
    );

    return json({ success: true, data });
  } catch (error) {
    const status = error instanceof HttpError
      ? error.status
      : error?.code === '42501'
        ? 403
        : error?.code === '23505'
          ? 409
          : error?.code === '23503' || error?.code === '23514'
            ? 400
            : 500;

    if (status >= 500) {
      console.error('GoJak API error:', error?.code || error?.name || 'unknown');
    }

    const message = error instanceof HttpError
      ? error.message
      : status === 403
        ? 'Akun tidak memiliki akses Admin aktif.'
        : status === 409
          ? 'Data dengan serial atau identitas tersebut sudah tersedia.'
          : status === 400
            ? 'Data tidak sesuai dengan aturan database.'
            : 'Terjadi gangguan pada layanan GoJak. Silakan coba kembali.';

    return json({ success: false, error: message }, status);
  }
}
