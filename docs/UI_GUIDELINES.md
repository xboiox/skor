# UI Guidelines — Skor (Mobile-first)

> versi 0.1 · 2026-10-01 · mayoritas pengguna membuka Skor dari **browser HP di pinggir lapangan**

## 1. Konteks pemakaian

| Kondisi                                      | Implikasi desain                                                   |
| -------------------------------------------- | ------------------------------------------------------------------ |
| Satu tangan, sering sambil pegang raket/bola | Aksi utama di **zona jempol** (bawah layar), tombol besar          |
| Outdoor, sinar matahari                      | **Kontras tinggi**, teks tebal, jangan andalkan warna saja         |
| Berkeringat, terburu-buru                    | Target sentuh besar, jarak antar tombol cukup, **Undo** selalu ada |
| Sinyal venue sering lemah                    | UI tetap responsif saat request lambat, status koneksi terlihat    |
| Dilihat dari jarak 1–2 meter                 | Angka skor sangat besar                                            |
| Layar bisa mati saat menunggu                | Layar scoring menahan layar tetap menyala                          |

## 2. Prinsip

1. **Didesain untuk 360–430px dulu**, lalu diperluas ke tablet/desktop (`sm` 640px, `md` 768px, `lg` 1024px).
2. **Satu layar = satu tugas utama.** Tidak ada halaman yang memaksa scroll horizontal (kecuali tabel di dalam container sendiri).
3. **Aksi utama di bawah**: tombol primary _sticky_ di bagian bawah layar, bukan di header.
4. **Feedback instan**: setiap tap memberi respons visual (< 100ms), getar ringan bila didukung.
5. **Tidak ada hover-only**: semua informasi bisa diakses dengan tap.

## 3. Spesifikasi dasar

| Aspek              | Aturan                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| Target sentuh      | min **48×48px**; tombol skor ≥ 40% tinggi layar per tim                                           |
| Jarak antar target | min 8px                                                                                           |
| Font body          | min 16px (mencegah auto-zoom iOS saat fokus input)                                                |
| Angka skor         | 72–120px, `font-variant-numeric: tabular-nums` (lebar angka tetap, tidak "loncat")                |
| Kontras            | min WCAG AA 4.5:1; teks skor & tombol utama target 7:1                                            |
| Safe area          | `env(safe-area-inset-*)` untuk notch & home indicator                                             |
| Viewport           | `width=device-width, initial-scale=1, viewport-fit=cover`; **zoom tidak dikunci** (aksesibilitas) |
| Double-tap zoom    | `touch-action: manipulation` pada tombol skor agar tap cepat tidak memicu zoom                    |
| Tema               | Light & dark mengikuti sistem; tombol toggle manual                                               |
| Input              | `inputmode="numeric"` untuk skor & angka; `autocomplete` pada form auth                           |
| Gerak              | Animasi singkat (≤ 200ms), hormati `prefers-reduced-motion`                                       |

## 4. Navigasi

- **Bottom tab bar** di halaman turnamen (publik/player/admin):
  `Matches` · `Leaderboard` · `Rounds` · (`Admin` jika host)
- Header ringkas: nama turnamen + indikator koneksi realtime (● Live / ○ Reconnecting).
- Tombol back browser harus selalu bekerja dengan wajar (tiap tab = URL sendiri).
- **Tombol "← Back"** di **kanan atas** header (gaya tautan primary tebal, area tap 48px — sama dengan "← Matches" di layar scoring) pada **login dan register**. Tujuan:
  1. halaman Skor sebelumnya — bila ada di tab ini (pelacak `sessionStorage` `skor:nav`, karena `document.referrer` tidak berubah pada navigasi di dalam Next.js);
  2. bila halaman dibuka langsung (mis. dari WhatsApp): tujuan `?next=`;
  3. selain itu Home.

  Sebelum hydration, tombol tetap berupa tautan ke tujuan cadangan, jadi tidak pernah "mati".

## 5. Wireframe layar utama

### 5.1 Scoring (layar paling penting)

Portrait — dua panel tim membagi layar, **tap di mana saja pada panel = +1 poin** tim tersebut.

```
┌─────────────────────────┐
│ ← Court 2 · R3   ● Live │
├─────────────────────────┤
│   Andi / Budi           │
│                         │
│          14             │  ← tap area Team A (+1)
│        (40)             │  ← poin game (tennis)
├─────────────────────────┤
│          10             │  ← tap area Team B (+1)
│        (15)             │
│                         │
│   Citra / Dewi          │
├─────────────────────────┤
│ [ ↶ Undo ]  [ Final… ]  │  ← sticky bawah
└─────────────────────────┘
```

