# PRD — Skor (Padel Tournament Scoring)

> Product Requirements Document · versi 0.1 · 2026-09-30

## 1. Ringkasan

**Skor** adalah web app untuk mengelola turnamen padel sosial (Americano, Mexicano, dst.) dengan skor realtime. Host membuat turnamen, sistem menyusun jadwal otomatis ke beberapa lapangan, pemain menginput skor live dari HP, host menyetujui hasil akhir, dan semua orang melihat leaderboard yang terupdate langsung.

Referensi produk: aplikasi sejenis seperti Padel Up.

## 2. Masalah

- Penyelenggara main bareng/turnamen komunitas masih menyusun jadwal rotasi pasangan secara manual (kertas/spreadsheet) — lambat dan rawan tidak adil.
- Skor dicatat terpisah per lapangan lalu direkap manual; klasemen baru diketahui di akhir.
- Pemain & penonton tidak bisa melihat skor/klasemen secara langsung.

## 3. Target pengguna

| Persona          | Kebutuhan                                                                          |
| ---------------- | ---------------------------------------------------------------------------------- |
| **Host / Admin** | Membuat turnamen cepat, jadwal otomatis, kontrol jalannya ronde, approve skor      |
| **Player**       | Tahu kapan & di lapangan mana main, input skor dengan mudah, lihat posisi klasemen |
| **Viewer**       | Melihat skor live & leaderboard tanpa perlu akun                                   |

## 4. Scope MVP

### 4.1 Akun

- Register/login dengan **email + password** dan **Google account**.
- **Guest mode**: membuat turnamen tanpa login. Akses via link bertoken. Data **dihapus otomatis 7 hari** setelah dibuat.
- User login: turnamen tersimpan permanen dan tampil di dashboard.
- **Ajakan membuat akun** (iterasi pasca-MVP, 2026-10-08). Mode guest tetap tersedia, tetapi tidak ditonjolkan di bagian atas:
  - Landing: bagian **"Free account, more control"** — turnamen tersimpan (guest dihapus setelah 7 hari), kelola dari HP mana pun tanpa admin link, semua turnamen di dashboard. Opsi guest hanya sebagai kalimat kecil di atas tombol _Create tournament_.
  - Langkah _Review_ (guest): peringatan "deleted after 7 days" + tautan **Log in to keep it**; isian form tetap utuh setelah login/daftar (termasuk Google).
  - Layar _Tournament created_ (guest): tip "Next time, log in first and you won't need this link."
  - Prinsip: hanya manfaat yang **sudah ada** yang dipromosikan; fitur yang belum dibuat (statistik pemain, memindahkan turnamen guest ke akun) tidak dijanjikan dan tidak diberi label "Coming soon".

### 4.2 Create Tournament

| Field               | Aturan                                                             |
| ------------------- | ------------------------------------------------------------------ |
| Tournament name     | wajib, 1–100 karakter                                              |
| Tournament date     | wajib                                                              |
| Match type          | MVP: **Americano**, **Mexicano** (individu)                        |
| Number of courts    | wajib, 1–20                                                        |
| Scoring type        | **Rally points** atau **Tennis scoring**                           |
| Points per match    | Rally points: **16 / 21 / 24 / 32** (total points)                 |
|                     | Tennis scoring: **First to X games** atau **Total of X games**     |
| X (games)           | Tombol cepat **4** dan **6**, plus kolom isi bebas **1–12**        |
| Deuce rule (tennis) | **Golden point** atau **Advantage** (berlaku saat skor game 40-40) |
| Players             | Nama individu, minimal 4, unik dalam satu turnamen                 |
| Gender (per pemain) | Opsional: pria / wanita / kosong (lihat 4.16)                      |

### 4.3 Aturan skor

- **Rally points (total points)**: tiap reli = 1 poin. Match selesai saat `skorA + skorB = N`. Untuk N genap, hasil seri dimungkinkan (mis. 12-12).
- **Tennis — First to X games**: match selesai saat salah satu tim mencapai X game. Tidak bisa seri.
- **Tennis — Total of X games**: match selesai saat `gameA + gameB = X`. Untuk X genap, seri dimungkinkan.
- **Dalam satu game** (tennis): 0 → 15 → 30 → 40 → game. Saat 40-40:
  - _Golden point_: poin berikutnya menentukan game.
  - _Advantage_: harus unggul 2 poin.

### 4.4 Jadwal & ronde

