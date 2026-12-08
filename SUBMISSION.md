# SUBMISSION — Solana Perps & Prediction Markets Hackathon

## Title
**TrueOdds — Binary Prediction Markets on Solana**

## Track
Main track — Solana Perps & Prediction Markets Hackathon (Solana Foundation)
($50,000 prize pool)

## One-line description
Trade YES/NO shares on any real-world question with SOL — markets are created,
traded, resolved and settled fully on-chain by a custom Anchor program on
Solana devnet. No custodian, no mainnet funds, devnet only.

## What we built
A complete prediction-market terminal:

- **Custom Anchor program** (devnet program ID
  `F9r3v7YsLeWJfs4L8ZXXED9Xh59Qiqkf5JwkjYCRxsnX`): `create_market`,
  `buy`, `sell`, `resolve`, `claim`. Dynamic-parimutuel AMM with 1 SOL virtual
  reserves per side — the price of YES is the share of the pool staked on NO,
  so every trade moves the odds. Shares live in Position PDAs (no SPL mints,
  pure lamport accounting).
- **Next.js terminal**: live market list with YES/NO prices, trade panel
  (buy/sell with presets), positions, resolve/claim for creators and winners,
  and a session transaction log linking every action to Solana Explorer.
- **End-to-end on devnet**: 4 markets created, 4 buys, 2 sells, 1 resolve and
  1 claim — all real transactions, all signatures listed in the README.

## Why this could be a real product
Prediction markets are the fastest-growing on-chain consumer category, but
most are custodial or gated. TrueOdds is permissionless at the program level:
anyone can create a market on any question in one transaction, anyone can
trade it, and settlement is enforced by code, not by an operator. The AMM
needs no order book and no market maker, so long-tail questions are viable.
The same program pattern extends to perps (the original plan — blocked only
because Drift's devnet program currently rejects deposits; see
`DRIFT-VERDICT.md` in the repo).

## Links
- **Repository:** https://github.com/kangpenyet3/trueodds _(to be created/pushed — see note)_
- **Live demo:** _(Vercel deploy pending — production build passes; deploy needs Vercel OAuth connect)_
- **Demo video (≤3 min):** https://muse.ai/files/1469145782944183/1510879824254663/nc7t1l853o27bfp1fy4aid5n/trueodds-demo.mp4 (88 s; Muse storage link, expires 10 Dec 2026 10:25 WIB — upload to YouTube unlisted for a permanent link; local file `video/trueodds-demo.mp4`)
- **Program (Solana Explorer, devnet):** https://explorer.solana.com/address/F9r3v7YsLeWJfs4L8ZXXED9Xh59Qiqkf5JwkjYCRxsnX?cluster=devnet

## Devnet transaction proof
Full table with all signatures in `README.md` (section "On-chain proof").
Highlights:

| Step | Signature |
|---|---|
| Program deploy | `2UZvVboqfeh8VL99jB8CExMAAjzJM1m2nrqKDq71tZAibGAFXude6hLXg8Bfe2KpredCCzSm2x4WmcV5zxuJ7XEW` |
| Program upgrade (sell/claim payout fix) | `2RAMCGxbtvekz1umsGbST2ztPmmaQw2xjgFN9YeGsFS15v4J4Gx73GCnwU1MonzGPD3Lz7VmeP9eLiBTBx7gx1oQ` |
| Create market 1 (SOL > $100) | `4LDhGDzP3NuwCAqwRoBu4YPgGFCfGK75yM8vY2puQzPbLdTwyeQhfYoRhnSUyPVc8Bzu4DJsHCmZrdbizJKa8oe9` |
| Buy YES 0.05 SOL, market 1 | `2HKzhytLZ2Cce9PFXfjrsZz7HNeNzfUygCjjVN3HXzyQLpvHegAmZ7XsJj49e7NucPXYDPn3z1kM8b3oik5o8Xzn` |
| Sell YES shares, market 4 | `2pqDq2Df788QGnYuyVG939cVmE7YLEQVnK7ZHm3DSR4A1Nk8yiWT1ehuBkV1V3vuCFqKosJeHL731r9bu2KnQmuc` |
| Resolve market 4 — NO won (SOL $59.32 at end) | `3ay1TEMV6QJrK6tf78aZkQjtKXMgNBkaSErsCmujV3epNQYS5UATXteymbGzewLwfydGY6VfGy2dkZ5R4WYzYm6g` |
| Claim winnings, market 4 — 0.02497037 SOL | `2ANtLEBEhEXMy3AjtGYhkXfbAnF4r9DDhioicPoiPWf73PoVdeqY1VfBD4ZrCo7wKgoFHi4bjP2hB3UJori4KNUV` |

## How to run
```bash
cd app && npm install && npm run dev   # http://localhost:3000, wallet on Devnet
```
Production build: `NEXT_PUBLIC_PROGRAM_ID=F9r3v7YsLeWJfs4L8ZXXED9Xh59Qiqkf5JwkjYCRxsnX npm run build`

## Team
Solo builder — @0xavelin (kangpenyet3@gmail.com). Devnet only; no real funds used.
