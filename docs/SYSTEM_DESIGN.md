# System Design — Skor

> versi 0.1 · 2026-09-30

## 1. Data model

```
users ─┬─< accounts            (Better Auth: "credential" = email/password, "google")
       ├─< sessions            (Better Auth, session di database)
       └─< tournaments ──┬─< players
          (owner_id null   ├─< rounds ──┬─< matches ──< score_events
           = guest)        │            └─< round_byes
                           ├─< substitutions
                           └─< access_tokens
verifications                 (Better Auth, token sementara)
```

### 1.1 Tabel

**Tabel auth** mengikuti skema inti Better Auth (nama tabel jamak, kolom snake_case, id uuid):

| Tabel         | Kolom penting                                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| users         | id, name, email (unique), email_verified (bool), image, created_at, updated_at                                                                      |
| accounts      | user_id, provider_id (`credential` / `google`), account_id, password (hash scrypt, hanya credential), token OAuth; unique (provider_id, account_id) |
| sessions      | user_id, token (unique), expires_at (30 hari), ip_address, user_agent                                                                               |
| verifications | identifier, value, expires_at                                                                                                                       |

**tournaments**

| Kolom                  | Tipe                                  | Catatan                                            |
| ---------------------- | ------------------------------------- | -------------------------------------------------- |
| id                     | uuid PK                               |                                                    |
| slug                   | text unique                           | ID pendek untuk URL publik (mis. `k7p2xq`)         |
| owner_id               | uuid FK users null                    | null = guest                                       |
| name                   | text                                  |                                                    |
| date                   | date                                  |                                                    |
| match_type             | enum `americano \| mexicano`          | Team/Mix menyusul                                  |
| courts                 | int                                   | 1–20                                               |
| scoring_type           | enum `rally \| tennis`                |                                                    |
| rally_points           | int null                              | 16/21/24/32, wajib jika rally                      |
| tennis_mode            | enum `first_to \| total_of` null      | wajib jika tennis                                  |
| tennis_games           | int null                              | X, 1–12, wajib jika tennis                         |
| deuce_rule             | enum `golden_point \| advantage` null | wajib jika tennis                                  |
| status                 | enum `draft \| active \| finished`    |                                                    |
| current_leg            | int default 1                         | 2 setelah Repeat (home/away)                       |
| rng_seed               | int                                   | agar jadwal bisa direproduksi                      |
| expires_at             | timestamptz null                      | `created_at + 7 hari` untuk guest; null untuk user |
| created_at, updated_at | timestamptz                           |                                                    |

Constraint `CHECK` memastikan kombinasi kolom scoring konsisten dengan `scoring_type`.

**access_tokens**

| Kolom            | Tipe                   | Catatan                                                                      |
| ---------------- | ---------------------- | ---------------------------------------------------------------------------- |
| id               | uuid PK                |                                                                              |
| tournament_id    | uuid FK cascade        |                                                                              |
| role             | enum `admin \| player` |                                                                              |
| player_id        | uuid FK cascade null   | diisi = link co-host pribadi (role `admin`) untuk pemain itu                 |
| token_hash       | text unique            | SHA-256 dari token (untuk lookup)                                            |
| token_ciphertext | text null              | AES-256-GCM agar link bisa ditampilkan lagi (null = admin lama, perlu reset) |
| created_at       | timestamptz            |                                                                              |

Unik: `(tournament_id, role)` untuk baris tanpa `player_id` (satu link admin umum + satu link player); `player_id` unik untuk link co-host.

**players**

| Kolom                | Tipe                           | Catatan                                                                     |
| -------------------- | ------------------------------ | --------------------------------------------------------------------------- |
| id                   | uuid PK                        |                                                                             |
| tournament_id        | uuid FK cascade                |                                                                             |
| name                 | text                           | unique per turnamen (case-insensitive)                                      |
| position             | int                            | urutan input                                                                |
| status               | enum `active \| withdrawn`     | default `active`                                                            |
| joined_round         | int null                       | null = sejak awal; diisi untuk pengganti baru dan pemain _Add player_       |
| joined_as            | enum `substitute \| late` null | null = sejak awal; `late` = ditambahkan lewat _Add player_ (label **Late**) |
| withdrawn_from_round | int null                       | diisi saat permanent withdraw atau _Remove player_                          |
| gender               | enum `m \| w` null             | opsional, hanya informasi (A18); tidak dibaca scheduling/leaderboard engine |

