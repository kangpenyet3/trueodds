# STEP 1 VERDICT — Drift devnet (8 Des 2026, ~07:50–09:15 WIB)

## What works (verified live)
- Public devnet RPC `https://api.devnet.solana.com` OK (solana-core 4.5.0-rc.1).
- `@drift-labs/sdk@2.156.0` (stable) subscribes fine: **30 perp markets** live
  (SOL-PERP oracle ~$89.52, BTC-PERP $69.000, ETH-PERP $2.113, ...).
- Read-only market data + oracle prices work.

## What is BROKEN (decisive, 3 independent attempts)
- `drift.deposit()` (SOL collateral, spot market 1) fails in simulation:
  `Could not find spot market 1 at programs/drift/src/instructions/user.rs:694`
  `AnchorError: SpotMarketNotFound (6087 / 0x17c7)`.
- Attempt 1: deposit 0.4 SOL into existing sub-account 0 — FAILED (same error).
- Attempt 2: `initializeUserAccountAndDepositCollateral` with fresh sub-account 1
  (market 1, sub 1) — InitializeUser SUCCEEDED, Deposit in same tx FAILED
  with the identical error. So it is NOT a stale user account.
- The instruction the SDK builds is well-formed (verified by dumping
  `getDepositTxnIx`: state, user, userStats, authority, vault, wSOL ATA,
  token program, SOL oracle, spot market 1 `3x85u7SW...` — all accounts exist
  on-chain, spot market account owned by the Drift program).
- `@drift-labs/sdk@2.163.0-beta.13` (latest) cannot even subscribe:
  Borsh `Union.decode` null error in the polling subscriber — the deployed
  devnet program's account layout is NEWER than every published SDK.
- Likely cause: deployed devnet program upgraded past published SDKs
  (possibly related to the Apr 2026 Drift exploit / deposit suspension
  reported in the press); deposit instruction expects state the SDKs
  do not provide. No on-chain trading is possible from this VM today.

## Collateral damage / notes
- RPC `requestAirdrop` is CLOSED on devnet (410 Gone) — faucet.solana.com only.
- wss to api.devnet.solana.com is broken from this VM (TLS errors) — worked
  around with HTTP-polling confirmation in test scripts.
- Burn wallet #1 (9ALZUeVpNEs8tUyT3Umt4bjAxjUc7tft58E1vLuFCJzU, user's own
  devnet-funded test wallet) holds ~3.98 SOL devnet + 0.5 wSOL (wrapped for
  the Drift test) + 5 devnet USDC (4zMMC mint). Devnet only, no mainnet value.
  Used ONLY for the Drift verification attempts and now for the pivot deploy.
- Test keypair file /tmp/drift-check/test-keypair.json was never funded
  (airdrop closed); the AVa1... address is empty and unused.

## DECISION (09:15 WIB): PIVOT to fallback per task instructions
Build a native prediction-market program (Anchor): create market, buy YES/NO,
resolve, claim — deploy to devnet, Next.js UI. Drift path abandoned;
read-only Drift data NOT used (scope discipline: one wedge).
