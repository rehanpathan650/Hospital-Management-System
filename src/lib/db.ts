import { PrismaClient } from "@prisma/client";
import { tenant, TENANT_MODELS, TenantContextError } from "@/lib/tenant";

/**
 * Database client with automatic hospital isolation.
 *
 * Every query on a hospital-owned model is limited to the acting hospital, and every new row is
 * stamped with it. The acting hospital comes from tenant.run/platform, or, in a web request, from the
 * signed-in user's session. If neither exists the query FAILS instead of touching every hospital.
 */
const base = new PrismaClient();

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);
const RELATION_KEYS = ["connect", "create", "connectOrCreate", "createMany", "set", "disconnect", "upsert"];
/**
 * "Checked" inputs link parents with relation objects (patient: { connect }) and cannot also take scalar
 * foreign keys, so the hospital must be linked the same way. Nested child creates (items: { create }) do not
 * make an input checked.
 */
const isChecked = (data: Obj) => Object.values(data).some((v) => isObj(v) && ("connect" in v || "connectOrCreate" in v));

/** Stamp a create payload (and any nested creates) with the hospital. */
function stamp(data: unknown, h: string): unknown {
  if (Array.isArray(data)) return data.map((d) => stamp(d, h));
  if (!isObj(data)) return data;
  const out: Obj = {};
  for (const [k, v] of Object.entries(data)) {
    if (isObj(v) && RELATION_KEYS.some((rk) => rk in v)) {
      const rel: Obj = { ...v };
      if ("create" in rel) rel.create = stamp(rel.create, h);
      if (isObj(rel.createMany) && "data" in rel.createMany) rel.createMany = { ...rel.createMany, data: stamp(rel.createMany.data, h) };
      if ("connectOrCreate" in rel) rel.connectOrCreate = Array.isArray(rel.connectOrCreate) ? rel.connectOrCreate.map((c: Obj) => ({ ...c, create: stamp(c.create, h) })) : { ...(rel.connectOrCreate as Obj), create: stamp((rel.connectOrCreate as Obj).create, h) };
      out[k] = rel;
    } else out[k] = v;
  }
  delete out.hospitalId;
  delete out.hospital;
  return isChecked(out) ? { ...out, hospital: { connect: { id: h } } } : { ...out, hospitalId: h };
}

const scope = (where: unknown, h: string) => ({ ...(isObj(where) ? where : {}), hospitalId: h });
const strip = (data: unknown) => { if (isObj(data)) { const d = { ...data }; delete d.hospitalId; delete d.hospital; return d; } return data; };

/** Resolve the hospital for a web request from its session (lazy import avoids a cycle with lib/auth). */
async function fromRequest(): Promise<string | null> {
  try {
    const { requestHospitalId } = await import("@/lib/auth");
    return await requestHospitalId();
  } catch {
    return null; // not inside a request (script, test): no hospital
  }
}

/** The acting hospital, for raw SQL that the automatic filter cannot see. Throws when there is none. */
export async function currentHospitalId(): Promise<string> {
  const ctx = tenant.current();
  const h = ctx?.hospitalId ?? (ctx ? null : await fromRequest());
  if (!h) throw new TenantContextError("raw query");
  return h;
}

function extend(client: PrismaClient) {
  return client.$extends({
    name: "hospital-isolation",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!TENANT_MODELS.has(model)) return query(args);
          const ctx = tenant.current();
          if (ctx?.platform) return query(args);
          let h = ctx?.hospitalId ?? null;
          if (!h && !ctx) h = await fromRequest();
          if (!h) {
            // Sign-in failures for unknown accounts are recorded without a hospital.
            if (model === "AuditLog" && operation === "create") return query(args);
            throw new TenantContextError(`${model}.${operation}`);
          }
          const a = (args ?? {}) as Obj;
          switch (operation) {
            case "create":
              return query({ ...a, data: stamp(a.data, h) } as typeof args);
            case "createMany":
            case "createManyAndReturn":
              return query({ ...a, data: stamp(a.data, h) } as typeof args);
            case "upsert":
              return query({ ...a, where: scope(a.where, h), create: stamp(a.create, h), update: strip(a.update) } as typeof args);
            case "update":
            case "updateMany":
            case "updateManyAndReturn":
              return query({ ...a, where: scope(a.where, h), data: strip(a.data) } as typeof args);
            default:
              // find*, count, aggregate, groupBy, delete*
              return query({ ...a, where: scope(a.where, h) } as typeof args);
          }
        },
      },
    },
  });
}

type Client = ReturnType<typeof extend>;
const globalForPrisma = globalThis as unknown as { prisma?: Client };
// Typed as the plain client: the extension adds behaviour, not API, and transaction helpers keep their types.
export const prisma = (globalForPrisma.prisma ?? extend(base)) as unknown as PrismaClient;
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma as unknown as Client;