**rounds**

| Kolom         | Tipe                                  | Catatan              |
| ------------- | ------------------------------------- | -------------------- |
| id            | uuid PK                               |                      |
| tournament_id | uuid FK cascade                       |                      |
| number        | int                                   | unique per turnamen  |
| leg           | int                                   | 1 atau 2 (home/away) |
| status        | enum `pending \| active \| completed` |                      |

**round_byes** — (round_id, player_id) PK.

**matches**

| Kolom                                      | Tipe                                                     | Catatan                                         |
| ------------------------------------------ | -------------------------------------------------------- | ----------------------------------------------- |
| id                                         | uuid PK                                                  |                                                 |
| tournament_id                              | uuid FK cascade                                          | untuk query & NOTIFY cepat                      |
| round_id                                   | uuid FK cascade                                          |                                                 |
| court                                      | int                                                      | 1..courts                                       |
| team_a_p1, team_a_p2, team_b_p1, team_b_p2 | uuid FK players                                          |                                                 |
| score_a, score_b                           | int default 0                                            | rally: poin; tennis: game                       |
| game_a, game_b                             | int default 0                                            | tennis live: poin di game berjalan (0,1,2,3,4…) |
| status                                     | enum `scheduled \| in_progress \| submitted \| approved` |                                                 |
| version                                    | int default 0                                            | optimistic lock                                 |
| approved_at                                | timestamptz null                                         |                                                 |
| updated_at                                 | timestamptz                                              |                                                 |

**substitutions** (riwayat penggantian pemain)

| Kolom              | Tipe                            | Catatan                                |
| ------------------ | ------------------------------- | -------------------------------------- |
| id                 | uuid PK                         |                                        |
| tournament_id      | uuid FK cascade                 |                                        |
| type               | enum `temporary \| permanent`   |                                        |
| from_round         | int                             | ronde mulai berlaku                    |
| out_player_id      | uuid FK players                 | pemain yang diganti                    |
| in_player_id       | uuid FK players                 | pengganti                              |
| source             | enum `new_player \| bye_player` |                                        |
| affected_match_ids | uuid[]                          | match yang slotnya diubah              |
| created_by_user_id | uuid null                       | host login (null jika via admin token) |
| created_at         | timestamptz                     |                                        |

**score_events** (audit log + undo)

| Kolom           | Tipe                                                                             | Catatan                                                            |
| --------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| id              | bigserial PK                                                                     |                                                                    |
| match_id        | uuid FK cascade                                                                  |                                                                    |
| action          | enum `point_a \| point_b \| undo \| set_final \| approve \| reject \| host_edit` |                                                                    |
| actor_role      | enum `host \| player`                                                            |                                                                    |
| actor_player_id | uuid null                                                                        | pemain yang dipilih di "I am …"                                    |
| actor_user_id   | uuid null                                                                        | host yang login                                                    |
| prev_state      | jsonb                                                                            | snapshot `{score_a, score_b, game_a, game_b, status}` sebelum aksi |
| created_at      | timestamptz                                                                      |                                                                    |

Undo = kembalikan `prev_state` dari event `point_*` terakhir yang belum di-undo.

### 1.2 Index penting

- `matches (tournament_id, round_id)`
- `players (tournament_id)`
- `tournaments (owner_id)`, `tournaments (expires_at) WHERE expires_at IS NOT NULL`
- `score_events (match_id, id DESC)`

## 2. State machine

### 2.1 Tournament

```
draft ──start──▶ active ──end──▶ finished
```

- `draft`: pemain masih bisa ditambah/dihapus (dihapus permanen dari database).
- `active`: pemain bisa ditambah (_Add player_) atau dikeluarkan (_Remove player_ → `withdrawn`, poin tetap) — lihat 4.5.
- `start`: validasi ≥ 4 pemain, generate jadwal (Americano: semua ronde; Mexicano: ronde 1).
- `active`: info & pengaturan bisa diubah lewat _Edit tournament_ — lihat 4.6.

### 2.2 Round

```
pending ──▶ active ──(semua match approved)──▶ completed
```

Americano: ronde bisa dimainkan paralel/berurutan; status diturunkan dari status match-nya.

