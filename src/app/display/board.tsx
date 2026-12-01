"use client";

import * as React from "react";
import { Cross, WifiOff } from "lucide-react";
import { usePrefersReducedMotion } from "@/components/motion";

type Row = { doctor: string; department: string; room: string; serving: number | null; next: number[] };
type Feed = { facility: string; timezone?: string; rows: Row[]; at: string };
type Call = { token: number; room: string; key: string };

/**
 * Public calling board for a waiting-room TV. Tokens, rooms and doctors only; never patient names.
 * When a room calls a new token, a full-width banner shows it for a few seconds and screen readers hear it.
 */
export function DisplayBoard({ feed }: { feed: string }) {
  const reduce = usePrefersReducedMotion();
  const [data, setData] = React.useState<Feed | null>(null);
  const [offline, setOffline] = React.useState(false);
  const [call, setCall] = React.useState<Call | null>(null);
  const prev = React.useRef<Map<string, number | null> | null>(null);

  React.useEffect(() => {
    let alive = true;
    let hide: number | undefined;
    const load = async () => {
      try {
        const r = await fetch(feed, { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const d: Feed = await r.json();
        if (!alive) return;
        // A new token in a room (after the first load) is a call worth announcing.
        if (prev.current) {
          const fresh = d.rows.find((row) => row.serving !== null && prev.current!.get(row.room) !== row.serving);
          if (fresh && fresh.serving !== null) {
            setCall({ token: fresh.serving, room: fresh.room, key: `${fresh.room}-${fresh.serving}-${d.at}` });
            window.clearTimeout(hide);
            hide = window.setTimeout(() => alive && setCall(null), 12_000);
          }
        }
        prev.current = new Map(d.rows.map((row) => [row.room, row.serving]));
        setData(d);
        setOffline(false);
      } catch {
        if (alive) setOffline(true);
      }
    };
    load();
    const t = window.setInterval(load, 10_000);
    return () => { alive = false; window.clearInterval(t); window.clearTimeout(hide); };
  }, [feed]);

  const rows = data ? [...data.rows].sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true })) : [];

  return (
    <main className="flex min-h-dvh flex-col bg-navy-950 text-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-navy-800 px-6 py-5 md:px-12 md:py-7">
        <div className="flex items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-teal-500 md:size-14"><Cross className="size-7" aria-hidden /></span>
          <div>
            <h1 className="font-display text-3xl leading-none md:text-5xl">{data?.facility ?? "Outpatient department"}</h1>
            <p className="mt-1.5 text-lg text-navy-300 md:text-xl">Please wait for your token number to be called</p>
          </div>
        </div>
        <Clock timezone={data?.timezone} />
      </header>

      {/* The call banner: the one moment this screen exists for. */}
      <div aria-live="assertive" aria-atomic="true" className="sr-only">{call ? `Token ${call.token}, please go to ${call.room}.` : ""}</div>
      {call && (
        <section key={call.key} aria-hidden className={`flex flex-wrap items-center justify-center gap-x-10 gap-y-2 bg-teal-500 px-6 py-6 text-navy-950 md:py-8 ${reduce ? "" : "animate-pop"}`}>
          <span className="text-3xl font-bold md:text-5xl">Token</span>
          <span className="token-face tnum rounded-2xl bg-navy-950 px-6 text-[88px] leading-[1.15] text-white md:text-[140px]">{call.token}</span>
          <span className="text-3xl font-bold md:text-5xl">please go to <span className="token-face whitespace-nowrap">{call.room}</span></span>
        </section>
      )}

      <section className="flex-1 px-6 py-6 md:px-12 md:py-8" aria-label="Rooms">
        {!data ? (
          <p className="mt-24 text-center text-3xl text-navy-300">Loading the board…</p>
        ) : rows.length === 0 ? (
          <p className="mt-24 text-center text-4xl text-navy-300">No one is being seen right now.<br /><span className="text-2xl">Please take a seat. Your token will appear here.</span></p>
        ) : (
          <>
          <ul className="flex flex-col gap-3 md:hidden">
            {rows.map((r) => (
              <li key={r.room} className="rounded-2xl bg-navy-900 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><span className="token-face block text-3xl">{r.room}</span><span className="block text-sm text-navy-300">{r.department}, {r.doctor}</span></div>
                  {r.serving !== null ? <span className={`token-face tnum grid min-w-[2.2ch] place-items-center rounded-xl px-2 text-5xl leading-[1.2] ${call?.room === r.room ? "bg-teal-500 text-navy-950" : "bg-white text-navy-950"}`} aria-label={`Now seeing token ${r.serving}`}>{r.serving}</span> : <span className="text-lg text-navy-300">Starting shortly</span>}
                </div>
                <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-navy-300">Next {r.next.length ? r.next.map((n) => <span key={n} className="token-face tnum rounded-md border-2 border-navy-700 px-2 text-2xl text-white">{n}</span>) : "none waiting"}</p>
              </li>
            ))}
          </ul>
          <table className="hidden w-full border-separate border-spacing-y-3 text-left md:table">
            <thead className="text-lg text-navy-300 md:text-xl">
              <tr><th className="px-5 font-semibold">Room</th><th className="px-5 font-semibold">Now seeing</th><th className="px-5 font-semibold">Next</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.room} className="bg-navy-900">
                  <td className="rounded-l-2xl px-5 py-4 align-middle">
                    <span className="token-face block text-4xl md:text-5xl">{r.room}</span>
                    <span className="mt-1 block text-lg text-navy-300 md:text-xl">{r.department}, {r.doctor}</span>
                  </td>
                  <td className="px-5 py-4 align-middle">
                    {r.serving !== null
                      ? <span className={`token-face tnum inline-grid min-w-[2.2ch] place-items-center rounded-xl px-3 text-6xl leading-[1.2] md:text-8xl ${call?.room === r.room ? "bg-teal-500 text-navy-950" : "bg-white text-navy-950"}`}>{r.serving}</span>
                      : <span className="text-3xl text-navy-300">Starting shortly</span>}
                  </td>
                  <td className="rounded-r-2xl px-5 py-4 align-middle">
                    {r.next.length ? (
                      <span className="flex flex-wrap gap-3">{r.next.map((n) => <span key={n} className="token-face tnum rounded-lg border-2 border-navy-700 px-3 text-3xl leading-[1.3] md:text-5xl">{n}</span>)}</span>
                    ) : <span className="text-2xl text-navy-300">None waiting</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </>
        )}
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-navy-800 px-6 py-4 text-base text-navy-300 md:px-12 md:text-lg">
        <span>Only token numbers are shown on this screen. Ask at reception if you have missed your turn.</span>
        {offline ? <span className="inline-flex items-center gap-2 font-semibold text-warn-bg"><WifiOff className="size-5" aria-hidden />Reconnecting. The board may be out of date.</span>
          : data && <span className="tnum">Updated {new Intl.DateTimeFormat("en-GB", { timeZone: data.timezone, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(data.at))}</span>}
      </footer>
    </main>
  );
}

function Clock({ timezone }: { timezone?: string }) {
  const [t, setT] = React.useState<{ time: string; day: string } | null>(null);
  React.useEffect(() => {
    const tf = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit" });
    const df = new Intl.DateTimeFormat("en-IN", { timeZone: timezone, weekday: "long", day: "numeric", month: "long" });
    const u = () => setT({ time: tf.format(new Date()), day: df.format(new Date()) });
    u();
    const i = window.setInterval(u, 15_000);
    return () => window.clearInterval(i);
  }, [timezone]);
  return (
    <div className="text-right">
      <span className="token-face tnum block text-5xl leading-none md:text-6xl">{t?.time ?? "--:--"}</span>
      <span className="mt-1 block text-lg text-navy-300">{t?.day ?? ""}</span>
    </div>
  );
}
