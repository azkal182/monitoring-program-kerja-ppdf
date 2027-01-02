# Spesifikasi Pengembangan: RPK, Validasi Bulanan, Pelaporan & Evaluasi Program Kerja

Dokumen ini menjadi acuan resmi pengembangan fitur **Rapat Program Kerja (RPK)**, **Validasi Proker Bulanan**, **Sistem Pelaporan Anti-Formalitas**, dan **Evaluasi Bulanan Terstandar** pada aplikasi Monitoring Program Kerja PPDF.

> **Catatan Ruang Lingkup:**
> - Fokus dokumen ini adalah siklus penuh **Program Kerja (RPK → Validasi Bulanan → Pelaporan → Evaluasi)**.
> - Modul **Tugas** (penugasan di luar proker dengan timeline & progress %) dan **Agenda** (pengingat kegiatan) **tetap terpisah** dan akan dibahas/dikembangkan pada tahap berikutnya setelah fondasi RPK selesai.

---

## 1. Gambaran Besar Siklus Hidup

```mermaid
flowchart LR
    A["1. Konsolidasi Pengurus\n(CONSOLIDATION)"] --> B["2. RPK / Masa Raker\n(PLANNING)"]
    B -->|"Pengesahan RPK\n& Mulai Operasional"| C["3. Operasional & Pelaporan\n(OPERATIONAL)"]
    C --> D["4. Validasi Bulanan\n(Tgl 25–Akhir / Dadakan Awal Bulan)"]
    D -->|"Auto-Lanjut / Penyesuaian"| C
    C --> E["5. Evaluasi Bulanan\n(4 Pilar Standar)"]
    E --> D
```

---

## 2. Modul 1 — RPK (Rapat Program Kerja)

Alur RPK dirancang menyerupai alur **Konsolidasi Kepengurusan** yang berjalan pada status periode `PLANNING` (Masa Raker).

### 2.1 Kategori Program Kerja
Terdapat **4 kategori**:
1. **Harian** (`DAILY`)
2. **Mingguan** (`WEEKLY`)
3. **Bulanan** (`MONTHLY`)
4. **Insidental** (`INCIDENTAL`)

**Aturan Kategori:**
- Sifatnya **fleksibel** — tidak semua divisi wajib memiliki keempat kategori.
- Setiap kabinet/divisi aktif **wajib memiliki minimal 1 program kerja** (di kategori mana saja) sebelum RPK periode dapat disahkan.

### 2.2 Struktur Data Setiap Program Kerja RPK
Setiap usulan program kerja memuat:
1. **Identitas & Perencanaan:**
   - `name`: Nama Program Kerja
   - `category`: `DAILY` | `WEEKLY` | `MONTHLY` | `INCIDENTAL`
   - `mechanism`: **Mekanisme Pelaksanaan** (langkah kerja / SOP singkat yang nantinya juga bisa dijadikan dasar checklist)
   - `executionSchedule`: **Waktu Pelaksanaan** (hari/tanggal/frekuensi, jam mulai, atau tanggal target)
   - `targetOutcome`: **Target Capaian** (indikator keberhasilan terukur)
2. **Konfigurasi Pelaporan (Diputuskan saat RPK):**
   - `reportingMethod`: `CHECKLIST` | `METRIC` | `PROGRESS` | `DOCUMENTATION`
   - `timingMode`: `SINGLE_CHECKIN` | `START_FINISH_AUTO` | `DEADLINE_TIME` | `DEADLINE_DATE` | `FLEXIBLE`
   - `graceMinutes`: Toleransi keterlambatan (default **5 menit**)
   - `requireLiveCamera`: Boolean — apakah wajib foto langsung dari kamera HP (tanpa galeri)
   - `checklistItems`: Daftar item checklist (khusus metode `CHECKLIST`)
   - `targetMetricValue` & `targetMetricUnit`: Nilai & satuan target (khusus metode `METRIC`, misal `4` `video/bulan` atau `100` `% kamar`)

### 2.3 Alur Pengajuan hingga Pengesahan RPK
1. **Setoran Draf RPK (`KOORDINATOR` / `ADMIN`):**
   - Koordinator menyetorkan draf program kerja divisinya untuk periode aktif (`PLANNING`).
   - Admin dapat mengunci/membuka setoran RPK (`isRpkSubmissionLocked`) saat rapat dimulai.