Catatan (Fase 7): status ronde adalah informasi kemajuan. Match di ronde mana pun boleh diskor selama turnamen `active` dan match belum `approved`, sehingga lapangan yang selesai duluan tidak menunggu approval. Saat semua match sebuah ronde `approved`, ronde → `completed` dan ronde `pending` berikutnya → `active`. Mexicano _Next round_ tetap menunggu semua hasil ronde terakhir di-approve.

### 2.3 Match

| Dari        | Aksi                             | Ke                      | Siapa        |
| ----------- | -------------------------------- | ----------------------- | ------------ |
| scheduled   | point / set_final                | in_progress / submitted | player, host |
| in_progress | point (kondisi selesai tercapai) | submitted               | player, host |
| in_progress | set_final (valid)                | submitted               | player, host |
| submitted   | undo                             | in_progress             | player, host |
| submitted   | approve                          | approved                | host         |
| submitted   | reject                           | in_progress             | host         |
| approved    | host_edit                        | approved                | host         |

Match `approved` terkunci untuk player.

## 3. Scoring engine (`src/domain/scoring`)

Fungsi murni, tidak melempar error — kegagalan dikembalikan sebagai `Result` (`src/domain/result.ts`).

```ts
type ScoringConfig =
  | { type: "rally"; totalPoints: 16 | 21 | 24 | 32 }
  | { type: "tennis"; mode: "first_to" | "total_of"; games: number; deuce: "golden_point" | "advantage" };

type MatchScore = { scoreA: number; scoreB: number; gameA: number; gameB: number };
type ScoringError = { code: "MATCH_COMPLETE" | "INVALID_FINAL_SCORE"; message: string };

applyPoint(config, score, team: "A" | "B"): Result<MatchScore, ScoringError>
isComplete(config, score): boolean
statusForScore(config, score): "in_progress" | "submitted"       // A6: auto-submit saat selesai
validateFinal(config, scoreA, scoreB): Result<MatchScore, ScoringError>
formatGamePoint(deuce, { a, b }): { a: string; b: string; phase: "normal" | "deuce" | "advantage" | "golden_point" }
findUndoTarget(events): event | null                           // event yang prev_state-nya dipulihkan
```

Pemetaan error ke API: `MATCH_COMPLETE` → `409 INVALID_STATE`, `INVALID_FINAL_SCORE` → `400 VALIDATION_ERROR`.

### 3.1 Rally

- `applyPoint`: tambah 1 ke tim; `isComplete` saat `scoreA + scoreB === totalPoints`.
- `validateFinal`: `scoreA + scoreB === totalPoints`, keduanya ≥ 0.

### 3.2 Tennis — poin dalam game

`gameA/gameB` menyimpan jumlah poin mentah di game berjalan.

- Tim menang game jika poinnya ≥ 4 **dan**:
  - _golden_point_: poin tim > poin lawan (saat 3-3, poin berikutnya menang).
  - _advantage_: selisih ≥ 2.
- Saat game dimenangkan: `score` tim +1, `gameA = gameB = 0`.
- Deuce dinormalisasi: saat advantage hilang, poin kembali ke 3-3 (nilai tetap kecil, maks 4).
- Tampilan: 0→"0", 1→"15", 2→"30", 3→"40"; 3-3 → "40"/"40" dengan `phase` `deuce` atau `golden_point`; 4-3 → "AD"/"40" (`advantage`).

### 3.3 Tennis — selesai match

- `first_to`: `max(scoreA, scoreB) === games`.
- `total_of`: `scoreA + scoreB === games`.
- `validateFinal`:
  - `first_to`: tepat satu tim = X, tim lain < X.
  - `total_of`: jumlah = X.
  - Semua skor harus bilangan bulat ≥ 0.

### 3.4 Undo

`findUndoTarget` menelusuri `score_events` dari yang terbaru:

- `undo` → lewati satu event yang bisa di-undo berikutnya (mendukung undo berturut-turut).
- Bisa di-undo: `point_a`, `point_b`, `set_final`. `reject` dilewati.
- Batas: `approve` dan `host_edit` — undo tidak pernah menembus hasil yang sudah dikunci host.

## 4. Scheduling engine (`src/domain/scheduling`)

