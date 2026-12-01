"use client";

import * as React from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Motion rules for the staff app. Framer Motion owns every animated element in
 * the authenticated app; GSAP owns only the login visual panel. No element has
 * both, and no CSS animation class is applied to a Framer-owned node.
 *  - drawers & dialogs: 200 ms
 *  - related-state transitions (tabs, row highlights): 150–180 ms
 *  - confirmations appear only after the server confirms, with text
 *  - reduced motion (OS setting or the staff toggle): durations collapse to 0
 */
const ReduceCtx = React.createContext<{ forced: boolean; setForced: (v: boolean) => void }>({ forced: false, setForced: () => {} });

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [forced, setForcedState] = React.useState(false);
  React.useEffect(() => {
    try { setForcedState(localStorage.getItem("hms-reduce-motion") === "1"); } catch {}
  }, []);
  const setForced = React.useCallback((v: boolean) => {
    setForcedState(v);
    try { localStorage.setItem("hms-reduce-motion", v ? "1" : "0"); } catch {}
    document.documentElement.dataset.reduceMotion = v ? "true" : "false";
  }, []);
  return (
    <ReduceCtx.Provider value={{ forced, setForced }}>
      <MotionConfig reducedMotion={forced ? "always" : "user"}>{children}</MotionConfig>
    </ReduceCtx.Provider>
  );
}

export function useReduceMotionSetting() {
  return React.useContext(ReduceCtx);
}

/** True when the OS asks for reduced motion or staff switched it on. */
export function usePrefersReducedMotion() {
  const os = useReducedMotion() ?? false;
  const { forced } = React.useContext(ReduceCtx);
  return os || forced;
}

export function useMotionPresets() {
  const reduce = usePrefersReducedMotion();
  return React.useMemo(() => {
    const t = (ms: number) => (reduce ? { duration: 0 } : { duration: ms / 1000, ease: [0.2, 0.8, 0.2, 1] as const });
    return {
      reduce,
      drawer: { initial: reduce ? { opacity: 1 } : { x: 28, opacity: 0 }, animate: { x: 0, opacity: 1 }, exit: reduce ? { opacity: 0, transition: { duration: 0 } } : { x: 28, opacity: 0 }, transition: t(200) },
      dialog: { initial: reduce ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.98 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: t(180) },
      backdrop: { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: t(200) },
      fade: { initial: { opacity: reduce ? 1 : 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: t(150) },
      confirm: { initial: reduce ? { opacity: 1 } : { opacity: 0, scale: 0.85 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0 }, transition: t(180) },
      /** Row/tile highlight after a confirmed change: background settles back to transparent. */
      highlight: reduce
        ? { initial: false as const, animate: {} }
        : { initial: { backgroundColor: "rgba(76,156,145,0.28)" }, animate: { backgroundColor: "rgba(76,156,145,0)" }, transition: { duration: 1.6, ease: "easeOut" as const } },
    };
  }, [reduce]);
}

/** Short-lived success badge, shown only after the server confirmed an update. */
export function ConfirmBadge({ show, label, className }: { show: boolean; label: string; className?: string }) {
  const m = useMotionPresets();
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.span
          key={label}
          role="status"
          {...m.confirm}
          className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-ok px-2 py-0.5 text-xs font-semibold text-white", className)}
        >
          <CheckCircle2 className="size-3.5" aria-hidden />
          {label}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

/** Keeps a confirmation visible for a moment, keyed by record id. */
export function useConfirmations(ms = 2200) {
  const [map, setMap] = React.useState<Record<string, string>>({});
  const timers = React.useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const confirm = React.useCallback((id: string, label: string) => {
    setMap((m) => ({ ...m, [id]: label }));
    clearTimeout(timers.current[id]);
    timers.current[id] = setTimeout(() => setMap((m) => { const n = { ...m }; delete n[id]; return n; }), ms);
  }, [ms]);
  React.useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  return { confirmed: map, confirm };
}
