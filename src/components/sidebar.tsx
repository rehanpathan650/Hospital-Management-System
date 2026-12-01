"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, BedDouble, CalendarClock, Cross, FlaskConical, LayoutDashboard, LogOut, Pill, ReceiptIndianRupee, ScrollText, Search, Settings, Users, MonitorPlay } from "lucide-react";
import type { Role } from "@prisma/client";
import { logoutAction } from "@/app/actions";
import { cn } from "@/lib/utils";
import { ROLE_LABEL } from "@/lib/permissions";
import { useReduceMotionSetting } from "@/components/motion";

type Group = "Today" | "Patients & visits" | "Inpatient" | "Services" | "Administration";
const NAV: { href: string; label: string; Icon: typeof Activity; roles: Role[]; mobile?: boolean; group: Group }[] = [
  { href: "/", label: "Home", Icon: LayoutDashboard, roles: ["ADMIN", "RECEPTIONIST", "DOCTOR", "NURSE", "LAB_TECH", "PHARMACIST", "BILLING"], mobile: true , group: "Today" },
  { href: "/opd", label: "OPD queue", Icon: Activity, roles: ["ADMIN", "RECEPTIONIST", "DOCTOR", "NURSE"], mobile: true , group: "Patients & visits" },
  { href: "/appointments", label: "Schedule", Icon: CalendarClock, roles: ["ADMIN", "RECEPTIONIST", "DOCTOR"] , group: "Patients & visits" },
  { href: "/patients", label: "Patients", Icon: Users, roles: ["ADMIN", "RECEPTIONIST", "DOCTOR", "NURSE", "BILLING"] , group: "Patients & visits" },
  { href: "/wards", label: "Wards", Icon: BedDouble, roles: ["ADMIN", "DOCTOR", "NURSE", "RECEPTIONIST"], mobile: true , group: "Inpatient" },
  { href: "/lab", label: "Lab", Icon: FlaskConical, roles: ["ADMIN", "LAB_TECH"], mobile: true , group: "Services" },
  { href: "/pharmacy", label: "Pharmacy", Icon: Pill, roles: ["ADMIN", "PHARMACIST"], mobile: true , group: "Services" },
  { href: "/billing", label: "Billing", Icon: ReceiptIndianRupee, roles: ["ADMIN", "BILLING", "RECEPTIONIST"], mobile: true , group: "Services" },
  { href: "/audit", label: "Audit", Icon: ScrollText, roles: ["ADMIN"] , group: "Administration" },
  { href: "/settings", label: "Settings", Icon: Settings, roles: ["ADMIN"] , group: "Administration" },
];

const GROUPS: Group[] = ["Today", "Patients & visits", "Inpatient", "Services", "Administration"];