Semua fungsi deterministik dengan input `seed` (PRNG seperti mulberry32).

### 4.1 Kapasitas & bye

```
matches  = min(courts, floor(n / 4))
playing  = matches * 4
byes     = n - playing
```

Pemilihan bye (`selectByes`):

1. **Keadilan (wajib, A9):** pemain dengan **jumlah duduk paling sedikit sejak ia hadir** istirahat lebih dulu. `countSitOuts(history, players)` menghitung, untuk tiap pemain aktif, ronde riwayat sejak `joined_round` (atau ronde 1) di mana ia **tidak main** — bye, maupun digantikan sementara. Akibatnya: pemain bye yang ikut menggantikan (main lebih banyak) duduk lebih dulu; pemain yang digantikan main lebih dulu; pemain telat **tidak** dikejar menyusul jumlah mainnya.
2. **Di antara kandidat yang sama-sama layak** (jumlah duduk sama), dipilih kombinasi dengan **skor preferensi** tertinggi. Semua kombinasi dicoba bila ≤ 256, selebihnya 256 sampel acak.
   - Default (Mexicano): hindari bye berturut-turut.
   - Americano: maksimalkan pasangan yang belum pernah berpartner di antara pemain yang main; bye berturut-turut hanya penalti kecil. (Aturan "hindari bye berturut-turut" yang kaku membuat dua grup bergantian terus dan tidak pernah berpasangan — mis. 8 pemain / 1 lapangan.)

### 4.2 Americano (`generateAmericanoSchedule`)

Tujuan: setiap pasangan pemain pernah menjadi **partner** minimal sekali.

Per ronde:

1. Pilih bye (4.1, dengan skor cakupan).
2. Bentuk tim: **minimum-cost perfect matching** (branch & bound, ada batas langkah) dengan biaya = berapa kali dua pemain sudah berpartner. Berhenti segera bila ketemu matching tanpa partner berulang.
3. Pasangkan tim menjadi match dengan matching yang sama; biaya = jumlah pertemuan sebagai lawan (lawan tersebar).

Jadwal lengkap dibangun berulang dengan seed turunan (`deriveSeed`); dipilih yang: semua pasangan tercakup → ronde paling sedikit → lawan paling tersebar (Σ count²). Jumlah percobaan 2–24, dibatasi total 400 ronde dibangun agar tetap cepat. Berhenti lebih awal bila mencapai batas bawah `ceil(n(n-1) / playing)`.

Hasil terukur (seed 1, ≤ 24 pemain): mayoritas kombinasi tepat di batas bawah (mis. 8/2 → 7 ronde, 12/3 → 11, 16/4 → 15, 8/1 → 14); kasus bye sangat banyak (20–24 pemain di 1–2 lapangan) lebih 1–14 ronde. Semua < 0,5 detik; 40 pemain / 10 lapangan juga < 2 detik.

**Repeat (home/away)** (`repeatAsSecondLeg`): salin ronde leg 1 dengan tim A/B ditukar, nomor ronde dilanjutkan, `leg = 2`. Ditolak bila sudah pernah di-repeat. Service memetakan pengganti permanent ke slot pemain lama dan mengembalikan slot pengganti temporary ke pemain aslinya. Bila hasilnya tidak memuat tepat pemain aktif (karena _Add_/_Remove player_), leg 2 dibuat baru dengan `replanAmericano` (mode _cover_, riwayat leg 2 kosong).

### 4.2b Susun ulang ronde (`replanAmericano`, `src/domain/scheduling/replan.ts`)

`generateAmericanoSchedule` adalah kasus khusus fungsi ini (riwayat kosong, mode _cover_).

```ts
replanAmericano({
  history,      // PlannedRound[] — ronde yang dipertahankan (semua ronde < startRound)
  players,      // { id, joinedRound }[] — pemain aktif, urut posisi
  courts, seed,
  startRound,   // nomor ronde pertama yang dibuat
  leg,          // leg ronde-ronde baru
  rounds,       // number (jumlah tetap) | "cover"
}): Result<PlannedRound[], SchedulingError>
```

