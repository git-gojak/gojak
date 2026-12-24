
(function () {
  "use strict";

  // Seluruh standar evaluasi komputer dan printer diatur dari file ini.
  // eval.js hanya membaca konfigurasi ini dan menjalankan mesin evaluasi.

  window.TechOpsEvalStandard = {
    version: 2,
    pageSize: 10,

    status: {
      labels: {
        suitable: "Layak",
        attention: "Perlu Diperhatikan",
        replacement: "Perlu Diganti"
      },
      order: ["suitable", "attention", "replacement"],
      tie: "worse",
      defaultMissing: "attention"
    },

    computer: {
      weights: {
        age: 1,
        processor: 1,
        ram: 1,
        storage: 1
      },

      age: {
        field: "tahun",
        unit: "tahun",
        bands: [
          {
            max: 8,
            status: "suitable",
            reason: "Usia perangkat masih dalam batas Layak."
          },
          {
            max: 12,
            status: "attention",
            reason: "Usia perangkat perlu diperhatikan."
          },
          {
            status: "replacement",
            reason: "Usia perangkat melewati batas Perlu Diperhatikan."
          }
        ],
        missingStatus: "attention",
        missingReason: "Data usia tidak tersedia atau tidak valid."
      },

      cpu: {
        field: "cpu",
        classMap: {
          "3": "replacement",
          "5": "suitable",
          "7": "suitable",
          "9": "suitable"
        },
        unknownStatus: "attention",
        unknownReason: "Kelas prosesor tidak tersedia atau belum dapat dikenali."
      },

        processor: {
        intelGeneration: [
          {
            max: 5,
            status: "replacement",
            reason: "Prosesor Intel generasi 1 sampai 5 masuk kategori Perlu Diganti."
          },
          {
            max: 7,
            status: "attention",
            reason: "Prosesor Intel generasi 6 sampai 7 masuk kategori Perlu Diperhatikan."
          },
          {
            status: "suitable",
            reason: "Prosesor Intel generasi 8 ke atas masuk kategori Layak."
          }
        ]
      },

      core: {
        field: "core",
        bands: [
          {
            max: 1,
            status: "replacement",
            reason: "Jumlah core berada pada batas Perlu Diganti."
          },
          {
            max: 3,
            status: "attention",
            reason: "Jumlah core perlu diperhatikan."
          },
          {
            status: "suitable",
            reason: "Jumlah core memenuhi standar Layak."
          }
        ],
        missingStatus: "attention",
        missingReason: "Data core tidak tersedia atau tidak valid."
      },

      thread: {
        field: "thread",
        bands: [
          {
            max: 4,
            status: "replacement",
            reason: "Jumlah thread berada pada batas Perlu Diganti."
          },
          {
            max: 11,
            status: "attention",
            reason: "Jumlah thread perlu diperhatikan."
          },
          {
            status: "suitable",
            reason: "Jumlah thread memenuhi standar Layak."
          }
        ],
        missingStatus: "attention",
        missingReason: "Data thread tidak tersedia atau tidak valid."
      },

      ram: {
        field: "ram",

        belowMinimum: {
          maxExclusiveGb: 4,
          status: "replacement",
          reason: "Kapasitas RAM berada di bawah batas minimum."
        },

        types: {
          DDR3: {
            status: "replacement",
            reason: "RAM menggunakan DDR3."
          },

          DDR4: {
            bands: [
              {
                max: 4,
                status: "attention",
                reason: "Kapasitas RAM DDR4 perlu diperhatikan."
              },
              {
                max: 8,
                status: "attention",
                reason: "Kapasitas RAM DDR4 perlu diperhatikan."
              },
              {
                status: "suitable",
                reason: "Kapasitas RAM DDR4 memenuhi standar Layak."
              }
            ]
          },

          DDR5: {
            bands: [
              {
                max: 4,
                status: "attention",
                reason: "Kapasitas RAM DDR5 perlu diperhatikan."
              },
              {
                max: 7,
                status: "attention",
                reason: "Kapasitas RAM DDR5 perlu diperhatikan."
              },
              {
                status: "suitable",
                reason: "Kapasitas RAM DDR5 memenuhi standar Layak."
              }
            ]
          }
        },

        unknownTypeStatus: "attention",
        unknownTypeReason: "Jenis RAM belum dapat dikenali.",
        missingStatus: "attention",
        missingReason: "Data RAM tidak tersedia atau tidak valid."
      },

      storage: {
        field: "storage",

        rules: [
          {
            key: "nvme",
            matches: ["nvme"],
            status: "suitable",
            reason: "Perangkat menggunakan NVMe."
          },
          {
            key: "ssd",
            matches: ["ssd"],
            status: "attention",
            reason: "Perangkat menggunakan SSD."
          },
          {
            key: "hdd",
            matches: ["hdd"],
            status: "replacement",
            reason: "Storage yang tercatat hanya HDD."
          }
        ],

        unknownStatus: "attention",
        unknownReason: "Jenis storage belum tercatat atau belum dikenali."
      },

      specialRule: {
        enabled: true,

        conditions: {
          minAge: 9,
          cpuClass: 3,
          maxCore: 2,
          ramType: "DDR3"
        },

        outcome: "replacement",

        reason: "Platform perangkat tidak layak di-upgrade berdasarkan kombinasi usia, kelas prosesor, core, dan jenis RAM."
      }
    },

    printer: {
      weights: {
        age: 1,
        repairs: 1
      },

      age: {
        field: "ftp",
        unit: "tahun",

        bands: [
          {
            max: 5,
            status: "suitable",
            reason: "Usia printer masih dalam batas Layak."
          },
          {
            max: 8,
            status: "attention",
            reason: "Usia printer perlu diperhatikan."
          },
          {
            status: "replacement",
            reason: "Usia printer melewati batas Perlu Diperhatikan."
          }
        ],

        missingStatus: "attention",
        missingReason: "Tanggal FTP tidak tersedia atau tidak valid."
      },

      repairs: {
        activityField: "kegiatan",
        assetField: "jenis_aset",
        serialField: "serial",

        assetValues: [
          "printer",
          "printers"
        ],

        activityValue: "perbaikan",

        bands: [
          {
            max: 1,
            status: "suitable",
            reason: "Jumlah perbaikan masih dalam batas Layak."
          },
          {
            max: 3,
            status: "attention",
            reason: "Jumlah perbaikan perlu diperhatikan."
          },
          {
            status: "replacement",
            reason: "Jumlah perbaikan melewati batas Perlu Diperhatikan."
          }
        ],

        missingStatus: "attention",
        missingReason: "Riwayat perbaikan belum dapat dihitung."
      }
    }
  };
})();
