# GoJak TechOps — Architecture Guide

Dokumentasi struktur repository, hubungan antarfile, urutan pemuatan, dan alur komunikasi aplikasi GoJak TechOps.

Dokumen ini menjadi acuan sebelum melakukan perubahan kode agar dampak perubahan dapat diperiksa dan tidak mengganggu modul lainnya.

## 1. Struktur Repository

```text
techops-ui/
│
├── index.html
├── api.js
├── sw.js
├── manifest.webmanifest
│
├── css/
│   ├── tokens.css
│   ├── reset.css
│   ├── typography.css
│   ├── layout.css
│   ├── components.css
│   ├── modals.css
│   ├── dashboard.css
│   └── responsive.css
│
├── js/
│   ├── app.js
│   ├── auth.js
│   ├── icons.js
│   ├── dashboard.js
│   ├── inventory.js
│   ├── inventory-qr.js
│   ├── eval-standard.js
│   ├── eval.js
│   ├── maintenance.js
│   ├── hardware.js
│   ├── guide.js
│   └── ink.js
│
├── icons/
│   ├── app-icon.svg
│   └── ui.svg
│
├── log.ps1
└── log.sh
```

Catatan:
- Struktur CSS menggunakan delapan file yang sudah tersedia.
- Tidak menggunakan satu file `style.css` sebagai pengganti seluruh stylesheet.
- Tidak diperlukan file CSS tambahan untuk modul QR.
- `log.ps1` dan `log.sh` merupakan skrip pendukung Hardware Scanner.

## 2. Hubungan Antarfile

```mermaid
flowchart TD
    A["index.html"]

    A --> B["api.js"]
    A --> C["app.js"]
    A --> D["auth.js"]
    A --> E["icons.js"]

    A --> F["dashboard.js"]
    A --> G["inventory.js"]
    A --> H["inventory-qr.js"]
    A --> I["eval-standard.js"]
    A --> J["eval.js"]
    A --> K["maintenance.js"]
    A --> L["hardware.js"]
    A --> M["guide.js"]
    A --> N["ink.js"]

    C --> D
    D --> B
    F --> B
    G --> B
    J --> B
    K --> B
    L --> B
    N --> B

    G --> H
    G --> L
    I --> J

    F --> E
    G --> E
    J --> E
    K --> E
    L --> E
    M --> E

    H --> O["QR Code Styling CDN"]
    H --> P["jsPDF CDN"]

    K --> Q["html5-qrcode CDN"]

    L --> R["Scanner Lokal"]
    R --> S["log.ps1 / log.sh"]

    B --> T["AuthBridge"]
    T --> U["Google Apps Script"]
    U --> V[("Google Sheets")]
```

### Keterangan hubungan modul

- `index.html` menjadi kerangka halaman dan pemuat seluruh stylesheet serta JavaScript.
- `api.js` menjadi penghubung frontend dengan AuthBridge dan Google Apps Script.
- `app.js` mengatur navigasi dan perpindahan halaman.
- `auth.js` mengelola autentikasi Admin melalui API.
- `icons.js` menyediakan sistem ikon aplikasi.
- `dashboard.js` mengambil dan menampilkan ringkasan data.
- `inventory.js` mengelola inventaris komputer dan printer.
- `inventory-qr.js` menjadi mesin pembuat dan ekspor QR untuk inventaris komputer dan printer.
- `eval-standard.js` menyediakan standar evaluasi yang digunakan `eval.js`.
- `eval.js` menjalankan proses evaluasi perangkat.
- `maintenance.js` mengelola informasi dan pencatatan Maintenance serta pemindaian QR.
- `hardware.js` mengelola proses Hardware Scanner dan penyimpanan hasil pemindaian.
- `guide.js` menampilkan panduan aplikasi.
- `ink.js` mengelola perhitungan serta ekspor kebutuhan tinta.

## 3. Struktur dan Penggunaan CSS

Aplikasi menggunakan delapan stylesheet bersama yang dimuat melalui `index.html`.

| File CSS | Peran |
|---|---|
| tokens.css | Variabel dan token desain |
| reset.css | Reset dan normalisasi tampilan |
| typography.css | Pengaturan tipografi |
| layout.css | Struktur dan tata letak |
| components.css | Komponen antarmuka |
| modals.css | Tampilan modal |
| dashboard.css | Tampilan Dashboard |
| responsive.css | Penyesuaian tampilan responsif |

### Aturan penggunaan CSS