2. **Pembahasan RPK (`ADMIN` — mendukung Mode Proyektor & Read-Only untuk `KOORDINATOR`):**
   - Status per usulan RPK: `PENDING` → `APPROVED` / `REVISION_NEEDED` / `REJECTED` beserta catatan rapat.
   - Admin dapat langsung menyunting detail metode pelaporan, mode waktu, atau target capaian saat pembahasan.
3. **Pengesahan RPK (`ADMIN`):**
   - Validasi pra-pengesahan:
     - Tidak ada usulan berstatus `PENDING` / `REVISION_NEEDED` yang menggantung (atau diberi peringatan jelas).
     - **Setiap divisi aktif minimal memiliki 1 proker `APPROVED`.**
   - Setelah disahkan, proker `APPROVED` menjadi **Master Program Kerja** periode berjalan dan periode siap masuk ke status `OPERATIONAL`.

---

## 3. Modul 2 — Validasi Program Kerja Bulanan

Bertujuan memastikan seluruh program kerja yang berjalan di tiap bulan tetap **valid dan relevan** terhadap kondisi pondok (ujian, libur, Ramadhan, acara besar, dll.) agar evaluasi bulanan adil.

### 3.1 Aturan Jadwal & Fleksibilitas
1. **Jendela Normal (Tanggal 25 s/d Akhir Bulan):**
   - Sistem otomatis membuka siklus validasi untuk bulan berikutnya (`YYYY-MM`).
   - Koordinator meninjau tiap proker aktif divisinya dan memilih status bulan depan:
     - **`CONTINUE` (Lanjut Normal):** Berjalan sesuai Master RPK.
     - **`ADJUSTED` (Disesuaikan):** Khusus bulan tersebut ada penyesuaian jadwal/jam/target (wajib isi catatan penyesuaian).
     - **`PAUSED` (Libur / Tidak Berjalan Bulan Ini):** Wajib isi alasan (misal *“Minggu ujian akhir”*). Tidak di-generate jadwalnya dan **tidak dihitung gagal** di evaluasi bulan tersebut.
     - **`ADDED_INCIDENTAL` (Tambah Proker Insidental):** Menambahkan proker insidental khusus di bulan tersebut.
2. **Auto-Carryover (Jika Tidak Sempat Rapat):**
   - Jika sampai pergantian bulan tidak ada rapat atau divisi belum melakukan validasi, seluruh proker aktif **otomatis berlanjut** di bulan baru dengan status `AUTO_CONTINUED`. Operasional tidak pernah terblokir.
3. **Rapat Dadakan di Awal Bulan (Buka Penyesuaian Bulan Berjalan):**
   - Admin memiliki tombol **"Buka Validasi / Penyesuaian Bulan Ini"** kapan saja di awal bulan (atau saat rapat dadakan).
   - Perubahan yang disetujui berlaku **maju (*forward-only*) sejak tanggal penyesuaian** sehingga tidak merusak/menghapus riwayat laporan pada tanggal-tanggal sebelumnya di bulan yang sama.

---

## 4. Modul 3 — Sistem Pelaporan Program Kerja

Dirancang ulang agar **ringan diisi di lapangan**, **sulit dimanipulasi**, dan **menghasilkan data evaluasi terukur**.

### 4.1 Akses & Pelapor
- **Prioritas pelapor:** Role **`ANGGOTA`** pada divisi terkait.
- **Role `KOORDINATOR`** divisi terkait juga dapat ikut mengisi/melengkapi laporan.
- Setiap laporan selalu mencatat `reportedById` (identitas pelapor sebenarnya) dan timestamp **waktu server (`Asia/Jakarta`)**.

### 4.2 Empat Metode Pelaporan

| Metode | Kode | Cocok Untuk | Input Utama Pelapor | Bukti Lampiran |
| :--- | :--- | :--- | :--- | :--- |
| **Checklist / Log Rutin** | `CHECKLIST` | Jaga pelayanan, piket harian, pengobrakan rutin, cek server rutin | Centang poin mekanisme + status temuan/kendala | Foto opsional atau wajib Live Camera sesuai RPK |
| **Target Angka (Kuantitatif)** | `METRIC` | Pengobrakan (jumlah pelanggaran/area), pelayanan (jumlah layanan), konten (jumlah video) | Input angka realisasi + keterangan singkat | Opsional (foto/link/dokumen) |
| **Progres / Milestone** | `PROGRESS` | Pembuatan video/media, riset, proyek pengembangan, renovasi | Update progres `%` (`0–100%`) + catatan perkembangan & hambatan | Opsional (link/dokumen/foto) |
| **Dokumentasi / Berita Acara** | `DOCUMENTATION` | Kegiatan insidental, rapat, pelatihan, distribusi logistik | Ringkasan hasil, jumlah peserta (opsional), catatan evaluasi | Wajib foto/dokumen/link |

