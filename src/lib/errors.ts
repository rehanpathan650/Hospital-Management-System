import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { AuthError } from "./auth";
import { errorShape, log } from "./log";

export class DomainError extends Error {
  constructor(message: string, public code: string = "DOMAIN", public data?: unknown) {
    super(message);
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; code?: string; status?: number; data?: unknown };

const CONSTRAINTS: [RegExp, string, string][] = [
  [/appointment_slot_unique/, "That slot was just booked by someone else. Pick another time.", "SLOT_TAKEN"],
  [/appointment_patient_day_unique/, "This patient already has an active visit with this doctor today.", "DUPLICATE_VISIT"],
  [/appointment_token_unique/, "Token clash — please try again.", "RETRY"],
  [/bedassignment_bed_active_unique/, "That bed is already occupied. Choose another bed.", "BED_TAKEN"],
  [/bedassignment_admission_active_unique/, "This patient already has a bed. Use Transfer instead.", "HAS_BED"],
  [/admission_patient_active_unique/, "This patient is already admitted.", "ALREADY_ADMITTED"],
  [/drugbatch_quantity_nonnegative/, "Not enough stock to dispense. Nothing was changed.", "STOCK"],
  [/Dispensation_prescriptionId_key/, "This prescription has already been dispensed.", "DUPLICATE_DISPENSE"],
  [/InvoiceLine_sourceKey_key/, "That charge is already on the invoice.", "DUPLICATE_CHARGE"],
  [/clinicalnote_encounter_unique|ClinicalNote_encounterId_key/, "A note already exists for this encounter.", "DUPLICATE"],
  [/SIGNED_NOTE_IMMUTABLE/, "Signed notes can't be edited. Add an amendment instead.", "SIGNED"],
  [/VERIFIED_RESULT_IMMUTABLE/, "Verified results are final and can't be changed.", "VERIFIED"],
  [/Patient_mrn_key/, "MRN collision — please try again.", "RETRY"],
];

/** Translate database / validation / permission errors into staff-readable messages. */
export function toActionError(err: unknown): { ok: false; error: string; code?: string; status?: number; data?: unknown } {
  if (err instanceof AuthError) return { ok: false, error: err.message, code: "AUTH", status: err.status };
  if (err instanceof DomainError) return { ok: false, error: err.message, code: err.code, status: 409, data: err.data };
  if (err instanceof ZodError) {
    const first = err.issues[0];
    // "firstName" → "First name"; "items.0.drugId" → "Drug id"
    const field = String([...(first?.path ?? [])].reverse().find((p) => typeof p === "string") ?? "Input")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .replace(/^./, (c) => c.toUpperCase());
    // Messages written as full sentences ("Enter a valid email address.") are shown as they are.
    const text = !first ? "Please check the form." : first.message.endsWith(".") ? first.message : `${field} ${first.message}`;
    return { ok: false, error: text, code: "VALIDATION", status: 400 };
  }
  const msg = err instanceof Error ? err.message : String(err);
  const meta = err instanceof Prisma.PrismaClientKnownRequestError ? JSON.stringify(err.meta ?? {}) : "";
  for (const [re, text, code] of CONSTRAINTS) if (re.test(msg) || re.test(meta)) return { ok: false, error: text, code, status: 409 };
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    // Partial unique indexes surface as P2002 with the model + field list.
    const target = err.meta?.target;
    const fields = (Array.isArray(target) ? target : [String(target ?? "")]).join(",");
    const key = `${String(err.meta?.modelName ?? "")}:${fields}`;
    const BY_FIELDS: [RegExp, string, string][] = [
      [/Appointment:.*slotTime/, "That slot was just booked by someone else. Pick another time.", "SLOT_TAKEN"],
      [/Appointment:.*patientId/, "This patient already has an active visit with this doctor that day.", "DUPLICATE_VISIT"],
      [/Appointment:.*token/, "Token clash — please try again.", "RETRY"],
      [/BedAssignment:.*bedId/, "That bed was just allocated to someone else. Choose another bed.", "BED_TAKEN"],
      [/BedAssignment:.*admissionId/, "This patient already has a bed. Use Transfer instead.", "HAS_BED"],
      [/Admission:.*patientId/, "This patient is already admitted.", "ALREADY_ADMITTED"],
      [/Dispensation:.*prescriptionId/, "This prescription has already been dispensed.", "DUPLICATE_DISPENSE"],
      [/InvoiceLine:.*sourceKey/, "That charge is already on the invoice.", "DUPLICATE_CHARGE"],
      [/ClinicalNote:.*encounterId/, "A note already exists for this encounter.", "DUPLICATE"],
    ];
    for (const [re, text, code] of BY_FIELDS) if (re.test(key)) return { ok: false, error: text, code, status: 409 };
    return { ok: false, error: "That record already exists.", code: "UNIQUE", status: 409 };
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") return { ok: false, error: "Record not found. It may have been changed by someone else.", code: "NOT_FOUND", status: 404 };
  log.error("unhandled_error", errorShape(err)); // no message: Prisma messages can embed query arguments
  return { ok: false, error: "Something went wrong. Nothing was saved — please try again.", code: "UNKNOWN", status: 500 };
}