- Keadilan bye dari `countSitOuts` atas **seluruh** riwayat; cakupan pasangan dan sebaran lawan dari riwayat **leg yang sama**.
- `rounds: number` (replace, shuffle): tepat sebanyak itu; percobaan terbaik = pasangan belum tercakup paling sedikit → lawan paling tersebar.
- `rounds: "cover"` (add, remove, leg 2 baru): sampai semua pasangan pemain aktif dalam leg itu tercakup (atau batas `2 × batas bawah + 4`); bisa 0 ronde bila semuanya sudah tercakup.

**Titik mulai.** Service memilih `startRound` = nomor terkecil `r ≥ minRound` sehingga **semua** ronde ≥ r belum dimulai (semua match `scheduled`). Ronde < r tetap apa adanya dan menjadi riwayat. `minRound`: replace temporary → `fromRound + 1`; replace permanent → `fromRound`; add/remove/shuffle → 1. Selain itu `startRound` tidak pernah lebih kecil dari ronde pertama leg yang sedang berjalan, dan selalu **setelah** ronde terakhir yang punya replace temporary (agar penyusunan ulang tidak membatalkan penggantian itu).

### 4.3 Mexicano (`generateMexicanoFirstRound`, `generateMexicanoRound`)

- **Ronde 1**: urutan acak (seed), dikelompokkan per 4.
- **Ronde berikutnya** (dipicu host, hanya jika semua match ronde berjalan _approved_):
  1. Service menghitung leaderboard dan mengirim `ranking` = pemain **aktif** terurut peringkat.
  2. Pilih bye (4.1, skor default).
  3. Sisa pemain tetap urut peringkat; grup per 4: `[r1, r2, r3, r4]` → **r1 & r3 vs r2 & r4**.
  4. Grup peringkat teratas di Court 1, dst.

### 4.4 Replace player (`src/domain/scheduling/substitute.ts`)

Fungsi murni:

```ts
planSubstitution({
  type: "temporary" | "permanent",
  fromRound,
  outPlayerId,
  substitute: { source: "new_player" | "bye_player", playerId },  // pemain baru dibuat service lebih dulu
  players,  // { id, status }
  matches,  // { id, roundNumber, status, teamA, teamB }
  byes,     // { roundNumber, playerIds }
}): Result<{ matchUpdates; byeUpdates; playerUpdates }, SchedulingError>
```

Aturan:

1. Hanya match **scheduled** yang boleh diubah; match `in_progress/submitted/approved` dilewati.
2. **Temporary**: hanya ronde `fromRound`. Slot `outPlayer` di match ronde itu → `inPlayer`.
3. **Permanent**: semua ronde ≥ `fromRound` yang sudah ada di jadwal. `outPlayer.status → withdrawn`.
4. Sumber pengganti:
   - **Temporary**: new player, atau bye player (harus berstatus bye di ronde `fromRound`; dihapus dari `round_byes` ronde itu).
   - **Permanent**: **new player saja** (ditolak jika `inPlayer` adalah pemain lama).
5. `inPlayer` tidak boleh = `outPlayer`, tidak boleh _withdrawn_, dan tidak boleh muncul dua kali dalam satu ronde.
6. Mexicano: ronde berikutnya di-generate dari pemain `active` saja (pemain baru ikut, pemain withdrawn tidak).
7. **Temporary**: pemain yang diganti harus terjadwal main (bukan bye) di ronde itu dan match-nya masih `scheduled`.
8. **Permanent**: bye milik pemain lama di ronde-ronde berikutnya juga diambil alih pengganti (bentuk jadwal tetap).
9. **Pemain baru sebagai pengganti temporary** ditandai `withdrawn` mulai ronde berikutnya (`withdrawn_from_round = fromRound + 1`) agar tidak ikut di-schedule Mexicano. Di leaderboard ditampilkan sebagai pemain pengganti.

Service menyimpan hasilnya dalam satu transaksi (update slot match, byes, status pemain, baris `substitutions`) lalu `NOTIFY tournament.updated`. Americano: setelah slot diubah, ronde berikutnya yang belum dimulai disusun ulang (4.2b) dengan **jumlah ronde tetap**.

### 4.5 Perubahan jadwal: Add / Remove / Shuffle (`src/server/tournaments/roster-change.ts`)

