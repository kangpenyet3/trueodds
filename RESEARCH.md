# RESEARCH — Solana Perps & Prediction Markets Hackathon

## Identitas program (terverifikasi live)
- **Nama:** Perps and Prediction Markets Hackathon — Solana Foundation
- **Halaman resmi:** https://hackathons.solana.com/hackathons/perps-and-prediction-markets
- **Prize pool:** $50.000 main track (1st $9.900, 2nd $9.000, 3rd $8.500, 4th $8.000, 5th $7.500, 6th $7.100) + $1.000 sponsor bounty PREDICT Spark (total $51.000)
- **Build window:** 1–8 Des 2026
- **Submissions close:** Selasa 8 Des 2026 16:00 ET = 21:00 UTC = **Rabu 9 Des 2026 04:00 WIB**
- **Judging:** sampai 15 Des 2026, winners diumumkan di halaman program
- **Submit di:** hackathons.solana.com
- **Pendaftar:** 1.115 sign-up (per CryptoNews, ~7 Des)

## Status verifikasi (8 Des 2026 ~07:45 WIB, halaman resmi di-fetch live)
- Halaman resmi TIDAK menampilkan pemberitahuan "Registrations Closed" — berlawanan dengan Concordium.
- Cara submit tertulis: "Register, then Submit Project before the deadline. Include at least one link: GitHub, live demo, or video. Edits are allowed until submissions close."
- Eligibility: individu dan tim, satu submission per tim. Proyek baru maupun fitur baru di proyek lama boleh, asal dikerjakan selama hackathon. Komponen open-source boleh bila dinyatakan.
- **✅ LIVE BUTTON CHECK SELESAI 8 Des 08:06–08:07 WIB (browser, read-only):** pendaftaran MASIH BUKA — badge hijau "LIVE", tidak ada teks "Closed" di halaman mana pun. Tombol "Register" (butuh login dulu) dan "Submit project" aktif, tidak disabled. Deadline tampil "Dec 8, 2026 — in about 20 hours" = 9 Des 04:00 WIB. Terdaftar 1.836, submission 404, prize pool $51.000 ($50.000 main track + $1.000 bounty). Form submit hanya tampil setelah sign-in ("Sign in to submit a project"). Tidak ada akun dibuat, tidak ada yang di-submit.

## Judging (main track)
Satu pertanyaan: "could this be a real product that people will actually use?" — user + masalah nyata, demo end-to-end yang jalan, alasan kenapa harus di Solana, kualitas eksekusi. Bila memperluas proyek lama, juri menilai yang dibangun selama hackathon.

## Sponsor bounties
- **PREDICT Spark $1.000** — produk harus memakai pm-AMM sebagai inti (bukan mock). Kriteria terbesar: TRACTION (user, trade, volume, fee nyata on-chain di pm-AMM). **Dilewati:** traction mustahil dibangun dalam ~20 jam.
- **OrbitFlare / Helius free RPC** — infra gratis untuk peserta (klaim via Discord/Telegram). Tidak dipakai; RPC devnet publik cukup.

## Yang dibangun: terminal perps di Drift devnet
- **Kenapa Drift:** SDK TypeScript matang (@drift-labs/sdk), deployment devnet hidup, trading perps nyata on-chain tanpa perlu program custom. Lingkungan VM tidak punya Rust/Anchor/Solana CLI — build program custom butuh install toolchain (~30–45 mnt, berisiko). Drift devnet = jalur tercepat ke demo end-to-end yang nyata.
- **Produk:** terminal trading perps di Drift devnet — data market live, long/short dengan leverage, posisi + PnL live, liquidation risk meter, riwayat trade. Semua di devnet (SOL devnet dari faucet).
- **Fallback (bila Drift devnet tidak jalan dalam ~90 mnt):** install Rust + Solana CLI, bangun program prediction-market native minimal (create market, buy YES/NO, resolve, claim), deploy ke devnet, UI Next.js.
- **Stack:** Next.js (App Router) + TypeScript, @drift-labs/sdk, @solana/web3.js, @solana/wallet-adapter, Tailwind. Devnet only.
- **Repo:** publik di GitHub kangpenyet3 (aturan berdiri 7 Des). gh CLI di VM belum tentu login — coba `gh auth status`; bila tidak login, siapkan kode + instruksi push, repo dibuat via browser parent.
- **Deploy:** Vercel (akun kangpenyet3-9827, team 0xavelin). Coba `vercel --prod`; bila auth gagal, siapkan production build + instruksi, deploy via browser parent.
- **Video demo:** AI video DIBLOKIR permanen (403, jangan coba). Video = screen recording / slides + voiceover TTS (Aria avocado_v2:MAI_01) + ffmpeg. Max ~3 mnt.
- **Bukti on-chain:** signature tx devnet nyata (open/close posisi) dicantumkan di README + submission.

## Timeline (WIB)
- 8 Des ~07:45 — riset selesai, build dimulai
- 8 Des siang–sore — build produk + deploy
- 8 Des malam — video demo + paket submission (repo, README, link)
- 8 Des malam / 9 Des dini hari — parent submit via browser (register + Submit Project)
- **Deadline keras: 9 Des 04:00 WIB**

## Batasan keras
Gratis saja — tanpa deposit, KYC, pembayaran, dana mainnet. Testnet/devnet saja. JANGAN PERNAH menampilkan/meng-log/menyalin seed phrase atau private key.