> **Lapisan Evaluasi Seragam (Wajib di Semua Metode):**
> Setiap laporan tetap menghasilkan:
> 1. **Status Capaian:** `COMPLETED` (Tercapai), `PARTIAL` (Tercapai Sebagian), `ISSUED` (Terkendala), atau `NOT_EXECUTED` (Tidak Terlaksana).
> 2. **Kendala & Tindak Lanjut:** Wajib diisi jika status bukan `COMPLETED` 100%.

### 4.3 Mode Waktu, Deteksi Telat & Solusi Anti-Lupa

| Mode Waktu | Contoh Proker | Cara Kerja di Lapangan | Cara Hitung Keterlambatan |
| :--- | :--- | :--- | :--- |
| **`SINGLE_CHECKIN`** *(1x Lapor)* | Jaga pelayanan, piket | Pengurus cukup **1x klik Lapor/Hadir** di awal shift (+ foto/checklist jika disyaratkan) → langsung sah/selesai. Catatan kendala bisa ditambahkan belakangan secara opsional. **Tidak perlu klik Selesai.** | `submittedAt` (waktu server) vs `scheduleTime` + toleransi **5 menit** → `ON_TIME` / `ON_TIME_GRACE` / `LATE (X menit)`. |
| **`START_FINISH_AUTO`** *(Mulai + Auto-Save + Auto-Close)* | Pengobrakan multi-area, patroli panjang | 1. Klik **Mulai Sesi** (waktu mulai dikunci).<br>2. Upload foto beberapa area & isi checklist (**auto-save** tiap aksi).<br>3. Klik **Selesai**, atau jika lupa akan di-**Auto-Close** oleh cron. | `startedAt` (waktu klik Mulai) vs `scheduleTime` + toleransi **5 menit**. Durasi kerja (`finishedAt - startedAt`) ikut tercatat. |
| **`DEADLINE_TIME`** *(Batas Jam)* | Rekap harian/mingguan yang 1x kirim | Kirim laporan sebelum jam batas. | `submittedAt` vs jam batas + toleransi **5 menit** → `LATE (X menit)`. |
| **`DEADLINE_DATE`** *(Batas Tanggal Saja)* | Tugas riset, konten, pengumpulan berkas | Tanpa jam; bebas submit kapan saja di tanggal target. | Batas otomatis `23:59` WIB tanggal target. Lewat tanggal → `LATE (X hari)`. |
| **`FLEXIBLE`** *(Insidental)* | Maintenance gangguan, agenda mendadak | Diisi saat kejadian/kegiatan berlangsung. | Tidak dihitung telat jadwal. |

#### Detail Aturan Auto-Close Pintar (`START_FINISH_AUTO`)
- Menjelang akhir batas sesi (misal 15 menit sebelum tutup), sistem mengirim pengingat (Push Notification / Telegram).
- Saat batas sesi habis dan pengurus lupa klik **Selesai**:
  - **Jika sudah ada bukti/checklist/catatan yang tersimpan:** sistem otomatis menutup sesi menjadi `COMPLETED` dengan penanda `isAutoClosed = true`. Data aman dan status ketepatan waktu tetap mengacu pada jam **Mulai**.
  - **Jika masih kosong total (hanya klik Mulai lalu ditinggal):** sistem menandai status **`INCOMPLETE` (Belum Lengkap)** agar tidak bisa disalahgunakan.

#### Detail Aturan Laporan Telat
- Laporan yang sudah melewati batas waktu **tetap bisa diisi** (tidak dikunci mati) agar data pelaksanaan tetap tercatat.
- Sistem otomatis menyimpan:
  - `timelinessStatus`: `ON_TIME` | `ON_TIME_GRACE` | `LATE` | `NOT_APPLICABLE`
  - `lateMinutes`: Integer (jumlah menit telat aktual di atas jadwal)
  - `lateDays`: Integer (khusus `DEADLINE_DATE`)