- Kapasitas per ronde = `min(courts × 4, floor(players / 4) × 4)`. Sisanya **bye** (istirahat), dirotasi secara adil: pemain yang **paling jarang duduk sejak ia hadir** main lebih dulu (A9). Pemain yang datang telat tidak "dikejar" menyusul jumlah mainnya.
- **Americano**: jadwal di-generate sampai **setiap pemain pernah berpasangan dengan semua pemain lain** (atau sedekat mungkin bila tidak ada jadwal sempurna).
- **Mexicano**: tidak ada jumlah ronde di awal. Host menekan **Start round N** (di bawah ronde terakhir) setelah semua match di ronde berjalan _Approved_; pasangan ditentukan dari klasemen (peringkat 1 & 3 vs 2 & 4 per grup empat).
- **Kontrol host**:
  - **End tournament** kapan saja (selesai lebih awal).
  - **Repeat (home/away)** — Americano: mengulang seluruh jadwal putaran pertama sebagai putaran kedua. Tombolnya ada di kartu **"All N rounds are done"** di bawah ronde terakhir, yang hanya muncul setelah **semua ronde putaran pertama _Approved_** — host tahu turnamen sudah selesai, dan Repeat tidak tertekan terlalu dini. Bila daftar pemain berubah karena _Add_/_Remove_ (4.12), putaran kedua dibuat baru untuk pemain aktif karena cerminan tidak bisa dipakai.
  - **Edit tournament** — ubah info dan pengaturan saat turnamen berjalan (4.14).
  - **Shuffle next rounds** — Americano, kapan saja (4.13).

### 4.5 Input skor

- **Siapa pun pemain terdaftar** bisa menginput skor **semua match** via _Player link_.
- Saat membuka Player link, pemain memilih identitas dari **dropdown "I am …"** (daftar pemain terdaftar). Pilihan disimpan di browser.
- Dua mode input:
  - **Live**: tombol tambah poin per tim + Undo.
  - **Final result only**: langsung ketik skor akhir.
- Semua perubahan skor dicatat (siapa, kapan) — audit log.
- **Final score harus di-approve host.** Host bisa approve, reject, atau edit.

### 4.6 Status match

```
Scheduled → In progress → Submitted → Approved
                              │
                              └→ Rejected (kembali ke In progress) / Edited by host
```

### 4.7 Leaderboard

Sistem penilaian berbasis **poin yang diraih di setiap match** (standar Americano/Mexicano). Tidak ada hitungan menang/kalah/seri — skor 2-2 berarti +2 points won dan +2 points lost.

Kolom: **Rank, Player, Played, Points won, Points lost, Diff** (Diff = won − lost).

Urutan peringkat:

1. **Points won** tertinggi.
   Jika jumlah match yang dimainkan antar pemain **tidak sama** (karena bye atau penggantian pemain), dipakai **Avg points won per match** (= points won ÷ played) agar adil; kolom _Avg_ ditampilkan.
2. **Diff** tertinggi
3. **Points lost** terkecil
4. **Head-to-head** — hasil antar pemain yang sama-sama tied saat berada di tim berlawanan
5. Masih sama → rank bersama

Pemain yang keluar (_withdrawn_) tetap tampil dengan label **Left** dan poinnya tetap dihitung; pemain pengganti dengan label **Sub**; pemain yang ditambahkan setelah turnamen dimulai dengan label **Late**. Rank bersama ditampilkan `3=`.
Hasil _Approved_ bersifat final; hasil yang belum di-approve ditampilkan sebagai **provisional** (visual berbeda).

### 4.8 Realtime

- Beberapa orang bisa input skor bersamaan di lapangan berbeda; semua layar (host, player, viewer) terupdate langsung tanpa refresh.
- Konflik pada match yang sama ditangani dengan versioning (update basi ditolak, layar di-sync ulang).

### 4.9 Link & akses

| Link             | Hak akses                                                                     |
| ---------------- | ----------------------------------------------------------------------------- |
| **Admin link**   | Semua kontrol host + approve skor (untuk guest; user login cukup via session) |
| **Co-host link** | Link admin pribadi untuk satu pemain: hak host + otomatis "I am …" (4.15)     |
| **Player link**  | Pilih identitas + input skor                                                  |
| **Public link**  | Read-only: jadwal, skor live, leaderboard                                     |

### 4.10 Platform

- UI **Bahasa Inggris**, web **mobile-first** (tombol besar, bisa dipakai satu tangan di pinggir lapangan). Detail: [UI_GUIDELINES.md](UI_GUIDELINES.md).
- Share link via tombol Share (WhatsApp, dll.) dan **QR code** untuk Public, Player, Admin dan co-host link (4.15).

