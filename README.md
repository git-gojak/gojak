# GoJak TechOps

Aplikasi web untuk inventarisasi komputer dan printer serta catatan maintenance.

Situs: https://gojak.pages.dev

## Fitur
- Data komputer dan printer
- Catatan maintenance
- Evaluasi perangkat
- QR perangkat
- Pemindaian hardware (Windows dan Linux)
- Publik hanya bisa melihat (sebagian disensor), input hanya oleh Admin

## Teknologi
- HTML, CSS, JavaScript
- Cloudflare Pages + Functions
- Database Neon dan Neon Auth

## Isi folder
| Lokasi | Isi |
|---|---|
| `index.html` | Halaman utama |
| `css/` | Tampilan |
| `js/` | Logika tiap fitur |
| `functions/` | Backend (API dan login) |
| `icons/` | Ikon |
| `log.ps1`, `log.sh` | Pemindai hardware Windows dan Linux |
| `architecture.md` | Penjelasan teknis |

## Konfigurasi
Atur di Cloudflare Pages, jangan ditulis di kode:
- `DATABASE_URL`
- `NEON_AUTH_BASE_URL`
- `NEON_AUTH_JWKS_URL`
