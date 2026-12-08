import { AnchorProvider, Program, BN, web3 } from "@coral-xyz/anchor";
import { Connection, PublicKey } from "@solana/web3.js";
import type { Wallet } from "@solana/wallet-adapter-react";
import idl from "@/idl/trueodds.json";

// Deployed program address — set after `anchor deploy` (devnet).
export const PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_PROGRAM_ID || "F9r3v7YsLeWJfs4L8ZXXED9Xh59Qiqkf5JwkjYCRxsnX"
);

export const LAMPORTS = 1_000_000_000;

export type MarketAccount = {
  publicKey: PublicKey;
  creator: PublicKey;
  seed: BN;
  question: string;
  endTime: BN;
  yesReserve: BN;
  noReserve: BN;
  yesPool: BN;
  noPool: BN;
  yesShares: BN;
  noShares: BN;
  resolved: boolean;
  outcome: boolean;
  bump: number;
};

export type PositionAccount = {
  publicKey: PublicKey;
  owner: PublicKey;
  market: PublicKey;
  side: boolean; // false = YES, true = NO
  shares: BN;
  claimed: boolean;
  initialized: boolean;
  bump: number;
};

export function getProgram(connection: Connection, wallet: Wallet): any {
  const provider = new AnchorProvider(connection, wallet as never, {
    commitment: "confirmed",
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new Program(idl as any, provider);
}

export function marketPda(creator: PublicKey, seed: number | bigint): [PublicKey, number] {
  const seedBuf = Buffer.alloc(8);
  seedBuf.writeBigUInt64LE(BigInt(seed));
  return PublicKey.findProgramAddressSync(
    [Buffer.from("market"), creator.toBuffer(), seedBuf],
    PROGRAM_ID
  );
}

export function positionPda(
  market: PublicKey,
  owner: PublicKey,
  side: number
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("position"), market.toBuffer(), owner.toBuffer(), Buffer.from([side])],
    PROGRAM_ID
  );
}

// ---- pricing (mirrors the on-chain parimutuel math) ----

export function yesPrice(m: Pick<MarketAccount, "yesReserve" | "noReserve">): number {
  const y = m.yesReserve.toNumber();
  const n = m.noReserve.toNumber();
  if (y + n === 0) return 0.5;
  return n / (y + n);
}

export function noPrice(m: Pick<MarketAccount, "yesReserve" | "noReserve">): number {
  return 1 - yesPrice(m);
}

/** Shares minted when buying `amountLamports` of `side` (0=YES, 1=NO). */
export function buyShares(
  m: Pick<MarketAccount, "yesReserve" | "noReserve">,
  side: number,
  amountLamports: number
): number {
  const y = m.yesReserve.toNumber();
  const n = m.noReserve.toNumber();
  const other = side === 1 ? y : n;
  const total = y + n;
  if (other === 0) return 0;
  return (amountLamports * total) / other;
}

/** SOL payout when selling `shares` of `side`. */
export function sellPayout(
  m: Pick<MarketAccount, "yesReserve" | "noReserve">,
  side: number,
  shares: number
): number {
  const y = m.yesReserve.toNumber();
  const n = m.noReserve.toNumber();
  const other = side === 1 ? y : n;
  const total = y + n;
  if (total === 0) return 0;
  return (shares * other) / total;
}

/** Claim payout (lamports) for a winning position. */
export function claimPayout(m: MarketAccount, pos: PositionAccount): number {
  const winningShares = pos.side ? m.noShares.toNumber() : m.yesShares.toNumber();
  if (winningShares === 0) return 0;
  const totalPool = m.yesPool.toNumber() + m.noPool.toNumber();
  return (pos.shares.toNumber() * totalPool) / winningShares;
}

export function fmtSol(lamports: number): string {
  return (lamports / LAMPORTS).toFixed(4).replace(/0+$/, "").replace(/\.$/, ".0");
}

export function fmtPrice(p: number): string {
  return `${(p * 100).toFixed(1)}%`;
}

export function timeLeft(endTime: BN): string {
  const s = Math.max(0, endTime.toNumber() - Math.floor(Date.now() / 1000));
  if (s === 0) return "ended";
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h left`;
  if (h > 0) return `${h}h ${m}m left`;
  return `${m}m left`;
}

export const EXPLORER_TX = (sig: string) =>
  `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const EXPLORER_ADDR = (addr: string) =>
  `https://explorer.solana.com/address/${addr}?cluster=devnet`;

export { web3, BN };