| Aksi    | Americano                                                                   | Mexicano                                                  |
| ------- | --------------------------------------------------------------------------- | --------------------------------------------------------- |
| Add     | pemain baru `joined_round = startRound`, `joined_as = late`; replan _cover_ | `joined_round = ronde terakhir + 1`; ikut di _Next round_ |
| Remove  | `withdrawn`, `withdrawn_from_round = startRound`; replan _cover_            | `withdrawn` mulai ronde berikutnya                        |
| Shuffle | replan jumlah tetap, seed baru                                              | tidak tersedia                                            |

Validasi: Remove ditolak bila pemain masih punya match `scheduled` di ronde < `startRound` (Americano) atau di ronde mana pun (Mexicano) — host memakai replace temporary atau mengisi skor dulu. Minimal 4 pemain aktif tersisa; maksimal `MAX_PLAYERS`.

**Preview → Shuffle → Confirm.** Setiap aksi (termasuk replace di Americano) punya endpoint `preview` yang tidak menulis apa pun dan mengembalikan `{ seed, planHash, rounds }` — `seed` acak bila tidak dikirim (_Shuffle again_ = preview tanpa seed). `planHash` = SHA-256 dari rencana (nomor ronde, nama pemain per slot dan bye). _Confirm_ mengirim `seed` + `planHash`; server menghitung ulang rencana dari state terbaru dengan seed itu dan menolak (`CONFLICT`, "The schedule changed — check the new preview.") bila hash berbeda — misalnya ada match yang keburu dimulai. Jadi yang disimpan selalu sama dengan yang dilihat host.

**Penyimpanan.** Dalam satu transaksi dengan tournament `FOR UPDATE`: match ronde ≥ `startRound` dikunci `FOR UPDATE` dan dihapus (`status = 'scheduled'` saja; jumlah baris dicek), ronde-ronde itu dihapus, rencana baru disimpan (`saveRounds`), ronde `active` dipertahankan atau ronde `pending` terkecil diaktifkan, lalu `NOTIFY tournament.updated` dengan `reason: "schedule"`. Match `scheduled` tidak pernah punya `score_events`, jadi tidak ada riwayat skor yang hilang.

### 4.6 Edit tournament (`src/server/tournaments/settings.ts`)

Satu transaksi dengan tournament `FOR UPDATE` (`lockRunningTournament`), status harus `active`:

- **Nama, tanggal**: divalidasi seperti saat create, langsung disimpan.
- **Format skor**: ditolak (`INVALID_STATE`) bila ada match `in_progress` / `submitted` — "Finish or approve the matches in play first." Pindah jenis (rally ↔ tennis) ditolak bila ada match yang bukan `scheduled`. Konfigurasi skor dibaca dari tournament saat match dikunci, jadi match berikutnya langsung memakai format baru; skor tersimpan tidak diubah.
- **Lapangan**: `1 ≤ courts ≤ min(20, floor(pemain aktif / 4))`. Americano → setelah `courts` diperbarui, ronde ≥ `replanStartRound` disusun ulang dengan `planUpcoming(…, "cover")` — protokol preview / `seed` / `planHash` / penyimpanan sama dengan 4.5 (endpoint `settings/preview`). Mexicano → hanya disimpan; _Next round_ membaca `courts` terbaru.
- `NOTIFY tournament.updated` (`reason: "schedule"` bila jadwal disusun ulang).

## 5. Leaderboard engine (`src/domain/leaderboard`)

```ts
computeLeaderboard({ players, matches, mode: "final" | "provisional" }): { rows: LeaderboardRow[]; usesAverage: boolean }
```

Input: pemain `{ id, name, status, joinedRound }` + match `{ id, status, teamA, teamB, scoreA, scoreB }`. Output: baris terurut.

Per pemain, dari setiap match yang dia mainkan (skor timnya = `for`, skor lawan = `against`):

| Stat          | Definisi                                                              |
| ------------- | --------------------------------------------------------------------- |
| played        | jumlah match                                                          |
| pointsWon     | Σ `for` (rally: poin; tennis: game)                                   |
| pointsLost    | Σ `against`                                                           |
| diff          | pointsWon − pointsLost                                                |
| avgWon        | pointsWon ÷ played (0 jika played = 0)                                |
| label         | `substitute` (punya `joinedRound`), `withdrawn`, atau `null`          |
| isProvisional | ada kontribusi dari match yang belum di-approve                       |
| rank          | competition ranking (1, 2, 2, 4) + `isSharedRank` untuk tampilan `2=` |

