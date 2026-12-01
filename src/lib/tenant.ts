import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Which hospital the current code is acting for.
 *
 * In a web request this is resolved automatically from the signed-in user's session (see lib/db.ts),
 * so pages and actions never pass a hospital id around. Scripts, tests, public per-hospital pages
 * and the platform console set it explicitly with `tenant.run` / `tenant.platform`.
 */
type Ctx = { hospitalId: string | null; platform: boolean };

// One store per process. Bundlers may load this module more than once (server components, actions, routes),
// while the database client is shared; every copy must read and write the same context.
const g = globalThis as unknown as { __hospitalContext?: AsyncLocalStorage<Ctx> };
const als = (g.__hospitalContext ??= new AsyncLocalStorage<Ctx>());

/**
 * Prisma queries are lazy: they only start when someone calls .then(). If `fn` returns a query, start it
 * here, inside the context; otherwise it would run later, in the caller's context (no hospital).
 */
function within<T>(ctx: Ctx, fn: () => T): T {
  return als.run(ctx, () => {
    const r = fn();
    if (r && typeof (r as { then?: unknown }).then === "function") {
      return new Promise((resolve, reject) => (r as unknown as PromiseLike<unknown>).then(resolve, reject)) as T;
    }
    return r;
  });
}

export const tenant = {
  /** Run `fn` with every query limited to one hospital. */
  run<T>(hospitalId: string, fn: () => T): T {
    if (!hospitalId) throw new Error("tenant.run needs a hospital id");
    return within({ hospitalId, platform: false }, fn);
  },
  /** Run `fn` as the platform (super admin console, sign-in, maintenance): no hospital filter. Use sparingly. */
  platform<T>(fn: () => T): T {
    return within({ hospitalId: null, platform: true }, fn);
  },
  current(): Ctx | undefined {
    return als.getStore();
  },
};

/** Models whose rows belong to a hospital. Everything else (Hospital, Session, LoginThrottle) is platform-level. */
export const TENANT_MODELS = new Set([
  "User", "AuditLog", "FacilitySettings",
  "Department", "Doctor", "DoctorSchedule", "Patient", "Appointment", "Encounter", "Vitals", "ClinicalNote", "NoteAmendment",
  "Drug", "DrugBatch", "Prescription", "PrescriptionItem", "Dispensation", "DispenseLine", "LabTest", "LabOrder",
  "Ward", "WardRoom", "Bed", "Admission", "BedAssignment", "HandoffTask", "Invoice", "InvoiceLine", "Payment",
]);

export class TenantContextError extends Error {
  constructor(what: string) {
    super(`No hospital context for ${what}. Wrap the call in tenant.run(hospitalId, …) or call it within a signed-in request.`);
    this.name = "TenantContextError";
  }
}