1. Gunakan stylesheet yang sudah tersedia.
2. Jangan membuat file CSS baru hanya untuk satu modul.
3. Periksa class yang sudah tersedia sebelum menambahkan class baru.
4. Hindari membuat aturan CSS yang menduplikasi fungsi stylesheet lain.
5. Perubahan tampilan harus memperhatikan desktop dan HP.
6. `ink.js` memiliki aturan tampilan khusus untuk dokumen cetak. Aturan tersebut merupakan bagian dari proses pembuatan dokumen cetak, bukan stylesheet aplikasi tambahan.

## 4. Urutan Pemuatan JavaScript

Urutan berikut mengikuti pemanggilan script pada `index.html`:

1. `api.js`
2. `js/app.js`
3. `js/auth.js`
4. `js/icons.js`
5. `js/dashboard.js`
6. `js/inventory.js`
7. `js/inventory-qr.js`
8. `js/eval-standard.js`
9. `js/eval.js`
10. `html5-qrcode`
11. `js/maintenance.js`
12. `js/hardware.js`
13. `js/guide.js`
14. `js/ink.js`

### Ketergantungan penting

- `auth.js` membutuhkan `api.js`.
- Modul yang menggunakan data backend membutuhkan `api.js`.
- `inventory.js` dimuat sebelum `inventory-qr.js`.
- `eval-standard.js` harus tersedia sebelum `eval.js`.
- `icons.js` menyediakan fungsi ikon yang digunakan modul lain.
- `html5-qrcode` disediakan sebelum `maintenance.js` untuk kebutuhan pemindaian QR.

Urutan pemuatan tidak boleh diubah sembarangan karena dapat menyebabkan fungsi yang dibutuhkan belum tersedia ketika modul dijalankan.

## 5. Sistem QR Inventaris dan Scanner

Sistem QR memiliki dua fungsi yang berbeda.

### A. Generator QR Inventaris

```mermaid
flowchart TD
    A["inventory.js"] --> B["Data Komputer / Printer"]
    B --> C["inventory-qr.js"]
    C --> D["QR Code Styling"]
    C --> E["jsPDF"]
    D --> F["Gambar QR"]
    E --> G["Dokumen PDF"]
    F --> G
```

Fungsi:
- Menggunakan data inventaris komputer dan printer.
- Menyediakan pemilihan data perangkat.
- Membuat QR untuk perangkat yang dipilih.
- Menghasilkan dokumen PDF untuk pencetakan.

`inventory-qr.js` menerima data dari `inventory.js` dan bukan modul pengambilan data API tersendiri.

### B. QR Scanner

```mermaid
flowchart TD
    A["Tombol QR"]
    A --> B["maintenance.js"]
    B --> C["html5-qrcode"]
    C --> D["Kamera"]
    D --> E["Hasil Pemindaian"]
    E --> F["QR Info / Maintenance"]
```

Fungsi:
- Mengakses kamera untuk membaca QR.
- Mengidentifikasi perangkat berdasarkan hasil pemindaian.
- Menampilkan informasi perangkat.
- Mendukung pencatatan Maintenance sesuai hak akses.

**Generator QR dan QR Scanner tidak boleh dianggap sebagai satu modul yang sama.**

## 6. Hubungan Modul Evaluasi

```mermaid
flowchart TD
    A["inventory.js"] --> B["eval.js"]
    B --> C["eval-standard.js"]
    B --> D["api.js"]
    D --> E["Google Apps Script"]
    C --> F["Aturan Evaluasi"]
    B --> G["Hasil Evaluasi"]
```

- `eval-standard.js` menyimpan standar dan aturan evaluasi.
- `eval.js` menjalankan proses evaluasi.
- `api.js` menyediakan data inventaris dan Maintenance yang dibutuhkan.
- Hasil evaluasi ditampilkan melalui antarmuka aplikasi.

Perubahan aturan evaluasi dilakukan pada `eval-standard.js` jika tidak memerlukan perubahan mesin evaluasi.

## 7. Hubungan Hardware Scanner

```mermaid
flowchart TD
    A["hardware.js"] --> B["Scanner Lokal"]
    B --> C["log.ps1 / log.sh"]
    C --> D["Spesifikasi Komputer"]
    D --> A
    A --> E["inventory.js"]
    A --> F["api.js"]
    F --> G["Google Apps Script"]
    E --> F
```

Fungsi:
- Menghubungkan aplikasi dengan scanner lokal.
- Membaca spesifikasi perangkat.
- Menampilkan ringkasan perubahan.
- Menyimpan hasil setelah diperiksa dan disetujui Admin.

`hardware.js` menggunakan data inventaris melalui `inventory.js` dan komunikasi backend melalui `api.js`.

## 8. Hubungan Pengajuan Tinta

```mermaid
flowchart TD
    A["ink.js"] --> B["api.js"]
    B --> C["Google Apps Script"]
    C --> D["Data Printer"]
    D --> A
    A --> E["Perhitungan Kebutuhan Tinta"]
    E --> F["Ekspor Excel"]
    E --> G["Ekspor PDF"]
```