Tidak ada konsep menang/kalah/seri: skor 2-2 → +2 won, +2 lost. Pemain yang belum main tetap tampil dengan nilai 0.

Kriteria pertama:

- Semua pemain yang pernah main punya `played` sama → `pointsWon`.
- Ada perbedaan `played` (bye, pengganti) → `avgWon` (`usesAverage = true`; dibandingkan dengan perkalian silang, bukan pembagian desimal).

Urutan: `pointsWon ↓ / avgWon ↓` → `diff ↓` → `pointsLost ↑` → **head-to-head** → rank bersama (urut nama untuk tampilan).

Catatan perilaku:

- Jika `pointsWon` dan `diff` sama, `pointsLost` pasti sama (diff = won − lost). Kriteria `pointsLost` hanya berpengaruh di mode rata-rata.
- Dengan tepat 4 pemain, head-to-head tidak pernah memecah seri (dua pemain selalu partner atau lawan). Berguna mulai 5 pemain.

Statistik dihitung dari **slot aktual** di match (setelah penggantian), sehingga poin otomatis masuk ke pemain pengganti.

**Head-to-head** (untuk grup yang sama persis di semua kriteria sebelumnya):

- Hanya match di mana pemain yang tied berada di **tim berlawanan** (match sebagai partner diabaikan).
- Bandingkan jumlah match yang dimenangkan (skor tim lebih tinggi) di antara mereka, lalu diff di match tersebut.
- Jika masih sama / tidak pernah berhadapan → **rank bersama** (ditampilkan sama, mis. `3=`).

Mode:

- `final`: hanya match `approved`.
- `provisional`: termasuk `in_progress` dan `submitted`; baris ditandai `isProvisional` jika ada kontribusi dari match non-approved. Match `scheduled` tidak pernah dihitung.

Mexicano: service memakai urutan `rows` (mode `final`, hanya pemain `active`) sebagai `ranking` untuk `generateMexicanoRound`.

## 6. Realtime

### 6.1 Alur

1. Service menulis perubahan dalam transaksi dan memanggil `notifyTournament(tx, event)` (`pg_notify('tournament_events', json)`) **di transaksi yang sama**. Postgres mengirim NOTIFY hanya setelah commit — rollback tidak pernah menghasilkan event.
2. `RealtimeHub` (`src/server/realtime/hub.ts`) memegang **satu koneksi LISTEN per proses** (postgres.js otomatis menyambung ulang) dan membagikan event ke subscriber per `tournamentId`. Disimpan di `globalThis` agar hot reload tidak membuka LISTEN ganda.
3. `GET /api/t/:slug/stream` (publik, seperti leaderboard) → Server-Sent Events. Urutan: `retry: 3000` → subscribe ke hub → `event: ready` (dikirim **setelah** LISTEN aktif, jadi tidak ada perubahan yang terlewat) → event → heartbeat `: ping` tiap 25 detik. Saat klien putus, subscription dilepas.

### 6.2 Event

| Event                | Payload                                                                                                                   | Dikirim oleh                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `match.updated`      | `{ tournamentId, type, match }` — `match` = `MatchView` lengkap (± 400 byte)                                              | Setiap perubahan skor/approval (`saveMatch`)                                                |
| `tournament.updated` | `{ tournamentId, type, reason? }` — `reason: "schedule"` saat jadwal disusun ulang (klien menampilkan _Schedule updated_) | Ronde selesai, start, next round, repeat, end, replace player, tambah/hapus pemain, shuffle |

Payload divalidasi Zod saat diterima (`parseEvent`); payload rusak diabaikan dan dicatat.

### 6.3 Klien

- `useTournamentStream(slug)` → `EventSource`, status `connecting / live / reconnecting / offline`. Setiap `ready` (termasuk koneksi **pertama**) dan saat tab kembali aktif → **resync** (refresh penuh): event selama terputus — atau di antara render server dan tersambungnya SSE — tidak pernah dikirim ulang.
- `LiveUpdates` (halaman pemain & admin): `router.refresh()` dengan debounce 300 ms + indikator ● Live.
- Layar scoring: `match.updated` untuk match ini langsung diterapkan **jika** versinya lebih baru dan tidak ada tap yang sedang dikirim (`receiveRemote`); resync mengambil `GET /api/matches/:id`. Saat offline, tombol skor dikunci dengan pesan jelas.

