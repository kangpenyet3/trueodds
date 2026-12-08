# TrueOdds — Binary Prediction Markets on Solana

> **Solana Perps & Prediction Markets Hackathon** (Solana Foundation) — main track entry.
> Trade YES/NO shares on real-world questions with SOL. Markets are created,
> traded, resolved and settled **fully on-chain** by a custom Anchor program on
> **Solana devnet**. No mainnet funds, no deposits, no KYC — devnet only.

**Live demo:** _(Vercel deploy pending — see Deployment)_
**Demo video:** `video/trueodds-demo.mp4` (88 s, 2.9 MB; slides + Aria TTS voiceover,
all transaction signatures on screen) — upload to YouTube (unlisted) for the
submission link.
**Program ID (devnet):** `F9r3v7YsLeWJfs4L8ZXXED9Xh59Qiqkf5JwkjYCRxsnX`

## What it is

TrueOdds is a prediction-market terminal. Anyone can create a binary market
("Will SOL close above $100 on Dec 15, 2026?"), traders buy YES or NO shares
with SOL, and after the deadline the market creator resolves it. Winners claim
a pro-rata share of the whole pool.

Pricing uses a **dynamic-parimutuel AMM**: each market starts with 1 SOL of
virtual reserves per side. The implied probability is

```
price(YES) = no_reserve / (yes_reserve + no_reserve)
shares    = amount * (yes_reserve + no_reserve) / other_reserve
```

Shares are accounted in Position PDAs — **no SPL mints, pure lamport
accounting**, which keeps the program small and the attack surface minimal.
There are no fees in v1.

## How to run

### App (Next.js)

```bash
cd app
npm install
npm run dev        # http://localhost:3000
# production:
NEXT_PUBLIC_PROGRAM_ID=F9r3v7YsLeWJfs4L8ZXXED9Xh59Qiqkf5JwkjYCRxsnX npm run build
npm start
```

Connect a wallet (Phantom / Solflare) switched to **Devnet**. The UI lists all
on-chain markets, shows live YES/NO prices, your positions, and lets you buy,
sell, resolve (creator, after end) and claim winnings. Every action is a real
devnet transaction — the tx log links to Solana Explorer.

### Program (Anchor / Solana)

```bash
cd program/trueodds
cargo build-sbf
solana program deploy target/deploy/trueodds.so   # --program-id target/deploy/trueodds-keypair.json
```

Requires Rust + Solana CLI. The IDL (`app/idl/trueodds.json`) is hand-written
(no Anchor CLI in the build env) and kept in sync with `programs/trueodds/src/lib.rs`.

## Architecture

```
app/                  Next.js 15 (App Router) + TypeScript + Tailwind
  app/page.tsx        Single-page terminal: markets, prices, trade panel,
                      positions, tx log
  app/providers.tsx   Solana wallet-adapter (Phantom, Solflare), devnet
  lib/program.ts      Program client: PDAs, price math, Explorer links
  idl/trueodds.json   Hand-written Anchor IDL (program interface)

program/trueodds/     Anchor 0.31.1 program (cargo build-sbf, no Anchor CLI)
  programs/trueodds/src/lib.rs
    create_market(seed, question, end_time)  — PDA ["market", creator, seed]
    buy(side, amount)   — mint shares at AMM price, SOL -> market vault
    sell(side, shares)  — burn shares, SOL back at AMM price
    resolve(outcome)    — creator only, after end_time, once
    claim(side)         — winners split the whole pool pro-rata
```

**Design decisions worth noting**

- **Payouts move lamports directly** (`try_borrow_mut_lamports`), not via a
  `system_program::transfer` CPI: the system program rejects a `from`
  account that carries data, and the market vault PDA is program-owned with
  data. This was found and fixed live during devnet testing (see below).
- **Discriminators are explicit in the IDL** and verified against
  `sha256("global:<name>")[:8]` — a single transposed byte in the hand-written
  `buy` discriminator (`eb` → `be`) made the program reject every buy with
  `InstructionFallbackNotFound` until it was caught by comparing the SDK's
  encoded instruction bytes against the hash.
- **No Drift dependency**: the original plan was a Drift perps terminal, but
  Drift's devnet program rejects deposits (`SpotMarketNotFound` for spot
  market 1 in every SDK version tested) and the devnet airdrop is closed.
  Full verdict: [`DRIFT-VERDICT.md`](DRIFT-VERDICT.md). The pivot to a native
  prediction-market program keeps the same wedge — on-chain trading with real
  settlement — on infrastructure we control end-to-end.

## On-chain proof (Solana devnet)

Wallet used for seeding/testing (devnet only, no mainnet value):
`9ALZUeVpNEs8tUyT3Umt4bjAxjUc7tft58E1vLuFCJzU`

Verify any signature at https://explorer.solana.com/tx/<signature>?cluster=devnet

