/**
 * Structured JSON logs (one line per event) with the request id when available.
 * Rules: never log request bodies, patient fields, credentials, cookies or
 * session tokens. Pass identifiers (ids, codes) only. `redact` strips any key
 * that looks sensitive as a second line of defence.
 */
const SENSITIVE = /pass|token|cookie|session|secret|authorization|email|phone|name|dob|address|note|diagnosis|value|allerg|summary|reason/i;

function redact(v: unknown, depth = 0): unknown {
  if (depth > 3 || v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => redact(x, depth + 1));
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, SENSITIVE.test(k) ? "[redacted]" : redact(x, depth + 1)]));
}

async function requestId(): Promise<string | undefined> {
  try {
    const { headers } = await import("next/headers");
    return (await headers()).get("x-request-id") ?? undefined;
  } catch {
    return undefined; // outside a request (scripts, tests)
  }
}

function emit(level: "info" | "warn" | "error", event: string, fields: Record<string, unknown> = {}) {
  void requestId().then((rid) => {
    const line = JSON.stringify({ ts: new Date().toISOString(), level, event, rid, ...(redact(fields) as object) });
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  });
}

export const log = {
  info: (event: string, fields?: Record<string, unknown>) => emit("info", event, fields),
  warn: (event: string, fields?: Record<string, unknown>) => emit("warn", event, fields),
  error: (event: string, fields?: Record<string, unknown>) => emit("error", event, fields),
};

/** Describe an error without its message (Prisma messages can embed query arguments). */
export function errorShape(err: unknown) {
  const e = err as { name?: string; code?: string; digest?: string; meta?: { modelName?: string; target?: unknown } } | null;
  return { name: e?.name ?? typeof err, code: e?.code, digest: e?.digest, model: e?.meta?.modelName, target: e?.meta?.target };
}
