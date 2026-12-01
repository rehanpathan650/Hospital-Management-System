import type { Role } from "@prisma/client";

/**
 * Server-enforced capability map. Every page, server action and API route
 * checks one of these before reading or writing data.
 */
export const CAPABILITIES = {
  "dashboard.view": ["ADMIN", "FRONT_DESK"],
  "board.view": ["ADMIN", "FRONT_DESK"],
  "reservation.view": ["ADMIN", "FRONT_DESK"],
  "reservation.manage": ["ADMIN", "FRONT_DESK"],
  "frontdesk.operate": ["ADMIN", "FRONT_DESK"],
  "guest.view": ["ADMIN", "FRONT_DESK"],
  "guest.manage": ["ADMIN", "FRONT_DESK"],
  "billing.view": ["ADMIN", "FRONT_DESK"],
  "billing.charge": ["ADMIN", "FRONT_DESK"],
  "billing.payment": ["ADMIN", "FRONT_DESK"],
  "billing.refund": ["ADMIN"],
  "billing.discount": ["ADMIN", "FRONT_DESK"],
  "billing.override": ["ADMIN"],
  "rooms.view": ["ADMIN", "FRONT_DESK", "HOUSEKEEPING"],
  "rooms.manage": ["ADMIN"],
  "maintenance.manage": ["ADMIN", "FRONT_DESK"],
  "housekeeping.view": ["ADMIN", "FRONT_DESK", "HOUSEKEEPING"],
  "housekeeping.update": ["ADMIN", "FRONT_DESK", "HOUSEKEEPING"],
  "reports.view": ["ADMIN"],
  "settings.manage": ["ADMIN"],
  "users.manage": ["ADMIN"],
  "audit.view": ["ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Capability = keyof typeof CAPABILITIES;

export function can(role: Role | undefined | null, cap: Capability): boolean {
  if (!role) return false;
  return (CAPABILITIES[cap] as readonly Role[]).includes(role);
}

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Manager",
  FRONT_DESK: "Front desk",
  HOUSEKEEPING: "Housekeeping",
};

export function homeFor(role: Role): string {
  return role === "HOUSEKEEPING" ? "/housekeeping" : "/";
}