export function Sidebar({ user, facility }: { user: { name: string; role: Role }; facility: string }) {
  const path = usePathname();
  const router = useRouter();
  const items = NAV.filter((n) => n.roles.includes(user.role));
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const searchRef = React.useRef<HTMLInputElement>(null);

  // "/" focuses global search from anywhere (not while typing).
  React.useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  return (
    <>
      <nav aria-label="Main" className="no-print sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col bg-navy-900 text-navy-300 md:flex">
        <Link href="/" className="flex items-center gap-2 px-4 pb-3 pt-4 text-white">
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-teal-500"><Cross className="size-4" aria-hidden /></span>
          <span className="min-w-0 text-[13px] font-semibold leading-tight">{facility}</span>
        </Link>
        <form
          role="search"
          className="mx-3 mb-3"
          onSubmit={(e) => {
            e.preventDefault();
            const q = searchRef.current?.value.trim();
            if (q) router.push(`/patients?q=${encodeURIComponent(q)}`);
          }}
        >
          <label className="relative block">
            <span className="sr-only">Search patients by name, MRN or phone</span>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-navy-300" aria-hidden />
            <input ref={searchRef} placeholder="Search patients  /" className="h-9 w-full rounded-md border border-navy-700 bg-navy-800 pl-8 pr-2 text-sm text-white placeholder:text-navy-300 focus-visible:border-teal-500 focus-visible:outline-none" />
          </label>
        </form>
        {/* Grouped by area of work; a role only sees the groups it has pages in. */}
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-2 scrollbar-thin">
        {GROUPS.filter((g) => items.some((n) => n.group === g)).map((g) => (
        <div key={g} role="group" aria-labelledby={`nav-${g}`}>
        {g !== "Today" && <p id={`nav-${g}`} className="px-2.5 pb-1 text-xs font-semibold text-navy-300/70">{g}</p>}
        {g === "Today" && <span id={`nav-${g}`} className="sr-only">Today</span>}
        <ul className="flex flex-col gap-0.5">
          {items.filter((n) => n.group === g).map(({ href, label, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={active(href) ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[15px] font-medium transition-colors hover:bg-navy-800 hover:text-white",
                  active(href) && "bg-navy-800 text-white",
                )}
              >
                {active(href) && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-teal-500" aria-hidden />}
                <Icon className="size-[18px]" aria-hidden />
                {label}
              </Link>
            </li>
          ))}
        </ul>
        </div>
        ))}
        <ul className="border-t border-navy-800 pt-2">
          <li>
            <a href="/display" target="_blank" rel="noopener" className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] hover:bg-navy-800 hover:text-white">
              <MonitorPlay className="size-[18px]" aria-hidden /> Waiting-room display<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        </ul>
        </div>
        <div className="border-t border-navy-800 p-3">
          <ReduceMotionToggle />
          <div className="flex items-center gap-2">
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-navy-700 text-xs font-semibold text-white">{user.name.replace(/^Dr\.?\s*/, "").split(" ").map((p) => p[0]).slice(0, 2).join("")}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium text-white">{user.name}</div>
              <div className="text-xs">{ROLE_LABEL[user.role]}</div>
            </div>
            <form action={logoutAction}>
              <button type="submit" className="rounded p-1.5 hover:bg-navy-800 hover:text-white" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></button>
            </form>
          </div>
        </div>
      </nav>

      {/* Mobile: top bar + bottom tabs */}
      <div className="no-print sticky top-0 z-30 flex items-center gap-2 bg-navy-900 px-3 py-2 text-white md:hidden">
        <span className="grid size-7 place-items-center rounded bg-teal-500"><Cross className="size-3.5" aria-hidden /></span>
        <form role="search" className="flex-1" onSubmit={(e) => { e.preventDefault(); const q = (e.currentTarget.elements.namedItem("q") as HTMLInputElement).value.trim(); if (q) router.push(`/patients?q=${encodeURIComponent(q)}`); }}>
          <input name="q" aria-label="Search patients" placeholder="Search patients" className="h-8 w-full rounded-md bg-navy-800 px-2.5 text-sm placeholder:text-navy-300 focus-visible:outline-teal-500" />
        </form>
        <form action={logoutAction}><button type="submit" aria-label="Sign out" className="p-1.5"><LogOut className="size-4" /></button></form>
      </div>
      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-navy-800 bg-navy-900 md:hidden">
        {items.filter((i) => i.mobile).slice(0, 5).map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={cn("flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-navy-300", active(href) && "text-white")}>
            <Icon className={cn("size-5", active(href) && "text-teal-100")} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}

/** Staff preference that reduces motion on this device even when the OS setting is off. */
function ReduceMotionToggle() {
  const { forced, setForced } = useReduceMotionSetting();
  return (
    <label className="mb-2 flex cursor-pointer items-center justify-between gap-2 rounded-md px-1 py-1 text-[12px] hover:text-white">
      Reduce motion
      <input type="checkbox" role="switch" checked={forced} onChange={(e) => setForced(e.target.checked)} className="size-4 accent-teal-500" />
    </label>
  );
}