- Landscape: panel kiri/kanan.
- Rally: tampil juga sisa poin (`24 − 14 − 10 = 0 left`).
- Saat target tercapai → layar konfirmasi "Match complete · Submitted for approval".
- **Final…** membuka bottom sheet input skor akhir (dua input numerik besar + tombol Submit).
- Menahan layar tetap menyala (**Screen Wake Lock API**) selama layar scoring terbuka.
- Konflik versi → toast "Score updated by someone else" + skor tersinkron, tanpa kehilangan tap yang valid.

### 5.2 Player — daftar match

```
┌─────────────────────────┐
│ Friday Americano  ● Live│
│ You: Andi ▾             │  ← ganti identitas
├─────────────────────────┤
│ ROUND 3                 │
│ ┌─────────────────────┐ │
│ │ Court 1   IN PROGRESS│ │
│ │ Andi/Budi   14      │ │
│ │ Citra/Dewi  10      │ │
│ └─────────────────────┘ │
│ ┌─────────────────────┐ │
│ │ Court 2   SCHEDULED │ │
│ │ Eka/Fajar  vs Gita/…│ │
│ └─────────────────────┘ │
│ Bye: Hadi               │
├─────────────────────────┤
│ Matches  Board  Rounds  │  ← bottom tab
└─────────────────────────┘
```

- Match yang melibatkan pemain terpilih ditandai/di-pin paling atas (**Your next match**).
- Di bawahnya daftar ronde memakai **tombol ronde** (5.9).
- Tap kartu → layar scoring.

### 5.3 "I am …"

Bottom sheet daftar nama (bukan `<select>` kecil): list besar + kolom pencarian bila > 12 pemain.

### 5.4 Leaderboard

```
┌─────────────────────────┐
│ #  Player   P  Won  Diff│
│ 1  Andi     3   44  +16 │
│ 2  Citra    3   40   +8 │
│ 3= Budi     3   36    0 │
│ 3= Eka      3   36    0 │
│ …                       │
└─────────────────────────┘
```

- Di layar sempit tampil kolom inti: **#, Player, Played, Won, Diff**. Tap baris → detail (Points lost, Avg, riwayat match).
- ≥ 640px: semua kolom tampil.
- Baris provisional: teks lebih pudar + ikon jam; legenda di bawah tabel.
- Pemain terpilih ("You") di-highlight.
- Label kecil di samping nama: **Sub** (pengganti), **Late** (ditambahkan setelah mulai), **Left** (sudah keluar; poin tetap dihitung).
- Gender: mahkota kecil abu-abu (16 px) di **kiri** nama — **king** (runcing) = pria, **queen** (ujung bulat berbola) = wanita; bentuk berbeda, bukan hanya warna. Slot tetap kosong bila belum diisi agar nama sejajar; slot hanya ada bila setidaknya satu pemain punya gender. Screen reader: "man" / "woman". Di bawah tabel: keterangan "Man · Woman · Info only, not a rank" (mahkota bisa dikira tanda juara). Komponen: `src/components/ui/gender.tsx`.

### 5.5 Create tournament

- **Tanggal**: date picker bawaan perangkat (format tampilannya mengikuti bahasa perangkat — mm/dd di laptop English-US, dd/mm di HP berbahasa Indonesia) + tanggal ditulis lengkap di bawahnya, mis. "Saturday, 3 October 2026", agar tidak ada salah tafsir.
- Form **satu kolom**, dibagi langkah: `Details → Format & scoring → Players → Review`.
- Pilihan (match type, scoring type, 16/21/24/32, 4/6) memakai **segmented button / chip besar**, bukan dropdown.
- Input pemain: ketik nama + Enter → chip; tombol **Paste list** (satu nama per baris) untuk input cepat.
- Tiap baris pemain: nomor, nama, dua tombol ikon mahkota (44×44, `aria-label` "Man" / "Woman", `aria-pressed`, grup berlabel "Gender for {nama}") lalu ×. Tap tombol yang aktif lagi = kosongkan. Ringkasan di bawah judul _Players_: "x men · y women · z not set" (bagian _not set_ hilang bila 0). Di bawah daftar: keterangan ikon + "Optional · tap again to clear".
- Tombol **Next / Create** sticky di bawah; **Back** di sebelahnya mundur satu langkah, dan pada langkah 1 keluar dari form.
- **Langkah ada di URL** (`?step=1…3`): tombol back/gesture bawaan HP mundur satu langkah, sama dengan tombol Back. _Next_ dinonaktifkan sampai URL berpindah (ketukan ganda tidak melompati/menggandakan langkah).
- Form create **tidak** memakai ← Back di header (agar tidak ada dua tombol Back): Back di sebelah _Next_ sudah mundur per langkah, dan pada langkah 1 keluar dari form (ke halaman sebelumnya, atau dashboard/home).
- **Isian tidak hilang**: draft disimpan di `sessionStorage` (tab yang sama) dan dipulihkan setelah reload atau setelah kembali dari login — dibaca setelah hydration agar HTML server & klien sama; dihapus setelah turnamen dibuat.
- **Review (guest)**: kotak "You are not signed in: this tournament and its links are deleted after 7 days" + tautan **Log in to keep it →** (`/login?next=/tournaments/new`).
- **Tournament created (guest)**: peringatan "Save your admin link now" + tip "Next time, **log in first** and you won't need this link".