### 4.11 Replace player (pengganti pemain)

Untuk pemain yang berhalangan/sakit. **Hanya host** yang bisa melakukan penggantian, dan **hanya untuk match berstatus Scheduled** (belum dimulai). Jika match sudah berjalan lalu pemain cedera, host mengedit skor atau mengakhiri match secara manual.

**Jenis penggantian**

| Jenis                    | Efek                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Temporary**            | Pemain absen untuk **satu ronde**; pengganti mengisi slotnya di match ronde itu. Ronde berikutnya pemain asli kembali sesuai jadwal |
| **Permanent (withdraw)** | Pemain keluar mulai ronde tertentu. Status pemain → _Withdrawn_. Semua slotnya di ronde-ronde berikutnya diambil alih pengganti     |

**Sumber pengganti**

| Sumber         | Keterangan                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------- |
| **New player** | Host mengetik nama baru → ditambahkan ke daftar pemain (otomatis muncul di dropdown "I am …") |
| **Bye player** | Pemain yang sedang bye di ronde tersebut — **hanya untuk Temporary**                          |

| Jenis     | Sumber pengganti yang boleh    |
| --------- | ------------------------------ |
| Temporary | New player **atau** Bye player |
| Permanent | **New player saja**            |

**Aturan**

- **Poin masuk ke pemain pengganti** (punya baris sendiri di leaderboard). Pemain asli tidak mendapat poin untuk match itu.
- **Americano**: pengganti mengambil slot di ronde yang dipilih, lalu **ronde-ronde berikutnya yang belum dimulai disusun ulang** agar bye tetap adil (A9) — **jumlah ronde tetap**, yang berubah hanya urutan main dan bye. Contoh: pemain bye yang ikut menggantikan nanti duduk lebih dulu; pemain yang digantikan main lebih dulu. Host melihat preview dan bisa _Shuffle again_ sebelum _Confirm_ (4.13).
- **Mexicano**: temporary sama seperti Americano (untuk ronde berjalan). Permanent → pemain di-withdraw, pemain baru menggantikan slotnya di ronde berjalan dan ikut di Next round berikutnya.
- Setiap penggantian dicatat (siapa diganti, oleh siapa, ronde, jenis, oleh host siapa).
- Jumlah match pemain jadi tidak sama → leaderboard memakai **Avg points per match** (lihat 4.7).
- Dari halaman Admin, tiap ronde yang belum selesai punya tombol **Change player** yang membuka _Edit players_ untuk ronde itu ("Who can't play in round N?"): hanya pemain yang bermain di ronde itu (yang sedang bye tidak ditampilkan), langsung ke _Misses one round_ dengan ronde sudah terpilih.
- Di UI, replace/add/remove berada dalam satu menu **Edit players** (4.12a).

### 4.12 Add / Remove player (setelah turnamen dimulai)

| Aksi              | Efek                                                                                                                                                                          |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Add player**    | Pemain baru ikut mulai ronde berikutnya yang belum dimulai. Wajar bila jumlah mainnya lebih sedikit. Label leaderboard **Late**                                               |
| **Remove player** | Untuk cedera / tidak jadi datang, **tanpa pengganti**. Pemain keluar dari ronde-ronde yang belum dimulai; poin yang sudah didapat tetap. Label **Left**, hilang dari "I am …" |

- **Americano**: ronde-ronde yang belum dimulai disusun ulang untuk pemain aktif, sehingga **jumlah ronde berubah** — bertambah pada _Add_ (agar pemain baru sempat berpasangan dengan sebanyak mungkin pemain), berkurang pada _Remove_. Lewat preview + _Shuffle again_ + _Confirm_ (4.13).
- **Mexicano**: berlaku di ronde berikutnya yang dibuat dengan _Next round_; tanpa preview.
- _Remove_ ditolak bila pemain masih punya match **belum dimulai** di ronde yang sudah berjalan (atau di ronde Mexicano saat ini): host memilih _Replace_ untuk match itu atau mengisi skornya dulu. Match pemain yang sedang berjalan tetap diselesaikan.
- Minimal **4 pemain aktif** tersisa; maksimal jumlah pemain sama seperti saat create.

### 4.12a Edit players (satu menu)

Replace (4.11) dan Add / Remove (4.12) disatukan di UI menjadi **Edit players**; aturan di server tidak berubah. Host memilih pemain lalu salah satu:

