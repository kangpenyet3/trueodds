# Video demo — TrueOdds (≤3 menit)

Voiceover: TTS Aria (avocado_v2:MAI_01). Rekam layar app (live demo) + potongan
terminal untuk bukti tx. Struktur:

## Narasi (target ~2:30)
1. (0:00–0:20) "TrueOdds is a prediction market on Solana. Anyone can create a
   market on any yes-or-no question, trade YES and NO shares with SOL, and
   winners claim the whole pool — all on-chain, no custodian."
2. (0:20–0:50) Tunjukkan daftar market live di devnet + harga YES/NO bergerak.
   "Prices come from a parimutuel AMM inside the program itself — the price of
   YES is the share of the pool staked on NO, so every trade moves the odds."
3. (0:50–1:30) Trade nyata: connect wallet (Phantom, devnet), buy YES 0.05 SOL,
   tunjukkan shares diterima + posisi muncul; sell sebagian, tunjukkan SOL kembali.
4. (1:30–2:10) Market demo yang sudah berakhir: resolve sebagai YES oleh creator,
   claim winnings — tunjukkan signature di Solana Explorer.
5. (2:10–2:30) "Built in one day for the Solana Perps & Prediction Markets
   Hackathon. Devnet only — test SOL, no real money. Code and live demo in the
   description."

## Shot list (screen recording)
- S1: landing — daftar market, harga YES/NO, volume.
- S2: klik market SOL >$100 — panel trade, buy YES 0.05 SOL (wallet approve).
- S3: posisi saya + sell 50%.
- S4: market demo berakhir — resolve YES — claim — Explorer tx.
- S5: terminal — `anchor deploy` output / program account di Explorer (bukti program).

## Build
- Rekam layar: ambil screenshot/playwright? (VM headless — pakai screenshot
  app via browser parent bila perlu; fallback: slides dari screenshot + TTS).
- Audio: /opt/hatch/bin/tts speak (Aria), gabung dengan ffmpeg.