### 5.6 Admin

- Kartu **Needs approval** paling atas dengan tombol `Approve` / `Score` / `Reject` besar per match.
- Bagian **Share** (di atas Manage): tiga kotak sejajar **Public / Player / Admin** → halaman share masing-masing (5.7).
- Kontrol turnamen di bagian **Manage**: grid 2×2 **Edit players** (5.10), **Shuffle next rounds** (Americano, bila ada ronde yang belum dimulai), **Edit tournament**, **End tournament**. Teks tombol yang turun ke dua baris tetap rata tengah.
- **Di bawah ronde terakhir** (All results): Mexicano → tombol utama **Start round N** (nonaktif "Approve all of round N to continue" sampai ronde selesai). Americano → setelah semua ronde _Approved_, kartu **"All N rounds are done."** dengan **Repeat (home/away)** (leg 1) atau ajakan _End tournament_ (leg 2). Konfirmasi di dalam halaman untuk aksi yang tidak bisa dibatalkan (Repeat, End).
- **Edit tournament** (`/admin/edit`): nama, tanggal, format skor, lapangan. Tombol **Save**; bila jumlah lapangan Americano diubah tombolnya menjadi **Preview change** → preview ronde → _Shuffle again_ / _Confirm_ (sama seperti halaman perubahan pemain).
- **All results**: memakai **tombol ronde** (5.9); isi ronde terpilih tampil dalam satu kotak. Tiap match punya tombol **Score** (isi atau koreksi skor oleh host — satu label untuk keduanya). Tiap ronde yang belum selesai punya tautan **Change player** → **Edit players** untuk ronde itu (5.10).
- **Halaman perubahan pemain** (`/admin/players…`, `/admin/shuffle`): satu kolom, tombol utama sticky di bawah. Alurnya **isi → Preview → Shuffle again / Confirm**:
  - Preview Americano menampilkan ronde-ronde berikutnya (kartu per ronde: court, dua tim, _Sitting out_), ringkasan "Rounds left: 6 → 8", dan nama yang terdampak di-highlight.
  - **Shuffle again** (tombol sekunder) mengacak ulang; **Confirm** (tombol utama) menyimpan. Mexicano: tanpa daftar ronde, cukup kalimat "From round N".
  - Bila Confirm ditolak karena jadwal berubah, pesan error + preview baru otomatis dimuat.
- Pemain/viewer melihat toast singkat **Schedule updated** (`role="status"`) saat jadwal disusun ulang.

### 5.7 Share links

- Tombol **Share** memakai **Web Share API** (langsung ke WhatsApp dll.), fallback ke _Copy link_.
- Halaman share (`/admin/share/public|player|admin`): judul, penjelasan siapa yang memakai link itu, URL (read-only, select on focus), **Copy** / **Share**, lalu **QR** yang langsung tampil (cukup besar untuk di-scan dari HP lain).
- **Admin**: setelah link admin umum ada tombol sekunder **Reset link** (konfirmasi di halaman: "The old admin link stops working."); disembunyikan untuk co-host. Lalu daftar **Co-hosts**: checklist pemain aktif (checkbox besar, min. 48 px). Pemain yang dicentang menampilkan link pribadinya dengan Copy / Share / **Show QR**.

### 5.8 Landing