| Pilihan di UI                       | Aksi              |
| ----------------------------------- | ----------------- |
| **+ Add player**                    | Add player        |
| **Misses one round**                | Replace temporary |
| **Leaves the event** → _New player_ | Replace permanent |
| **Leaves the event** → _Nobody_     | Remove player     |

Detail layar: [UI_GUIDELINES 5.10](UI_GUIDELINES.md).

### 4.13 Shuffle & preview jadwal (Americano)

- Setiap perubahan pemain (replace / add / remove) menampilkan **preview** ronde-ronde berikutnya sebelum disimpan, dengan tombol **Shuffle again** (acak ulang, boleh berkali-kali) dan **Confirm**.
- Tombol **Shuffle next rounds** juga tersedia **kapan saja** di Admin (jumlah ronde tetap).
- Yang disusun ulang hanya ronde yang **belum dimulai sama sekali**; match dan skor yang sudah berjalan/selesai tidak berubah.
- Pengacakan tidak melanggar aturan keadilan bye (A9) maupun aturan jumlah ronde.
- Pemain baru melihat hasilnya setelah _Confirm_ (bukan setiap shuffle), dengan notifikasi _Schedule updated_. Bila sebuah match keburu dimulai sebelum _Confirm_, perubahan ditolak dan host diminta melihat preview baru.

### 4.14 Edit tournament

Di Admin → Manage → **Edit tournament** (saat turnamen berjalan):

| Field                      | Aturan                                                                                                                                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nama, tanggal              | Bebas diubah                                                                                                                                                                                                                 |
| Format skor                | Boleh mengubah nilai dalam **jenis yang sama** (rally 21 → 24, tennis 4 → 6 game, mode, aturan deuce). Pindah rally ↔ tennis hanya bila **belum ada skor** sama sekali. Ditolak bila ada match _In progress_ / _Submitted_   |
| Jumlah lapangan            | 1 – `floor(pemain aktif / 4)` (maks. 20). **Americano**: ronde yang belum dimulai disusun ulang (jumlah ronde menyesuaikan) lewat preview + _Shuffle again_ + _Confirm_ (4.13). **Mexicano**: berlaku mulai ronde berikutnya |
| Jenis (Americano/Mexicano) | Tidak bisa diubah                                                                                                                                                                                                            |

- Format skor baru berlaku untuk match yang belum dimulai; skor yang sudah _Approved_ tidak berubah.
- Ronde yang sedang berjalan tetap memakai lapangannya.

### 4.15 Share & co-host

Admin punya bagian **Share** dengan tiga kotak: **Public**, **Player**, **Admin**. Masing-masing membuka halaman berisi penjelasan siapa yang memakainya, URL, **Copy**, **Share**, dan **QR** yang langsung tampil.

- **Admin link** (link admin umum, untuk co-host yang bukan pemain) selalu bisa ditampilkan lagi. Tombol **Reset link** menggantinya — link lama langsung tidak berlaku (bila bocor). Turnamen yang dibuat sebelum fitur ini hanya menyimpan hash link admin, sehingga host perlu menekan _Reset link_ sekali untuk melihatnya.
- **Co-host**: di halaman Admin share ada checklist pemain aktif. Pemain yang dicentang mendapat **link pribadi** (Copy / Share / QR) yang host kirim kepadanya. Membuka link itu di HP pemain:
  - otomatis memilih **"I am <nama>"** — ia tetap pemain dan bisa mengisi skor match-nya;
  - memberi **hak host yang sama** (approve, score, replace, add/remove, shuffle, edit, end, share, mengangkat co-host lain), **kecuali Reset link**, agar host tidak terkunci keluar dari Admin.
- Skor yang diisi co-host diperlakukan sama seperti skor host — termasuk untuk match-nya sendiri (bisa langsung di-approve / di-_Score_).
- Melepas centang langsung mencabut hak co-host; ia tetap pemain biasa. Co-host yang keluar (_Left_) otomatis kehilangan hak co-host.

### 4.16 Gender pemain

Setiap pemain punya nilai gender **opsional**: pria (`m`), wanita (`w`), atau kosong (_not set_). Di layar ditampilkan sebagai **ikon mahkota**: **king** (mahkota runcing) = pria, **queen** (mahkota dengan bola di ujung) = wanita.