- Batas akhir pengisian susulan adalah saat **Evaluasi Bulan Terkait ditutup/dikunci** oleh Admin.

### 4.4 Lapisan Anti-Formalitas & Validasi Admin
1. **Kamera Langsung (`requireLiveCamera`):** Di mobile, input foto menggunakan `capture="environment"` agar langsung membuka kamera (mencegah upload foto stok lama dari galeri) + metadata/stempel waktu server.
2. **Spot-Check / Verifikasi Admin:**
   - Status verifikasi laporan: `UNVERIFIED` (default), `VERIFIED` (terverifikasi), `INVALID` (tidak valid / ditolak beserta alasan).
   - Laporan berstatus `INVALID` otomatis **tidak dihitung sebagai keterlaksanaan sah** pada skor Evaluasi Bulanan dan muncul sebagai catatan evaluasi.

---

## 5. Modul 4 — Standar Data Evaluasi Bulanan

Setiap akhir bulan, sistem menyatukan seluruh laporan dari 4 metode berbeda ke dalam **4 Pilar Metrik Evaluasi Standar** (per Divisi dan per Program Kerja):

| Pilar | Metrik Utama | Rumus Dasar |
| :--- | :--- | :--- |
| **1. Keterlaksanaan** | `Execution Rate (%)` | `(Jumlah sesi terlaksana & valid) / (Total sesi jadwal valid bulan tersebut) × 100%` |
| **2. Ketepatan Waktu** | `Punctuality Rate (%)` + Rekap Telat | `(Jumlah laporan ON_TIME + ON_TIME_GRACE) / (Total laporan berjadwal) × 100%`, disertai total kejadian telat & rata-rata menit/hari telat |
| **3. Capaian Target** | `Target Achievement (%)` | • `CHECKLIST`: rata-rata `%` item checklist terpenuhi<br>• `METRIC`: `(Total Realisasi / Target RPK) × 100%` (maks 100% untuk skor gabungan, nilai asli tetap tampil)<br>• `PROGRESS`: progres `%` terbaru di akhir bulan<br>• `DOCUMENTATION`: `100%` jika `COMPLETED`, `50%` jika `PARTIAL`, `0%` jika `NOT_EXECUTED` |
| **4. Kendala & Validitas** | `Issue & Validity Summary` | Jumlah laporan `INVALID`, daftar kendala (`issueNote`) yang muncul, serta status tindak lanjut untuk rapat evaluasi bersama |

**Output Halaman Evaluasi Bulanan (`/dashboard/evaluasi`):**
- Ringkasan perbandingan antar Divisi (tabel & grafik sederhana) untuk ditampilkan saat rapat evaluasi bersama.
- Drill-down per Divisi → per Proker → daftar sesi/kendala.
- Tombol **Tutup Buku Evaluasi Bulan** (mengunci angka laporan bulan tersebut) & **Export PDF Laporan Evaluasi Bulanan**.

---

## 6. Rancangan Perubahan Skema Database (Prisma)