```
┌─────────────────────────┐
│ Skor.            Log in │
├─────────────────────────┤
│ [Americano · Mexicano]  │
│ Padel tournaments,      │
│ scored live.            │
│ Create a tournament in  │  ← tanpa "No account needed"
│ under two minutes.      │
│ ┌ Auto schedule ──────┐ │
│ │ …byes included. Swap│ │
│ │ in a substitute…    │ │
│ └─────────────────────┘ │
│ ┌ Live scores ────────┐ │
│ ┌ Live leaderboard ───┐ │
│ ┏ Free account, more ┓ │  ← bingkai primary
│ ┃ ✓ Tournaments saved ┃ │
│ ┃ ✓ Any phone         ┃ │
│ ┃ ✓ One dashboard     ┃ │
│ ┃ [Create free account]┃ │  ← tombol sekunder
│ ┗━━━━━━━━━━━━━━━━━━━━━┛ │
├─────────────────────────┤
│ Or just create a tourna-│  ← footer sticky, latar solid
│ ment as a guest — …     │
│ [  Create tournament  ] │  ← tombol utama
└─────────────────────────┘
```

- Tombol utama tetap **Create tournament**; akun ditawarkan, bukan dipaksakan.
- Halaman membaca **session** (dirender per request): user yang login melihat **My tournaments** di kanan atas, dan bagian "Free account" serta kalimat opsi guest **disembunyikan** — menekan logo dari dashboard tidak lagi terlihat seperti logout.
- Footer sticky memakai latar **solid** (bukan transparan) agar teks di belakangnya tidak tembus.

### 5.9 Tombol ronde (Rounds tab, Play view, All results admin)

Ronde tidak lagi ditampilkan berurutan ke bawah: semua ronde jadi **deretan tombol nomor**, dan hanya isi ronde yang dipilih yang tampil di bawahnya — halaman tidak memanjang seiring bertambahnya ronde.

```
┌─────────────────────────┐
│ [✓1] [✓2] [✓3] [4•] [5] [6] │  ← 6 per baris, tinggi 48px
│ [ 7] [ 8] …             │
│ ✓ Finished  ● Needs a score  ◷ Awaiting approval  _4_ You play │
│ Round 4 · now           │
│ ┌ Court 1 · Live ──────┐│  ← belum Final: kartu besar
│ │ Andi / Budi      9   ││
│ │ Citra / Dewi     6   ││
│ └──────────────────────┘│
│ Ct 2 Eka/Fajar 14–10 Gita/Hadi │  ← Final: baris ringkas
│ Sitting out: Indra      │
└─────────────────────────┘
```

- **Grid 6 kolom**, tombol min. 48px, jarak 8px; ronde lebih banyak turun ke baris berikutnya (tanpa scroll horizontal).
- **Tanda pada tombol** (tidak bergantung warna saja):
  - ronde selesai → ikon ✓ di samping angka;
  - ronde berjalan → bingkai tebal; **titik hijau-bola** di pojok bila masih ada match yang belum punya skor final (_Not started_ atau _Live_); **ikon jam** bila semua sudah diskor tetapi ada yang _Awaiting approval_;
  - ronde belum mulai → bingkai putus-putus, teks redup;
  - ronde yang ada match pemain terpilih → angka bergaris bawah (bukan di admin);
  - tombol terpilih → latar primary.
- Keterangan tanda tampil di bawah deretan tombol.
- **Pilihan awal** = ronde yang sedang berjalan (bila tidak ada: ronde pertama yang belum mulai, lalu ronde terakhir). Selama pengguna belum memilih sendiri, pilihan ikut berpindah saat ronde berikutnya dimulai.
- Tombol memakai `aria-pressed` dan `aria-label` lengkap, mis. "Round 4, now, needs a score, you play".
- Di dalam ronde: match **Final** tampil sebagai **baris ringkas** satu baris (Ct N · tim A · skor · tim B, pemenang tebal), tetap bisa di-tap ke detail match. Match yang belum Final tetap kartu besar. Admin tetap memakai baris dengan tombol **Score**; semua tampilan menyebut pemain yang duduk (_Sitting out_).

### 5.10 Edit players (Replace / Add / Remove jadi satu)

Satu pintu masuk untuk semua perubahan pemain. Host mulai dari **pemain**, bukan dari jenis aksi.