Fungsi:
- Mengambil data printer.
- Menghitung kebutuhan tinta.
- Mengelompokkan kebutuhan berdasarkan tipe tinta.
- Menghasilkan dokumen Excel dan PDF.

## 9. Alur Komunikasi Data

```mermaid
flowchart TD
    A["Pengguna"] --> B["Tampilan Aplikasi"]
    B --> C["Modul JavaScript"]
    C --> D["api.js"]
    D --> E["AuthBridge"]
    E --> F["Google Apps Script"]
    F --> G[("Google Sheets")]

    G --> F
    F --> E
    E --> D
    D --> C
    C --> B
```

Frontend tidak berkomunikasi langsung dengan Google Sheets. Permintaan data dan penyimpanan dilakukan melalui lapisan backend.

## 10. Service Worker dan PWA

`sw.js` bertanggung jawab atas cache aplikasi dan pembaruan aset PWA.

File yang dimasukkan ke cache meliputi:
- Halaman utama dan manifest.
- `api.js`.
- Delapan stylesheet dalam folder `css/`.
- File JavaScript aplikasi.
- Ikon aplikasi.

### Aturan perubahan Service Worker

1. Perubahan aset yang perlu diperbarui harus memperhatikan `APP_FILES`.
2. Perubahan aset cache perlu disertai pemeriksaan versi `CACHE_NAME`.
3. File JavaScript atau CSS baru yang diperlukan secara offline harus dipertimbangkan untuk dimasukkan ke cache.
4. Library CDN perlu diperhatikan karena tidak semuanya disimpan dalam cache aplikasi.
5. Setelah perubahan, periksa pembaruan PWA pada browser dan perangkat HP.

## 11. Fungsi File

| File | Fungsi |
|---|---|
| index.html | Kerangka halaman dan pemuat aset aplikasi |
| api.js | Komunikasi backend dan AuthBridge |
| sw.js | Cache dan Service Worker |
| manifest.webmanifest | Konfigurasi PWA |
| app.js | Navigasi aplikasi |
| auth.js | Autentikasi Admin |
| icons.js | Sistem ikon |
| dashboard.js | Dashboard dan ringkasan data |
| inventory.js | Pengelolaan inventaris komputer dan printer |
| inventory-qr.js | Mesin pembuat dan ekspor QR inventaris |
| eval-standard.js | Standar evaluasi perangkat |
| eval.js | Mesin evaluasi perangkat |
| maintenance.js | Informasi dan pencatatan Maintenance serta QR Scanner |
| hardware.js | Integrasi Hardware Scanner |
| guide.js | Panduan penggunaan aplikasi |
| ink.js | Perhitungan dan ekspor kebutuhan tinta |
| log.ps1 | Skrip Hardware Scanner Windows |
| log.sh | Skrip Hardware Scanner Linux |
| icons/app-icon.svg | Ikon aplikasi |
| icons/ui.svg | Kumpulan ikon antarmuka |

## 12. Aturan Perubahan Kode

1. Periksa hubungan file sebelum mengubah fungsi.
2. Jangan mengubah `api.js` jika perubahan hanya menyangkut tampilan satu modul.
3. Perubahan standar evaluasi dilakukan di `eval-standard.js` jika hanya aturan yang berubah.
4. Perubahan sistem ikon diperiksa di `icons.js` dan aset `icons/`.
5. Perubahan tampilan menggunakan CSS yang sudah tersedia.
6. Jangan membuat file CSS baru jika kebutuhan dapat dipenuhi oleh stylesheet yang ada.
7. Perubahan `sw.js` harus memperhatikan versi cache dan pembaruan PWA.
8. Jangan menghapus fungsi bersama sebelum memastikan tidak digunakan file lain.
9. Perubahan generator QR inventaris diperiksa pada `inventory.js` dan `inventory-qr.js`.
10. Perubahan QR Scanner diperiksa pada `maintenance.js` dan library `html5-qrcode`.
11. Perubahan Hardware Scanner diperiksa pada `hardware.js` serta skrip lokal yang terkait.
12. Perubahan pengajuan tinta diperiksa pada `ink.js`.
13. Pertahankan fungsi modul lain yang tidak berkaitan dengan perubahan.

## 13. Batas Dokumentasi

Dokumen ini menjelaskan struktur dan hubungan frontend repository `techops-ui`.

Kode Google Apps Script dan Google Sheets berada di luar repository ini sehingga perlu dokumentasi terpisah.

Dokumen ini merupakan peta acuan untuk pemeriksaan dampak perubahan kode, pemeliharaan aplikasi, dan pengembangan fitur berikutnya.