Berikut pemetaan entitas utama yang akan ditambahkan/diperluas di [prisma/schema.prisma](file:///home/azkal/project/nextjs/monitoring-program-kerja-ppdf/prisma/schema.prisma):

### 6.1 Enum Baru / Diperluas
- `ScheduleType`: tambah `INCIDENTAL` (tetap pertahankan `DAILY`, `WEEKLY`, `MONTHLY`, `CUSTOM` untuk kompatibilitas).
- `RpkApprovalStatus`: `PENDING`, `APPROVED`, `REVISION_NEEDED`, `REJECTED`.
- `ReportingMethod`: `CHECKLIST`, `METRIC`, `PROGRESS`, `DOCUMENTATION`.
- `TimingMode`: `SINGLE_CHECKIN`, `START_FINISH_AUTO`, `DEADLINE_TIME`, `DEADLINE_DATE`, `FLEXIBLE`.
- `TimelinessStatus`: `ON_TIME`, `ON_TIME_GRACE`, `LATE`, `NOT_APPLICABLE`.
- `VerificationStatus`: `UNVERIFIED`, `VERIFIED`, `INVALID`.
- `MonthlyOverrideStatus`: `CONTINUE`, `ADJUSTED`, `PAUSED`, `ADDED_INCIDENTAL`, `AUTO_CONTINUED`.

### 6.2 Perluasan Model `Program` (Master RPK)
Menambahkan field:
- `mechanism String?` (Mekanisme pelaksanaan)
- `targetOutcome String?` (Target capaian)
- `reportingMethod ReportingMethod @default(DOCUMENTATION)`
- `timingMode TimingMode @default(DEADLINE_TIME)`
- `graceMinutes Int @default(5)`
- `sessionDurationMinutes Int?` (batas auto-close untuk `START_FINISH_AUTO`, misal 120 menit)
- `requireLiveCamera Boolean @default(false)`
- `checklistItems Json?` (`string[]`)
- `targetMetricValue Float?`
- `targetMetricUnit String?`
- `rpkStatus RpkApprovalStatus @default(PENDING)`
- `rpkReviewNote String?`
- `rpkSubmittedById String?` / `rpkDecidedById String?` / `rpkDecidedAt DateTime?`

### 6.3 Model Baru: Validasi Bulanan
- **`MonthlyValidationCycle`**:
  - `periodId`, `year`, `month` (unique per periode-tahun-bulan)
  - `status`: `OPEN` | `CLOSED` | `REOPENED_MIDMONTH`
  - `openedAt`, `closedAt`, `reopenedAt`, `reopenedReason`
  - `evaluationLockedAt DateTime?` (kunci tutup buku evaluasi bulan tersebut)
- **`MonthlyProgramOverride`**:
  - `cycleId`, `programId` (unique per cycle-program)
  - `status`: `MonthlyOverrideStatus`
  - `overrideScheduleTime String?`, `overrideDays Int[]`, `overrideTargetMetric Float?`
  - `note String?` (alasan libur/penyesuaian)
  - `effectiveFrom DateTime?` (untuk penyesuaian dadakan awal bulan agar berlaku *forward-only*)
  - `approvedById String?`, `approvedAt DateTime?`

### 6.4 Perluasan Model `Session` (Laporan Pelaksanaan)
Menambahkan field:
- `checklistPayload Json?` (`{ label: string; checked: boolean }[]`)
- `metricValue Float?`
- `progressPercent Int?`
- `summaryNote String?` (ringkasan pelaksanaan / berita acara)
- `followUpNote String?` (rencana tindak lanjut jika terkendala)
- `timelinessStatus TimelinessStatus @default(NOT_APPLICABLE)`
- `lateMinutes Int @default(0)`
- `lateDays Int @default(0)`
- `isAutoClosed Boolean @default(false)`
- `autoClosedAt DateTime?`
- `verificationStatus VerificationStatus @default(UNVERIFIED)`
- `verificationNote String?`
- `verifiedById String?`, `verifiedAt DateTime?`

---

## 7. Rencana Implementasi Bertahap

Agar pengerjaan aman, mudah diuji coba di lapangan, dan tidak merusak fitur kepengurusan yang sudah berjalan, implementasi dibagi menjadi **5 Fase**:

| Fase | Fokus Pengerjaan | Hasil yang Bisa Langsung Diuji |
| :--- | :--- | :--- |
| **Fase 1** | **Fondasi Database & Validasi Zod** | Migrasi Prisma untuk RPK, Validasi Bulanan, dan field pelaporan baru (tanpa merusak data lama). |
| **Fase 2** | **Modul RPK (Setoran, Pembahasan, Pengesahan)** | Koordinator bisa setor draf RPK (4 kategori); Admin bisa bahas (termasuk Mode Proyektor), validasi minimal 1 proker/divisi, dan sahkan RPK. |
| **Fase 3** | **Validasi Bulanan & Generator Jadwal** | Jendela validasi tgl 25–akhir bulan, auto-carryover jika tanpa rapat, tombol "Buka Penyesuaian Bulan Ini" untuk rapat dadakan, dan generator jadwal otomatis. |
| **Fase 4** | **Redesign Pelaporan Lapangan + Deteksi Telat + Auto-Close** | Form pelaporan baru untuk Anggota & Koordinator (4 metode, 4 mode waktu, kamera langsung, deteksi telat toleransi 5 menit, auto-save, dan cron auto-close). |
| **Fase 5** | **Dashboard Evaluasi Bulanan, Spot-Check & Export PDF** | Rekap 4 pilar evaluasi seragam lintas divisi, spot-check `VERIFIED/INVALID` oleh Admin, tutup buku bulanan, dan export PDF laporan evaluasi. |
