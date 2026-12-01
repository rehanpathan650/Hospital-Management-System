import type { Role } from "@prisma/client";

/**
 * Server-enforced capability map. Every page, server action, API route and
 * export calls requireCap()/requirePage() with one of these.
 */
export const CAPABILITIES = {
  "dashboard.view": ["ADMIN", "RECEPTIONIST", "DOCTOR", "NURSE", "LAB_TECH", "PHARMACIST", "BILLING"],
  "patient.search": ["ADMIN", "RECEPTIONIST", "DOCTOR", "NURSE", "LAB_TECH", "PHARMACIST", "BILLING"],
  "patient.register": ["ADMIN", "RECEPTIONIST"],
  "patient.demographics": ["ADMIN", "RECEPTIONIST", "DOCTOR", "NURSE", "BILLING"],
  "opd.queue": ["ADMIN", "RECEPTIONIST", "DOCTOR", "NURSE"],
  "opd.manage": ["ADMIN", "RECEPTIONIST"],
  "opd.consult": ["DOCTOR"],
  /** Clinical record: vitals, results, prescriptions, encounter list. */
  "chart.view": ["DOCTOR", "NURSE"],
  /** Free-text clinical notes. Reception and billing never see these. */
  "notes.view": ["DOCTOR", "NURSE"],
  "notes.write": ["DOCTOR"],
  "vitals.record": ["DOCTOR", "NURSE"],
  "rx.write": ["DOCTOR"],
  "lab.order": ["DOCTOR"],
  "lab.queue": ["LAB_TECH", "ADMIN"],
  "lab.process": ["LAB_TECH"],
  "lab.verify": ["LAB_TECH"],
  "pharmacy.queue": ["PHARMACIST", "ADMIN"],
  "pharmacy.dispense": ["PHARMACIST"],
  "pharmacy.stock": ["PHARMACIST", "ADMIN"],
  "ward.view": ["ADMIN", "DOCTOR", "NURSE", "RECEPTIONIST"],
  "ward.patientDetail": ["ADMIN", "DOCTOR", "NURSE"],
  "ward.admit": ["ADMIN", "DOCTOR", "NURSE", "RECEPTIONIST"],
  "ward.transfer": ["DOCTOR", "NURSE", "ADMIN"],
  "ward.discharge": ["DOCTOR"],
  "ward.bedStatus": ["NURSE", "ADMIN"],
  "billing.view": ["BILLING", "ADMIN", "RECEPTIONIST"],
  "billing.charge": ["BILLING", "ADMIN"],
  "billing.payment": ["BILLING", "ADMIN", "RECEPTIONIST"],
  "billing.refund": ["BILLING", "ADMIN"],
  "billing.adjust": ["BILLING", "ADMIN"],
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
  SUPER_ADMIN: "Platform owner",
  ADMIN: "Administrator",
  RECEPTIONIST: "Receptionist",
  DOCTOR: "Doctor",
  NURSE: "Nurse",
  LAB_TECH: "Lab technician",
  PHARMACIST: "Pharmacist",
  BILLING: "Billing",
};

export function homeFor(role: Role): string {
  return role === "SUPER_ADMIN" ? "/platform" : "/";
}