- **Create → Players**: tombol mahkota **king** dan **queen** selalu tampil di setiap baris nama. Tap untuk memilih, tap lagi untuk mengosongkan. Di atas daftar ada ringkasan, mis. "6 men · 3 women · 1 not set", dan di bawahnya keterangan arti ikon. Tidak wajib diisi; _Next_ tidak terhalang.
- **Add player** (setelah mulai): pilihan **Man** / **Woman** (ikon + kata) opsional di bawah nama.
- **Edit players → tap pemain**: bagian **Gender** (Man / Woman) di atas "What happens to …?". Perubahan **langsung tersimpan** (tanpa preview / Confirm) karena tidak mengubah jadwal; tap lagi untuk mengosongkan.
- **Leaderboard** dan daftar **Edit players**: mahkota kecil abu-abu di **kiri** nama (kolom tetap, kosong bila belum diisi, sehingga nama tetap sejajar). Kolom ini hanya muncul bila ada pemain yang gendernya diisi. Leaderboard memberi keterangan "Man · Woman · Info only, not a rank" agar mahkota tidak dikira tanda juara.
- Gender **hanya informasi**: tidak memengaruhi pasangan, bye, peringkat, maupun poin. Disiapkan untuk format _Mix Americano_ di masa depan (A18).
- Gender ikut tampil di halaman publik (siapa pun yang memegang public link bisa melihatnya) — keputusan sadar, karena dipakai saat membaca leaderboard.

## 5. Di luar scope MVP (iterasi berikutnya)

- Team Americano, Team Mexicano, Mix Americano, round robin + knockout
- PWA (installable, offline-first)
- Klaim turnamen guest ke akun setelah register
- Tracking server/servis & pindah sisi
- Scoreboard mode layar TV
- Statistik & riwayat pemain lintas turnamen, ranking klub
- Multi-bahasa

## 6. Metrik sukses

- Host bisa membuat turnamen 8 pemain / 2 lapangan dalam **< 2 menit**.
- Update skor tampil di perangkat lain dalam **< 1 detik** (jaringan normal).
- **0** kesalahan perhitungan leaderboard (dijamin oleh unit test engine).

## 7. Keputusan

| #   | Keputusan                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ |
| A1  | ✅ Nilai X tennis scoring: tombol cepat 4 dan 6 + input bebas 1–12                                                                   |
| A2  | ✅ Leaderboard berbasis Points won / Points lost / Diff — tidak ada W/D/L (lihat 4.7)                                                |
| A3  | ✅ Docker Compose untuk **development lokal** dulu; konfigurasi production menyusul                                                  |
| A4  | ❎ Dihapus — set difference tidak dipakai (digantikan sistem 4.7)                                                                    |
| A5  | ✅ Mexicano ronde 1 memakai urutan acak; bye diprioritaskan ke pemain dengan bye paling sedikit                                      |
| A6  | ✅ Match otomatis berstatus _Submitted_ saat kondisi selesai tercapai (live mode)                                                    |
| A7  | ✅ Jika jumlah match antar pemain tidak sama, kriteria 1 leaderboard = **Avg points won per match**                                  |
| A8  | ✅ Temporary: pengganti = new player atau bye player. Permanent: new player saja                                                     |
| A9  | ✅ Bye adil = pemain yang paling jarang duduk **sejak ia hadir** main lebih dulu (Americano & Mexicano)                              |
| A10 | ✅ Replace: jumlah ronde tetap. Add/Remove: jumlah ronde menyesuaikan                                                                |
| A11 | ✅ Perubahan jadwal Americano lewat preview + _Shuffle again_ + _Confirm_; shuffle juga tersedia kapan saja                          |
| A12 | ✅ Tombol skor host di Admin berlabel **Score**; pemain yang keluar berlabel **Left**                                                |
| A13 | ✅ Repeat (dan Start round N untuk Mexicano) ada di bawah ronde terakhir; Repeat muncul setelah semua ronde approved                 |
| A14 | ✅ Edit tournament: nama, tanggal, format skor (jenis sama), lapangan; jenis turnamen tidak bisa diubah                              |
| A15 | ✅ Link admin disimpan terenkripsi + tombol _Reset link_                                                                             |
| A16 | ✅ Co-host = pemain dengan link admin pribadi; hak sama dengan host kecuali _Reset link_; skornya final seperti host                 |
| A17 | ✅ Replace / Add / Remove jadi satu menu **Edit players**, mulai dari daftar pemain; tanpa Rename / Rejoin dulu                      |
| A18 | ✅ Gender pemain opsional (ikon mahkota king / queen), bisa diubah kapan saja, tampil di leaderboard publik; tidak dipakai algoritma |