```
Edit players                     Andi
[ + Add player ]                 What happens to Andi?
┌──────────────────────┐         [Misses one round] [Leaves the event]
│ Andi               › │   →       Back after that    Points still count
│ Citra        Sub   › │
│ Joko         Late  › │         (isian sesuai pilihan)
│ Indra        Left    │  ← redup, dicoret, tidak bisa di-tap
└──────────────────────┘         [Back] [ Preview change ]
```

- **Daftar pemain** (`/admin/players`): tombol **+ Add player** di atas, lalu semua pemain urut seperti di create; label **Sub** / **Late** / **Left**. Label mengikuti leaderboard (_Sub_ didahulukan). Pemain yang tidak aktif lagi redup dan tidak bisa di-tap: _Left_ (dicoret; belum ada _Rejoin_) dan pengganti yang hanya main satu ronde (_Sub_).
- **+ Add player** (`/admin/players/new`): nama pemain baru → Preview → Confirm (sama seperti _Add player_ sebelumnya).
- **Tap pemain** (`/admin/players/[playerId]`): judul = nama pemain, lalu "What happens to {nama}?" dua pilihan besar:
  1. **Misses one round** (_Back after that_) = replace temporary: **Which round?** → **Who plays instead?** _New player_ (nama) / _Someone sitting out_ (daftar yang bye di ronde itu).
  2. **Leaves the event** (_Points still count_) menggabungkan replace permanent dan remove: **Who takes their place?**
     - _New player_ (_Takes over their games_): nama + **Starting from round** = replace permanent (jumlah ronde tetap).
     - _Nobody_ (_Reshuffle the rest_) = remove (jumlah ronde menyesuaikan). Bila pemain masih punya match belum dimulai di ronde yang berjalan, pilihan ini nonaktif dengan alasan singkat ("Score or replace their round N match first").
- Lalu **Preview change** → preview yang sama seperti sebelumnya (ringkasan satu kalimat, _Rounds left_, ronde berikutnya dengan nama yang terdampak di-highlight) → _Shuffle again_ / **Confirm** → kembali ke daftar pemain.
- **Change player** di sebuah ronde membuka daftar pemain versi ronde itu: judul "Who can't play in round N?", hanya pemain yang bermain di ronde itu, tanpa _Add player_; tap pemain langsung ke **Misses one round** dengan ronde N terpilih (`/admin/players?round=N`).
- Tiap langkah punya URL sendiri, jadi tombol back HP mundur wajar. URL lama `/admin/replace`, `/admin/add`, `/admin/remove` di-_redirect_ ke URL baru (query `round` ikut).
- **Gender** (A18): di daftar, mahkota abu-abu di kiri nama (slot kosong bila belum diisi); petunjuk "Tap a player to change their games or set their gender." Di halaman pemain, mahkota di kiri judul dan kartu **Gender** paling atas: dua tombol ikon + **Man** / **Woman**, status **Saved** (`role="status"`) setelah tersimpan, teks "Saves straight away. Tap again to clear. Doesn't change the schedule." Di **+ Add player**: "Gender (optional)" Man / Woman di bawah nama, ikut terkirim saat Confirm.
- Tidak ada _Rename_ di versi ini.

## 6. Kondisi jaringan

- Tap skor menampilkan **optimistic update** dengan indikator "saving"; jika gagal → kembali ke nilai server + pesan jelas.
- Banner tipis saat offline/reconnecting; tombol skor dinonaktifkan saat offline agar tidak terjadi skor ganda.
- **Skeleton loading** (`loading.tsx`, komponen `PageSkeleton`: varian list / form / scoring), bukan spinner layar penuh. Muncul seketika saat berpindah halaman karena di-prefetch, meniru tata letak halaman tujuan agar konten tidak melompat, `role="status"` + teks "Loading…" untuk pembaca layar, animasi berhenti bila _reduce motion_.

## 7. Performa (budget)

| Metrik             | Target (HP kelas menengah, 4G) |
| ------------------ | ------------------------------ |
| LCP                | < 2.5 s                        |
| INP                | < 200 ms                       |
| CLS                | < 0.1                          |
| JS halaman scoring | < 150 KB gzip                  |

Gunakan Server Components untuk halaman baca (leaderboard, rounds); client component hanya untuk bagian interaktif.

## 8. Testing tampilan

- Playwright dijalankan dengan viewport **iPhone 13/14 (390×844)** dan **Pixel 7 (412×915)** sebagai default; desktop sebagai tambahan.
- Cek manual di Safari iOS & Chrome Android sebelum rilis.
- Lighthouse mobile ≥ 90 untuk Performance & Accessibility.
