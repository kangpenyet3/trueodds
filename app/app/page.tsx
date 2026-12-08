"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useConnection, useWallet, useAnchorWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { LAMPORTS_PER_SOL, PublicKey, SystemProgram } from "@solana/web3.js";
import { BN } from "@coral-xyz/anchor";
import {
  PROGRAM_ID,
  LAMPORTS,
  MarketAccount,
  PositionAccount,
  getProgram,
  marketPda,
  positionPda,
  yesPrice,
  buyShares,
  sellPayout,
  claimPayout,
  fmtSol,
  fmtPrice,
  timeLeft,
  EXPLORER_TX,
  EXPLORER_ADDR,
} from "@/lib/program";

type TxLog = { sig: string; label: string; at: number };

const REFRESH_MS = 5000;

export default function Home() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const anchorWallet = useAnchorWallet();
  const [markets, setMarkets] = useState<MarketAccount[]>([]);
  const [positions, setPositions] = useState<PositionAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [txLog, setTxLog] = useState<TxLog[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [solBalance, setSolBalance] = useState<number | null>(null);

  // trade panel state
  const [side, setSide] = useState<0 | 1>(0);
  const [amountSol, setAmountSol] = useState("0.05");
  const [sellShares, setSellShares] = useState("");
  // create market state
  const [showCreate, setShowCreate] = useState(false);
  const [question, setQuestion] = useState("");
  const [endDate, setEndDate] = useState("");

  const program = useMemo(
    () => (anchorWallet ? getProgram(connection, anchorWallet as never) : null),
    [connection, anchorWallet]
  );

  const refresh = useCallback(async () => {
    try {
      const p = program ?? getProgram(connection, { publicKey: PublicKey.default } as never);
      const all = (await p.account.market.all()) as unknown as {
        publicKey: PublicKey;
        account: Omit<MarketAccount, "publicKey">;
      }[];
      const ms: MarketAccount[] = all
        .map((a) => ({ publicKey: a.publicKey, ...a.account }))
        .sort((a, b) => b.endTime.toNumber() - a.endTime.toNumber());
      setMarkets(ms);
      if (!selected && ms.length > 0) setSelected(ms[0].publicKey.toBase58());
      if (wallet.publicKey) {
        const poss = (await p.account.position.all([
          { memcmp: { offset: 8, bytes: wallet.publicKey.toBase58() } },
        ])) as unknown as {
          publicKey: PublicKey;
          account: Omit<PositionAccount, "publicKey">;
        }[];
        setPositions(
          poss
            .map((a) => ({ publicKey: a.publicKey, ...a.account }))
            .filter((pos) => pos.initialized && pos.shares.toNumber() > 0)
        );
      } else {
        setPositions([]);
      }
      if (wallet.publicKey) {
        const bal = await connection.getBalance(wallet.publicKey);
        setSolBalance(bal / LAMPORTS_PER_SOL);
      }
      setLoading(false);
    } catch (e) {
      console.error(e);
      setLoading(false);
    }
  }, [connection, program, wallet.publicKey, selected]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(t);
  }, [refresh]);

  const sel = markets.find((m) => m.publicKey.toBase58() === selected) ?? null;
  const myPos = (m: MarketAccount | null, s: number) =>
    positions.find(
      (p) => p.market.toBase58() === m?.publicKey.toBase58() && (p.side ? 1 : 0) === s
    ) ?? null;

  const pushTx = (sig: string, label: string) =>
    setTxLog((l) => [{ sig, label, at: Date.now() }, ...l].slice(0, 8));

  async function runTx(label: string, fn: () => Promise<string>) {
    if (!wallet.publicKey || !program) return;
    setBusy(label);
    setError(null);
    try {
      const sig = await fn();
      pushTx(sig, label);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message.slice(0, 300) : String(e));
    } finally {
      setBusy(null);
    }
  }

  const trade = async (isBuy: boolean) => {
    if (!sel || !wallet.publicKey) return;
    const amt = Math.round(parseFloat(amountSol) * LAMPORTS);
    if (!amt || amt < 1_000_000) {
      setError("Minimum trade is 0.001 SOL.");
      return;
    }
    const [pos] = positionPda(sel.publicKey, wallet.publicKey, side);
    if (isBuy) {
      await runTx(`Bought ${side === 0 ? "YES" : "NO"} on "${sel.question.slice(0, 40)}…"`, () =>
        program!.methods
          .buy(side, new BN(amt))
          .accounts({ trader: wallet.publicKey!, market: sel.publicKey, position: pos, systemProgram: SystemProgram.programId })
          .rpc()
      );
    } else {
      const shares = Math.round(parseFloat(sellShares) * LAMPORTS);
      const p = myPos(sel, side);
      if (!p || shares <= 0 || shares > p.shares.toNumber()) {
        setError("Enter a valid share amount (max your position).");
        return;
      }
      await runTx(`Sold ${side === 0 ? "YES" : "NO"} shares`, () =>
        program!.methods
          .sell(side, new BN(shares))
          .accounts({ trader: wallet.publicKey!, market: sel.publicKey, position: pos, systemProgram: SystemProgram.programId })
          .rpc()
      );
    }
  };

  const createMarket = async () => {
    if (!wallet.publicKey || !program) return;
    if (!question.trim()) {
      setError("Enter a question.");
      return;
    }
    const end = Math.floor(new Date(endDate).getTime() / 1000);
    if (!end || end <= Math.floor(Date.now() / 1000)) {
      setError("Pick an end date in the future.");
      return;
    }
    const seed = Math.floor(Math.random() * 1e12);
    const [pda] = marketPda(wallet.publicKey, seed);
    await runTx(`Created market "${question.slice(0, 40)}…"`, () =>
      program.methods
        .createMarket(new BN(seed), question.trim(), new BN(end))
        .accounts({ creator: wallet.publicKey!, market: pda, systemProgram: SystemProgram.programId })
        .rpc()
    );
    setShowCreate(false);
    setQuestion("");
    setEndDate("");
    setSelected(pda.toBase58());
  };

  const resolve = async (outcome: boolean) => {
    if (!sel || !wallet.publicKey) return;
    await runTx(`Resolved "${sel.question.slice(0, 40)}…" as ${outcome ? "NO" : "YES"}`, () =>
      program!.methods
        .resolve(outcome)
        .accounts({ market: sel.publicKey, creator: wallet.publicKey! })
        .rpc()
    );
  };

  const claim = async (pos: PositionAccount) => {
    if (!wallet.publicKey) return;
    const sideNum = pos.side ? 1 : 0;
    await runTx(`Claimed winnings`, () =>
      program!.methods
        .claim(sideNum)
        .accounts({
          claimer: wallet.publicKey!,
          market: pos.market,
          position: pos.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc()
    );
  };

  const totalVolume = markets.reduce(
    (s, m) => s + m.yesPool.toNumber() + m.noPool.toNumber(),
    0
  );
  const openCount = markets.filter((m) => !m.resolved).length;

  const previewShares = sel
    ? buyShares(sel, side, Math.round((parseFloat(amountSol) || 0) * LAMPORTS))
    : 0;
  const previewSell = sel && sellShares
    ? sellPayout(sel, side, Math.round((parseFloat(sellShares) || 0) * LAMPORTS))
    : 0;
  const myPosSel = sel ? myPos(sel, side) : null;
  const isCreator = sel && wallet.publicKey?.toBase58() === sel.creator.toBase58();
  const ended = sel ? sel.endTime.toNumber() <= Math.floor(Date.now() / 1000) : false;

  return (
    <main className="min-h-screen bg-ink">
      {/* Header */}
      <header className="border-b border-line sticky top-0 bg-ink/95 backdrop-blur z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              True<span className="text-gold">Odds</span>
            </h1>
            <p className="text-xs text-gray-400 -mt-0.5">
              Prediction markets on Solana · devnet only
            </p>
          </div>
          <span className="text-[11px] font-mono px-2 py-1 rounded bg-panel border border-line text-gold">
            DEVNET · program {PROGRAM_ID.toBase58().slice(0, 8)}…
          </span>
          <div className="ml-auto flex items-center gap-3">
            {solBalance !== null && (
              <span className="font-mono text-sm text-gray-300">
                {solBalance.toFixed(3)} SOL
              </span>
            )}
            <WalletMultiButton />
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-5">
        {/* Stats */}
        <div className="grid grid-cols-3 gap-3 mb-5">
          <Stat label="Markets" value={String(markets.length)} />
          <Stat label="Open now" value={String(openCount)} />
          <Stat label="Total volume" value={`${fmtSol(totalVolume)} SOL`} />
        </div>

        {error && (
          <div className="mb-4 p-3 rounded border border-red-500/50 bg-red-500/10 text-sm text-red-300 break-words">
            {error}
            <button className="ml-3 underline" onClick={() => setError(null)}>
              dismiss
            </button>
          </div>
        )}

        <div className="grid lg:grid-cols-5 gap-5">
          {/* Market list */}
          <section className="lg:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Markets</h2>
              <button
                onClick={() => setShowCreate(!showCreate)}
                className="text-sm px-3 py-1.5 rounded bg-gold text-black font-semibold hover:opacity-90"
              >
                + Create market
              </button>
            </div>

            {showCreate && (
              <div className="p-4 rounded border border-line bg-panel space-y-3">
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Will SOL close above $100 on Dec 15?"
                  maxLength={200}
                  className="w-full bg-ink border border-line rounded px-3 py-2 text-sm outline-none focus:border-gold"
                />
                <input
                  type="datetime-local"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-ink border border-line rounded px-3 py-2 text-sm outline-none [color-scheme:dark]"
                />
                <p className="text-xs text-gray-400">
                  You become the resolver. After the end time you resolve YES or NO —
                  winners then claim the whole pool.
                </p>
                <button
                  onClick={createMarket}
                  disabled={busy !== null || !wallet.publicKey}
                  className="w-full py-2 rounded bg-gold text-black font-semibold disabled:opacity-50"
                >
                  {busy ? "Confirm in wallet…" : "Create market (devnet)"}
                </button>
                {!wallet.publicKey && (
                  <p className="text-xs text-red-300">Connect a wallet first.</p>
                )}
              </div>
            )}

            {loading && <p className="text-sm text-gray-400">Loading markets…</p>}
            {!loading && markets.length === 0 && (
              <p className="text-sm text-gray-400">
                No markets yet — be the first to create one.
              </p>
            )}
            {markets.map((m) => {
              const yp = yesPrice(m);
              const vol = m.yesPool.toNumber() + m.noPool.toNumber();
              const active = selected === m.publicKey.toBase58();
              return (
                <button
                  key={m.publicKey.toBase58()}
                  onClick={() => setSelected(m.publicKey.toBase58())}
                  className={`w-full text-left p-4 rounded border bg-panel hover:border-gray-500 transition ${
                    active ? "border-gold" : "border-line"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium text-sm leading-snug">{m.question}</span>
                    <span
                      className={`shrink-0 text-[11px] px-2 py-0.5 rounded font-mono ${
                        m.resolved
                          ? "bg-gray-700 text-gray-200"
                          : "bg-green-900/60 text-green-300"
                      }`}
                    >
                      {m.resolved ? (m.outcome ? "NO won" : "YES won") : "LIVE"}
                    </span>
                  </div>
                  <div className="mt-3">
                    <div className="flex justify-between text-xs font-mono mb-1">
                      <span className="text-yes">YES {fmtPrice(yp)}</span>
                      <span className="text-no">NO {fmtPrice(1 - yp)}</span>
                    </div>
                    <div className="h-2 rounded overflow-hidden flex bg-gray-800">
                      <div className="bg-yes" style={{ width: `${yp * 100}%` }} />
                      <div className="bg-no" style={{ width: `${(1 - yp) * 100}%` }} />
                    </div>
                  </div>
                  <div className="mt-2 flex justify-between text-xs text-gray-400 font-mono">
                    <span>Vol {fmtSol(vol)} SOL</span>
                    <span>{m.resolved ? "resolved" : timeLeft(m.endTime)}</span>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Detail + trade */}
          <section className="lg:col-span-3 space-y-4">
            {!sel ? (
              <p className="text-gray-400 text-sm">Select a market to trade.</p>
            ) : (
              <>
                <div className="p-5 rounded border border-line bg-panel">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-xl font-bold leading-snug">{sel.question}</h2>
                    <span className="text-[11px] font-mono px-2 py-1 rounded bg-ink border border-line text-gray-300 shrink-0">
                      {sel.resolved
                        ? `Resolved: ${sel.outcome ? "NO" : "YES"}`
                        : ended
                        ? "Ended — awaiting resolution"
                        : timeLeft(sel.endTime)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <PriceBox label="YES" price={yesPrice(sel)} pool={sel.yesPool.toNumber()} color="yes" />
                    <PriceBox label="NO" price={1 - yesPrice(sel)} pool={sel.noPool.toNumber()} color="no" />
                  </div>
                  <div className="mt-3 text-xs text-gray-400 font-mono flex flex-wrap gap-x-4 gap-y-1">
                    <span>Volume {(fmtSol(sel.yesPool.toNumber() + sel.noPool.toNumber()))} SOL</span>
                    <span>YES shares {fmtSol(sel.yesShares.toNumber())}</span>
                    <span>NO shares {fmtSol(sel.noShares.toNumber())}</span>
                    <a
                      className="text-gold hover:underline"
                      href={EXPLORER_ADDR(sel.publicKey.toBase58())}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Market account ↗
                    </a>
                  </div>
                </div>

                {/* Trade panel */}
                {!sel.resolved && !ended && (
                  <div className="p-5 rounded border border-line bg-panel space-y-4">
                    <div className="flex gap-2">
                      <SideBtn active={side === 0} onClick={() => setSide(0)} label="Buy YES" color="yes" />
                      <SideBtn active={side === 1} onClick={() => setSide(1)} label="Buy NO" color="no" />
                    </div>
                    <div>
                      <label className="text-xs text-gray-400">Amount (SOL)</label>
                      <input
                        value={amountSol}
                        onChange={(e) => setAmountSol(e.target.value.replace(/[^0-9.]/g, ""))}
                        inputMode="decimal"
                        className="w-full mt-1 bg-ink border border-line rounded px-3 py-2 font-mono outline-none focus:border-gold"
                      />
                      <div className="flex gap-2 mt-2">
                        {["0.01", "0.05", "0.1", "0.5"].map((v) => (
                          <button
                            key={v}
                            onClick={() => setAmountSol(v)}
                            className="text-xs px-2 py-1 rounded bg-ink border border-line font-mono hover:border-gray-500"
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="text-sm font-mono text-gray-300 space-y-1">
                      <div className="flex justify-between">
                        <span>Price</span>
                        <span>{fmtPrice(side === 0 ? yesPrice(sel) : 1 - yesPrice(sel))}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>You receive ≈</span>
                        <span>{fmtSol(previewShares)} shares</span>
                      </div>
                      {myPosSel && (
                        <div className="flex justify-between">
                          <span>Your {side === 0 ? "YES" : "NO"} position</span>
                          <span>{fmtSol(myPosSel.shares.toNumber())} shares</span>
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => trade(true)}
                      disabled={busy !== null || !wallet.publicKey}
                      className={`w-full py-2.5 rounded font-bold disabled:opacity-50 ${
                        side === 0 ? "bg-yes text-black" : "bg-no text-white"
                      }`}
                    >
                      {busy ? "Confirm in wallet…" : `Buy ${side === 0 ? "YES" : "NO"} · ${amountSol || "0"} SOL`}
                    </button>
                    {!wallet.publicKey && (
                      <p className="text-xs text-red-300">Connect a wallet to trade (devnet SOL from faucet.solana.com).</p>
                    )}

                    {myPosSel && (
                      <div className="pt-3 border-t border-line space-y-2">
                        <label className="text-xs text-gray-400">
                          Sell {side === 0 ? "YES" : "NO"} shares (you hold {fmtSol(myPosSel.shares.toNumber())})
                        </label>
                        <div className="flex gap-2">
                          <input
                            value={sellShares}
                            onChange={(e) => setSellShares(e.target.value.replace(/[^0-9.]/g, ""))}
                            placeholder="shares in SOL units"
                            inputMode="decimal"
                            className="flex-1 bg-ink border border-line rounded px-3 py-2 font-mono outline-none focus:border-gold"
                          />
                          <button
                            onClick={() => setSellShares(fmtSol(myPosSel.shares.toNumber()))}
                            className="px-3 rounded bg-ink border border-line text-sm"
                          >
                            MAX
                          </button>
                          <button
                            onClick={() => trade(false)}
                            disabled={busy !== null}
                            className="px-4 rounded bg-gray-600 font-semibold disabled:opacity-50"
                          >
                            Sell
                          </button>
                        </div>
                        {sellShares && (
                          <p className="text-xs font-mono text-gray-400">
                            ≈ {fmtSol(previewSell)} SOL back
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Resolve */}
                {!sel.resolved && ended && isCreator && (
                  <div className="p-5 rounded border border-gold/50 bg-panel space-y-3">
                    <p className="text-sm font-semibold">You created this market — resolve it:</p>
                    <div className="flex gap-2">
                      <button onClick={() => resolve(false)} disabled={busy !== null} className="flex-1 py-2 rounded bg-yes text-black font-bold disabled:opacity-50">
                        Resolve YES
                      </button>
                      <button onClick={() => resolve(true)} disabled={busy !== null} className="flex-1 py-2 rounded bg-no text-white font-bold disabled:opacity-50">
                        Resolve NO
                      </button>
                    </div>
                  </div>
                )}
                {!sel.resolved && ended && !isCreator && (
                  <p className="text-sm text-gray-400">Market ended — waiting for the creator to resolve it.</p>
                )}

                {/* Claim */}
                {sel.resolved && (
                  <div className="p-5 rounded border border-line bg-panel">
                    <p className="font-semibold mb-2">
                      Result: <span className={sel.outcome ? "text-no" : "text-yes"}>{sel.outcome ? "NO" : "YES"} won</span>
                    </p>
                    {positions
                      .filter((p) => p.market.toBase58() === sel.publicKey.toBase58())
                      .map((p) => {
                        const won = (p.side ? 1 : 0) === (sel.outcome ? 1 : 0);
                        return (
                          <div key={p.publicKey.toBase58()} className="flex items-center justify-between text-sm py-1">
                            <span>
                              Your {p.side ? "NO" : "YES"}: {fmtSol(p.shares.toNumber())} shares
                            </span>
                            {won ? (
                              p.claimed ? (
                                <span className="text-gray-400">claimed ✓</span>
                              ) : (
                                <button
                                  onClick={() => claim(p)}
                                  disabled={busy !== null}
                                  className="px-3 py-1.5 rounded bg-gold text-black font-semibold disabled:opacity-50"
                                >
                                  Claim {fmtSol(claimPayout(sel, p))} SOL
                                </button>
                              )
                            ) : (
                              <span className="text-gray-500">lost</span>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </>
            )}

            {/* My positions */}
            {wallet.publicKey && positions.length > 0 && (
              <div className="p-5 rounded border border-line bg-panel">
                <h3 className="font-semibold mb-2">My positions</h3>
                {positions.map((p) => {
                  const m = markets.find((x) => x.publicKey.toBase58() === p.market.toBase58());
                  if (!m) return null;
                  const val = sellPayout(m, p.side ? 1 : 0, p.shares.toNumber());
                  return (
                    <div key={p.publicKey.toBase58()} className="flex items-center justify-between text-sm py-1.5 border-b border-line last:border-0">
                      <button
                        className="text-left hover:underline"
                        onClick={() => setSelected(m.publicKey.toBase58())}
                      >
                        <span className={p.side ? "text-no" : "text-yes"}>{p.side ? "NO" : "YES"}</span>{" "}
                        {m.question.slice(0, 60)}
                      </button>
                      <span className="font-mono text-gray-300 shrink-0 ml-2">
                        {fmtSol(p.shares.toNumber())} sh · ≈{fmtSol(val)} SOL
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Tx log */}
            {txLog.length > 0 && (
              <div className="p-5 rounded border border-line bg-panel">
                <h3 className="font-semibold mb-2">Recent transactions (this session)</h3>
                {txLog.map((t) => (
                  <div key={t.sig} className="text-sm py-1 flex justify-between gap-2">
                    <span className="truncate">{t.label}</span>
                    <a href={EXPLORER_TX(t.sig)} target="_blank" rel="noreferrer" className="font-mono text-gold hover:underline shrink-0">
                      {t.sig.slice(0, 8)}…{t.sig.slice(-4)} ↗
                    </a>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <footer className="mt-8 text-center text-xs text-gray-500">
          TrueOdds · Solana Perps &amp; Prediction Markets Hackathon · Devnet only — test SOL has no
          value. Program:{" "}
          <a className="text-gold hover:underline" href={EXPLORER_ADDR(PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">
            {PROGRAM_ID.toBase58()}
          </a>
        </footer>
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-4 rounded border border-line bg-panel">
      <div className="text-xs text-gray-400">{label}</div>
      <div className="text-xl font-bold font-mono mt-0.5">{value}</div>
    </div>
  );
}

function PriceBox({ label, price, pool, color }: { label: string; price: number; pool: number; color: "yes" | "no" }) {
  return (
    <div className={`p-3 rounded bg-ink border ${color === "yes" ? "border-yes/40" : "border-no/40"}`}>
      <div className={`text-xs font-bold ${color === "yes" ? "text-yes" : "text-no"}`}>{label}</div>
      <div className="text-2xl font-bold font-mono">{fmtPrice(price)}</div>
      <div className="text-xs text-gray-400 font-mono">Pool {fmtSol(pool)} SOL</div>
    </div>
  );
}

function SideBtn({ active, onClick, label, color }: { active: boolean; onClick: () => void; label: string; color: "yes" | "no" }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 py-2 rounded font-bold border ${
        active
          ? color === "yes"
            ? "bg-yes text-black border-yes"
            : "bg-no text-white border-no"
          : "bg-ink text-gray-300 border-line"
      }`}
    >
      {label}
    </button>
  );
}
