"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarRange, ClipboardList, ConciergeBell, LayoutList, LogOut, Users, BarChart3, Settings, ScrollText, BedDouble, Sun } from "lucide-react";
import type { Role } from "@prisma/client";
import { logoutAction } from "@/app/actions";
import { cn } from "@/lib/utils";
import { ROLE_LABEL } from "@/lib/permissions";

const NAV: { href: string; label: string; Icon: typeof Sun; roles: Role[]; mobile?: boolean }[] = [
  { href: "/", label: "Today", Icon: Sun, roles: ["ADMIN", "FRONT_DESK"], mobile: true },
  { href: "/board", label: "Board", Icon: CalendarRange, roles: ["ADMIN", "FRONT_DESK"], mobile: true },
  { href: "/front-desk", label: "Desk", Icon: ConciergeBell, roles: ["ADMIN", "FRONT_DESK"], mobile: true },
  { href: "/reservations", label: "Bookings", Icon: LayoutList, roles: ["ADMIN", "FRONT_DESK"] },
  { href: "/housekeeping", label: "House", Icon: ClipboardList, roles: ["ADMIN", "FRONT_DESK", "HOUSEKEEPING"], mobile: true },
  { href: "/guests", label: "Guests", Icon: Users, roles: ["ADMIN", "FRONT_DESK"] },
  { href: "/rooms", label: "Rooms", Icon: BedDouble, roles: ["ADMIN", "FRONT_DESK", "HOUSEKEEPING"], mobile: true },
  { href: "/reports", label: "Reports", Icon: BarChart3, roles: ["ADMIN"] },
  { href: "/audit", label: "Audit", Icon: ScrollText, roles: ["ADMIN"] },
  { href: "/settings", label: "Settings", Icon: Settings, roles: ["ADMIN"] },
];

export function Sidebar({ user, hotel }: { user: { name: string; role: Role }; hotel: string }) {
  const path = usePathname();
  const items = NAV.filter((n) => n.roles.includes(user.role));
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <>
      <nav aria-label="Main" className="no-print sticky top-0 hidden h-dvh w-[76px] shrink-0 flex-col items-center border-r border-line bg-ivory-50 py-3 md:flex">
        <Link href={user.role === "HOUSEKEEPING" ? "/housekeeping" : "/"} title={hotel} className="mb-4 grid size-10 place-items-center rounded-full border border-brass-300 font-serif text-lg text-brass-700">
          {hotel.replace(/^The\s+/i, "").charAt(0)}
        </Link>
        <ul className="flex flex-1 flex-col gap-0.5">
          {items.map(({ href, label, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={active(href) ? "page" : undefined}
                className={cn(
                  "group relative flex w-[64px] flex-col items-center gap-0.5 rounded-md py-2 text-[11px] font-medium text-ink-500 transition-colors hover:bg-ivory-200 hover:text-ink-900",
                  active(href) && "bg-ivory-200 text-ink-900",
                )}
              >
                {active(href) && <span className="absolute left-[-6px] top-2 bottom-2 w-[3px] rounded-full bg-brass-500" aria-hidden />}
                <Icon className="size-[18px]" aria-hidden />
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="flex flex-col items-center gap-1">
          <div className="grid size-8 place-items-center rounded-full bg-ink-900 text-xs font-semibold text-ivory-50" title={`${user.name} · ${ROLE_LABEL[user.role]}`}>
            {user.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
          </div>
          <form action={logoutAction}>
            <button className="flex w-[64px] flex-col items-center gap-0.5 rounded-md py-1.5 text-[11px] text-ink-500 hover:bg-ivory-200 hover:text-ink-900" type="submit">
              <LogOut className="size-4" aria-hidden />
              Sign out
            </button>
          </form>
        </div>
      </nav>

      {/* Mobile: bottom bar, thumb-reachable */}
      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-ivory-50/95 backdrop-blur md:hidden">
        {items.filter((i) => i.mobile).map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={active(href) ? "page" : undefined}
            className={cn("flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-500", active(href) && "text-ink-900")}
          >
            <Icon className={cn("size-5", active(href) && "text-brass-700")} aria-hidden />
            {label}
          </Link>
        ))}
        <form action={logoutAction} className="flex flex-1">
          <button type="submit" className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-500">
            <LogOut className="size-5" aria-hidden />
            Sign out
          </button>
        </form>
      </nav>
    </>
  );
}
