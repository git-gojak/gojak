/* =========================================================
   GOJAK TECHOPS — PANDUAN
   File: js/guide.js

   - 10 label panduan lama dipertahankan persis
   - Ikon diperbarui menggunakan TechOpsIcons
   - Menggunakan CSS yang sudah tersedia
   - Tidak menambahkan library atau file CSS baru
   ========================================================= */

(function () {
  "use strict";

  const root = document.getElementById("guideRoot");

  if (!root) {
    console.warn("Panduan: guideRoot tidak ditemukan.");
    return;
  }

  // =====================================================
  // IKON SVG BAWAAN APLIKASI
  // =====================================================

  function icon(name) {
    return window.TechOpsIcons
      ? window.TechOpsIcons.render(name)
      : "";
  }

  // =====================================================
  // KOMPONEN BAGIAN PANDUAN
  // =====================================================

  function guideItem(number, title, iconName, content) {
    return `
      <details>

        <summary class="maintenance-form-section-title">
          <span>${icon(iconName)}</span>
          <h3>${number}. ${title}</h3>
        </summary>

        <div class="maintenance-form">
          ${content}
        </div>

      </details>
    `;
  }

  // =====================================================
  // KELOMPOK PANDUAN
  // =====================================================

  function guideGroup(title, description, content) {
    return `
      <div class="inventory-page">

        <div class="section-heading">
          <div>
            <h3>${title}</h3>
            <p>${description}</p>
          </div>
        </div>

        <div class="inventory-page">
          ${content}
        </div>

      </div>
    `;
  }

  // =====================================================
  // TAMPILAN UTAMA
  // =====================================================

  root.innerHTML = `

    <div class="inventory-page">

      <!-- =========================================
           10 PANDUAN ASLI
           LABEL DAN ISI LAMA DIPERTAHANKAN
           ========================================= -->

      <div class="dashboard-lower-grid">

        <!-- KOLOM KIRI: PENGGUNA UMUM -->

        ${guideGroup(
          "Panduan Pengguna",
          "Fitur yang dapat digunakan oleh pengguna umum.",
          `

          ${guideItem(1, "Dashboard", "dashboard", `
            <p>
              Dashboard merupakan halaman ringkasan utama
              GoJak TechOps.
            </p>

            <ol>
              <li><strong>Total Komputer:</strong> jumlah inventaris komputer.</li>
              <li><strong>Total Printer:</strong> jumlah inventaris printer.</li>
              <li><strong>Riwayat Maintenance:</strong> aktivitas yang tercatat.</li>
              <li><strong>Kondisi Baik:</strong> ringkasan kondisi perangkat.</li>
            </ol>

          `)}

          ${guideItem(2, "Komputer", "monitor", `
            <p>
              Halaman Komputer menampilkan daftar inventaris
              dan spesifikasi perangkat.
            </p>

            <ol>
              <li>Computer Name, merek, dan model.</li>
              <li>Serial ID dan pengguna.</li>
              <li>Tahun perolehan.</li>
              <li>CPU, RAM, Storage, GPU, dan OS pada detail perangkat.</li>
            </ol>

            <p><strong>Cara menggunakan:</strong></p>

            <ol>
              <li>Buka menu Komputer.</li>
              <li>Gunakan pencarian untuk menemukan perangkat.</li>
              <li>Klik judul kolom untuk mengurutkan data.</li>
              <li>Buka Detail untuk melihat informasi perangkat.</li>
              <li>Gunakan navigasi halaman untuk data berikutnya.</li>
            </ol>

            <p>
              Cara membuat QR untuk komputer dijelaskan di
              Panduan Menu Tambahan nomor 14, Membuat QR
              Komputer dan Printer.
            </p>

          `)}

          ${guideItem(3, "Printer", "printer", `
            <p>
              Halaman Printer digunakan untuk melihat daftar
              dan informasi operasional printer.
            </p>

            <ol>
              <li>Serial Number, unit, merek, dan model.</li>
              <li>Jenis tinta.</li>
              <li>Tanggal FTP.</li>
              <li>Masa Pakai (MP).</li>
            </ol>

            <p><strong>Cara menggunakan:</strong></p>

            <ol>
              <li>Buka menu Printer.</li>
              <li>Cari printer melalui kolom pencarian.</li>
              <li>Gunakan judul kolom untuk mengurutkan data.</li>
              <li>Buka Detail untuk melihat informasi printer.</li>
            </ol>

            <p>
              Cara membuat QR untuk printer dijelaskan di
              Panduan Menu Tambahan nomor 14, Membuat QR
              Komputer dan Printer.
            </p>

          `)}

          ${guideItem(4, "Maintenance", "wrench", `
            <p>
              Halaman Maintenance menampilkan catatan perawatan
              dan perbaikan perangkat.
            </p>

            <ol>
              <li><strong>Perawatan:</strong> kegiatan pemeliharaan perangkat.</li>
              <li><strong>Perbaikan:</strong> kegiatan penanganan kerusakan.</li>
            </ol>

          `)}

          ${guideItem(5, "QR Info", "qr-code", `
            <p>
              untuk mencari informasi dan maintenance.
              Periksa izin kamera.
            </p>

            <ol>
              <li>Tekan tombol QR di navigasi bawah HP.</li>
              <li>Izinkan akses kamera jika diminta.</li>
              <li>Arahkan kamera ke QR perangkat.</li>
              <li>Tunggu sampai perangkat ditemukan.</li>
              <li>Baca informasi perangkat yang ditampilkan.</li>
            </ol>

          `)}

          `
        )}

        <!-- KOLOM KANAN: TEKNISI -->

        ${guideGroup(
          "Panduan Teknisi",
          "Fitur pengelolaan yang memerlukan login.",
          `

          ${guideItem(6, "Login dan Logout", "user-cog", `
            <p><strong>Login:</strong></p>

            <ol>
              <li>Tekan ikon profil di kanan atas.</li>
              <li>Masukkan Email Admin dan Password.</li>
              <li>Tekan Masuk.</li>
              <li>Pastikan status sudah aktif.</li>
            </ol>

            <p><strong>Logout:</strong></p>

            <ol>
              <li>Tekan ikon profil, menu akun akan muncul di bawahnya.</li>
              <li>Pilih Keluar.</li>
              <li>Konfirmasi jika diminta.</li>
            </ol>

            <p>
              Jangan membagikan email dan password kepada pihak
              yang tidak memiliki kewenangan.
            </p>
          `)}

          ${guideItem(7, "Menambah dan Mengubah Data Perangkat", "package", `
            <p>
              Penambahan dan perubahan data komputer maupun printer
              hanya tersedia setelah login.
            </p>

            <p><strong>Menambah:</strong></p>

            <ol>
              <li>Buka menu Komputer atau Printer.</li>
              <li>Tekan Tambah.</li>
              <li>Isi informasi sesuai data sebenarnya.</li>
              <li>Periksa kembali sebelum menyimpan.</li>
            </ol>

            <p><strong>Mengubah:</strong></p>

            <ol>
              <li>Cari perangkat yang ingin diperbarui.</li>
              <li>Tekan Edit.</li>
              <li>Perbarui informasi yang diperlukan.</li>
              <li>Simpan perubahan.</li>
            </ol>

          `)}

          ${guideItem(8, "Mengarsipkan dan Mengaktifkan", "archive-restore", `
            <p>
              Fitur Arsip digunakan untuk menandai perangkat
              yang tidak lagi berada dalam daftar perangkat aktif,
              tanpa menghapus riwayat datanya.
            </p>

            <p><strong>Mengarsipkan:</strong></p>

            <ol>
              <li>Buka inventaris Komputer atau Printer.</li>
              <li>Cari perangkat yang akan diarsipkan.</li>
              <li>Tekan Arsip dan ikuti konfirmasi.</li>
            </ol>

            <p><strong>Mengaktifkan kembali:</strong></p>

            <ol>
              <li>Temukan perangkat berstatus Arsip.</li>
              <li>Tekan Aktifkan.</li>
              <li>Periksa kembali status perangkat.</li>
            </ol>
          `)}

          ${guideItem(9, "Mencatat Maintenance melalui QR", "qr-code", `
            <p>
              Teknisi dapat mencatat maintenance melalui hasil pemindaian QR perangkat.
              Jenis kerusakan pada kegiatan Perbaikan dibedakan menjadi Hardware atau Software.
              Jadwal Perawatan selanjutnya akan otomatis terisi.
            </p>

            <ol>
              <li>Buka QR Scanner.</li>
              <li>Pindai QR perangkat yang ditangani.</li>
              <li>Periksa informasi perangkat.</li>
              <li>Pilih Catat Maintenance.</li>
              <li>Isi tanggal dan jenis kegiatan.</li>
              <li>
                Lengkapi keterangan, kondisi, refill,
                dan penanganan sesuai kebutuhan.
              </li>
              <li>Periksa data, lalu simpan.</li>
            </ol>
          `)}

          ${guideItem(10, "Mengganti Password", "key-round", `
            <p>
              Password dapat diganti melalui menu profil
              setelah berhasil login. Akun baru yang belum
              memiliki password dapat membuat password pertama
              lewat menu yang sama.
            </p>

            <ol>
              <li>Pastikan sudah login.</li>
              <li>Tekan ikon profil, lalu pilih Ganti Password.</li>
              <li>
                Jika akun baru dan belum punya password, pilih
                "Belum punya password? Buat password pertama"
                (kolom Password Lama tidak perlu diisi).
              </li>
              <li>Jika sudah punya password, masukkan Password Lama.</li>
              <li>Masukkan Password Baru, minimal 8 karakter.</li>
              <li>Masukkan kembali Password Baru untuk konfirmasi.</li>
              <li>Tekan Simpan Password.</li>
            </ol>
          `)}

          `
        )}

      </div>

      <!-- =========================================
           4 PANDUAN MENU TAMBAHAN
           ========================================= -->

      ${guideGroup(
        "Panduan Menu Tambahan",
        "Petunjuk penggunaan empat menu tambahan GoJak TechOps.",
        `

        <div class="dashboard-lower-grid">

        ${guideItem(11, "Ekspor Kebutuhan Tinta", "droplet", `
        <p>
          Fitur ini digunakan untuk menghitung kebutuhan tinta
          printer dan menyusun rencana pembelian.
        </p>

        <ol>
          <li>Login sebagai Admin.</li>
          <li>Buka menu Printer.</li>
          <li>Tekan tombol PDF .</li>
          <li>Tunggu dialog proses menyelesaikan perhitungan.</li>
          <li>Periksa hasil dokumen atau unduhan.</li>
        </ol>

      `)}

          ${guideItem(12, "Hardware Scanner", "cpu", `
            <p>
              Hardware Scanner digunakan Admin untuk membaca
              spesifikasi komputer melalui komputer yang dipindai.
            </p>

            <ol>
              <li>Pastikan sudah login sebagai Admin.</li>
              <li>Buka menu Komputer.</li>
              <li>Pilih perangkat yang akan dipindai.</li>
              <li>Jalankan Hardware Scanner pada komputer tersebut.</li>
              <li>Tunggu sampai data spesifikasi terbaca.</li>
              <li>Periksa ringkasan perubahan yang ditemukan.</li>
              <li>Simpan hasil pemindaian setelah data diperiksa.</li>
            </ol>
          `)}

          ${guideItem(13, "Evaluasi Perangkat", "evaluasi", `
            <p>
              Evaluasi Perangkat digunakan untuk melihat analisis
              kondisi dan kelayakan komputer maupun printer.
            </p>

            <ol>
              <li>Buka menu Evaluasi Perangkat.</li>
              <li>Pilih bagian evaluasi Komputer atau Printer.</li>
              <li>Periksa hasil analisis kondisi perangkat.</li>
              <li>Perhatikan perangkat yang memerlukan perhatian khusus.</li>
              <li>Admin dapat melihat riwayat Maintenance pada bagian evaluasi.</li>
            </ol>

          `)}

          ${guideItem(14, "Membuat QR Komputer dan Printer", "qr-code", `
            <p>
              Admin dapat membuat stiker QR untuk satu atau
              beberapa perangkat sekaligus, untuk ditempel dan
              dipindai lewat menu QR Info.
            </p>

            <ol>
              <li>Login sebagai Admin.</li>
              <li>Buka menu Komputer atau Printer.</li>
              <li>
                Centang perangkat yang ingin dibuatkan QR pada
                kotak di setiap baris tabel.
              </li>
              <li>
                Untuk memilih semua perangkat pada halaman itu
                sekaligus, centang kotak pada judul kolom tabel.
              </li>
              <li>Tekan tombol QR.</li>
              <li>Tunggu proses pembuatan selesai.</li>
              <li>
                File PDF berisi stiker QR akan dihasilkan untuk
                diunduh dan dicetak.
              </li>
            </ol>
          `)}

        </div>

        `
      )}

    </div>
  `;

  // =====================================================
  // REFERENSI MODUL
  // =====================================================

  window.TechOpsGuide = {
    render: () => root
  };

})();