| Step | Signature |
|---|---|
| Program deploy | `2UZvVboqfeh8VL99jB8CExMAAjzJM1m2nrqKDq71tZAibGAFXude6hLXg8Bfe2KpredCCzSm2x4WmcV5zxuJ7XEW` |
| Program upgrade (sell/claim payout fix) | `2RAMCGxbtvekz1umsGbST2ztPmmaQw2xjgFN9YeGsFS15v4J4Gx73GCnwU1MonzGPD3Lz7VmeP9eLiBTBx7gx1oQ` |
| Create market 1 — "Will SOL close above $100 on Dec 15, 2026?" | `4LDhGDzP3NuwCAqwRoBu4YPgGFCfGK75yM8vY2puQzPbLdTwyeQhfYoRhnSUyPVc8Bzu4DJsHCmZrdbizJKa8oe9` |
| Create market 2 — "Will BTC close above $75,000 on Dec 15, 2026?" | `4otUeWDMQH5E1uz3gToZr1HYVeCBcsk52ztWXTN85XwXXKG39dxyHtCUZJfdntFKENxpMtbeYaUACg2Zjy9teU6U` |
| Create market 3 — "Will the hackathon announce winners by Dec 16, 2026?" | `4pddwWj4cEqSCgJpPiKMQfgWXpEHgc7CeowgErAuuZETcinH4GyYUHivHktq5a7gfEnyq4gQYYUZRzb2yE4m1UFu` |
| Create market 4 — "Will SOL be trading above $90 when this market ends?" | `4X1Mpte1RDXkqxcfGEudKFE4Q3tr4Lz1zoQhnoPdUKZmY7beRdbesoBZXA4A9ApDAuVHokMTvSMzar2LeR2GDp3F` |
| Buy YES 0.05 SOL on market 1 | `2HKzhytLZ2Cce9PFXfjrsZz7HNeNzfUygCjjVN3HXzyQLpvHegAmZ7XsJj49e7NucPXYDPn3z1kM8b3oik5o8Xzn` |
| Buy NO 0.03 SOL on market 2 | `LT7BptuxSE7ekaGst1zqRVUGJjVvykEoacAuKqX3VfRTRtCQc9M5SdcAXVBa3gxpqq4B2YVs6xUFvpofcpDbU1G` |
| Buy YES 0.02 SOL on market 4 | `vRY8eiHyFi5iuEWAhageyULu7GzrnLJzqbXymLmUxahawJ46VUwgP8zBiSNZYT8sPDNn3kGVapGfB2DFF6r2WKD` |
| Buy NO 0.02 SOL on market 4 | `ivU1HUC9UqJY973NwBPZxi1CmoVtCLD5wu1tsHTCENwSs5jrTZeEk9ZVeGK2VGL4rh2hjCmA2NsKCmD2sjhqv6m` |
| Sell YES shares on market 4 (1/2 of position) | `UDuavbAGFa3HBKzhuekywB3NcmJGNnjPzsZ1wgFg7k5reiLfvGh9ECUmZVDaKyfpY9Yz36eLfysqFJqvvoY2D4L` |
| Sell YES shares on market 4 (1/2 of remainder) | `2pqDq2Df788QGnYuyVG939cVmE7YLEQVnK7ZHm3DSR4A1Nk8yiWT1ehuBkV1V3vuCFqKosJeHL731r9bu2KnQmuc` |
| Resolve market 4 — NO won (SOL $59.32 at end, below $90) | `3ay1TEMV6QJrK6tf78aZkQjtKXMgNBkaSErsCmujV3epNQYS5UATXteymbGzewLwfydGY6VfGy2dkZ5R4WYzYm6g` |
| Claim winnings on market 4 — 0.02497037 SOL (whole pool, sole NO holder) | `2ANtLEBEhEXMy3AjtGYhkXfbAnF4r9DDhioicPoiPWf73PoVdeqY1VfBD4ZrCo7wKgoFHi4bjP2hB3UJori4KNUV` |

Market 4 state after the two sells: YES price 50.4%, pools YES 0.00497537 SOL /
NO 0.02 SOL, shares YES 0.01 / NO 0.039607843. After resolution (NO won, SOL
$59.32 at end), the sole NO holder claimed the whole pool: 0.02497537 SOL
(0.02497037 net of the 0.000005 SOL tx fee) — the YES holder's 0.01 shares
paid nothing.

## Deployment

The production build passes (`next build`, First Load JS 242 kB). Vercel deploy
was **not completed from this environment**: the Vercel connector is not
connected (OAuth consent required) and the npm registry is unreachable from
this VM, so the Vercel CLI cannot be installed here. To deploy:

```bash
cd app
vercel --prod   # link to project `trueodds`, env NEXT_PUBLIC_PROGRAM_ID=<above>
```

## Limitations & next steps

- Resolution is by market creator (trusted resolver in v1). A v2 would use an
  oracle (e.g. Pyth) or UMA-style optimistic resolution.
- One market = one question; no market creation fee, no trading fee.
- No perps in this build: the Drift devnet blocker (above) forced the pivot.
  The same terminal UI pattern extends naturally to perps once Drift devnet
  deposits work again.

## License

MIT — built for the Solana Perps & Prediction Markets Hackathon, Dec 2026.