### 6.4 Konflik

Aksi skor: `POST /api/matches/:id/actions { action, expectedVersion }` → baris match dikunci (`FOR UPDATE`), versi dicek → `409 VERSION_CONFLICT` + `details.match` (state terbaru) bila basi. Dengan realtime, konflik jarang terjadi (HP lain sudah tersinkron), tetapi tetap ditangani bila dua tap benar-benar bersamaan.

## 7. Akses & token

| Peran  | Cara mendapat akses                                                                                                      |
| ------ | ------------------------------------------------------------------------------------------------------------------------ |
| Host   | Session user = `owner_id`, **atau** cookie admin token valid (link admin umum, atau link co-host milik pemain **aktif**) |
| Player | Cookie player token valid + `playerId` pilihan "I am …" (cookie terpisah)                                                |
| Viewer | Siapa pun dengan `slug`                                                                                                  |

Alur link (`src/app/t/[slug]/enter/[role]/route.ts` → `exchangeAccessLink`):

```
/t/{slug}/enter/admin?k={adminToken}     (player: /t/{slug}/enter/player?k=…)
  → validasi bentuk input → cocokkan SHA-256 token + slug + role + belum expired
  → set cookie httpOnly `skor_admin_{slug}` / `skor_player_{slug}` (SameSite=Lax, Secure bila APP_URL https,
    umur = sisa umur turnamen guest, atau 180 hari untuk turnamen milik akun)
  → 303 redirect ke /t/{slug}/admin atau /t/{slug}/play (Referrer-Policy: no-referrer)
  → link tidak valid / expired → halaman 404 "This link is not valid"
```

Guard (`src/server/access/guards.ts`), menerima `{ db, cookies, userId }` agar bisa diuji tanpa Next:

| Guard           | Lolos bila                                                                                       | Gagal                                                      |
| --------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| `requireHost`   | session = owner, atau cookie admin valid                                                         | 401 bila anonim, 403 bila user lain / pemegang link player |
| `requireScorer` | host, atau cookie player valid + cookie `skor_me_{slug}` = UUID pemain **aktif** di turnamen ini | 401 anonim, 403 "Choose who you are first."                |
| `requireViewer` | slug ada dan belum expired                                                                       | 404                                                        |

Cookie identitas divalidasi sebagai UUID sebelum dipakai di query (cookie bisa dimanipulasi).

**Co-host.** Link co-host = token role `admin` dengan `player_id`. `requireHost` mengembalikan `{ role: "host", userId, coHostPlayerId }`; token co-host hanya valid selama pemainnya `active`. Saat link co-host ditukar (`/enter/admin`), server memasang tiga cookie: admin (token co-host), player (player token yang didekripsi) dan identitas `skor_me_{slug}` = pemain itu — jadi bila hak co-host dicabut (baris token dihapus), ia tetap pemain biasa. Aksi co-host dicatat sebagai `actor_role = host` dengan `actor_player_id` = co-host.

**Reset link.** `POST /api/tournaments/:id/admin-link/reset` mengganti token admin umum (hash + ciphertext baru); ditolak (`FORBIDDEN`) untuk co-host. Respons memasang cookie admin baru di perangkat yang me-reset, agar host tidak terkunci. Link co-host tidak ikut berubah.

Token admin umum dan link co-host disimpan **terenkripsi** juga (A15), sehingga bisa ditampilkan lagi di halaman share. Turnamen lama (sebelum migrasi 0005) hanya punya hash token admin: halaman share meminta _Reset link_. Player token juga disimpan **terenkripsi** (`access_tokens.token_ciphertext`, AES-256-GCM, kunci diturunkan dari `AUTH_SECRET`) agar player link bisa ditampilkan ulang di halaman admin (QR, share ulang) tanpa membuat token baru yang memutus akses pemain yang sudah masuk. Bila `AUTH_SECRET` diganti, player link lama tidak bisa ditampilkan lagi (perlu diterbitkan ulang).

## 8. Cleanup guest

Container `cleanup` menjalankan tiap jam:

```sql
DELETE FROM tournaments WHERE expires_at IS NOT NULL AND expires_at < now();
```

Semua data turunan terhapus lewat `ON DELETE CASCADE`.
