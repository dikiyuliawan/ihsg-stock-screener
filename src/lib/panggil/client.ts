import { randomUUID } from "node:crypto";
import { getOrLoadCached } from "@/lib/panggil/cache";

export type PanggilFreeIdxOp =
  | "idx.conglomerates"
  | "idx.ownership"
  | "idx.shareholders"
  | "idx.financials"
  | "idx.peers"
  | "idx.profile";

const DEFAULT_BASE_URL = "https://panggil.net";

const OP_TTL_MS: Record<PanggilFreeIdxOp, number> = {
  "idx.conglomerates": 7 * 24 * 60 * 60 * 1000, // 7 days
  "idx.ownership": 24 * 60 * 60 * 1000, // 24 hours
  "idx.shareholders": 24 * 60 * 60 * 1000, // 24 hours
  "idx.financials": 72 * 60 * 60 * 1000, // 72 hours
  "idx.peers": 72 * 60 * 60 * 1000, // 72 hours
  "idx.profile": 72 * 60 * 60 * 1000, // 72 hours
};

interface PanggilQueryEnvelope {
  state?: string;
  chargedIdr?: number;
  availableIdr?: number;
  retryAfterSeconds?: number;
  data?: unknown[];
  error?: string;
  message?: string;
}

export class PanggilApiError extends Error {
  status: number;
  code: string;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    code: string,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "PanggilApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

let rateLimitedUntil = 0;

export function isPanggilConfigured(): boolean {
  const key = process.env.PANGGIL_KEY?.trim();
  return Boolean(key && key.length >= 16);
}

function getPanggilConfig(): { apiKey: string; baseUrl: string } {
  const apiKey = process.env.PANGGIL_KEY?.trim() ?? "";
  const baseUrl = (process.env.PANGGIL_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(
    /\/+$/,
    ""
  );
  return { apiKey, baseUrl };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfter(res: Response, body?: PanggilQueryEnvelope): number {
  const headerVal = res.headers.get("Retry-After");
  if (headerVal) {
    const sec = Number(headerVal);
    if (Number.isFinite(sec) && sec > 0) return sec;
  }
  if (
    body?.retryAfterSeconds &&
    Number.isFinite(body.retryAfterSeconds) &&
    body.retryAfterSeconds > 0
  ) {
    return body.retryAfterSeconds;
  }
  return 2;
}

/**
 * Low-level Panggil.net `POST /v1/query` execution with strict Rp0 guardrail
 * (`X-Max-Charge-Idr: 0`), `Idempotency-Key`, and `pending` -> `/v1/results/{id}` polling.
 */
export async function executePanggilFreeIdxOp(
  op: PanggilFreeIdxOp,
  ticker: string,
  fetchImpl: typeof fetch = fetch
): Promise<unknown> {
  const { apiKey, baseUrl } = getPanggilConfig();
  if (!apiKey) {
    throw new PanggilApiError(
      "PANGGIL_KEY belum diatur di environment server.",
      503,
      "not_configured"
    );
  }

  if (Date.now() < rateLimitedUntil) {
    const waitSec = Math.ceil((rateLimitedUntil - Date.now()) / 1000);
    throw new PanggilApiError(
      `Kuota permintaan gratis Panggil.net sementara penuh. Coba lagi dalam ${waitSec} detik.`,
      429,
      "rate_limited",
      waitSec
    );
  }

  const normalizedTicker = ticker.trim().toUpperCase().replace(/\.JK$/i, "");
  const idempotencyKey = randomUUID();

  const res = await fetchImpl(`${baseUrl}/v1/query`, {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
      "X-Max-Charge-Idr": "0",
      Prefer: "respond-async, wait=10",
    },
    body: JSON.stringify({
      op,
      q: normalizedTicker,
    }),
    cache: "no-store",
  });

  const payload = (await res.json().catch(() => ({}))) as PanggilQueryEnvelope;

  if (!res.ok && res.status !== 202) {
    if (res.status === 401) {
      throw new PanggilApiError(
        "PANGGIL_KEY tidak valid atau kedaluwarsa. Periksa kembali kunci API di .env.local.",
        401,
        "unauthorized"
      );
    }
    if (res.status === 422) {
      throw new PanggilApiError(
        `Operasi ${op} melebihi batas biaya Rp0 (X-Max-Charge-Idr: 0). Permintaan dibatalkan otomatis demi keamanan saldo.`,
        422,
        "budget_exceeded"
      );
    }
    if (res.status === 429) {
      const retrySec = Math.min(60, Math.max(5, parseRetryAfter(res, payload)));
      rateLimitedUntil = Date.now() + retrySec * 1000;
      throw new PanggilApiError(
        `Batas kuota gratis Panggil.net tercapai. Tunggu ${retrySec} detik lalu coba lagi.`,
        429,
        "rate_limited",
        retrySec
      );
    }
    throw new PanggilApiError(
      payload.message || payload.error || `Panggil API HTTP ${res.status}`,
      res.status,
      payload.error || "api_error"
    );
  }

  let current = payload;
  let attempts = 0;

  while (
    (res.status === 202 || current.state === "pending") &&
    current.state !== "settled" &&
    attempts < 3
  ) {
    attempts += 1;
    const delaySec = Math.min(5, parseRetryAfter(res, current));
    await sleep(delaySec * 1000);

    const pollRes = await fetchImpl(
      `${baseUrl}/v1/results/${encodeURIComponent(idempotencyKey)}`,
      {
        method: "GET",
        redirect: "error",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Prefer: "wait=10",
        },
        cache: "no-store",
      }
    );

    const pollBody = (await pollRes.json().catch(() => ({}))) as PanggilQueryEnvelope;
    if (!pollRes.ok && pollRes.status !== 202) {
      throw new PanggilApiError(
        pollBody.message || pollBody.error || `Polling hasil HTTP ${pollRes.status}`,
        pollRes.status,
        pollBody.error || "poll_error"
      );
    }
    current = pollBody;
  }

  if (current.state && current.state !== "settled") {
    throw new PanggilApiError(
      `Permintaan ${op} masih diproses (${current.state}). Coba muat ulang sebentar lagi.`,
      202,
      "still_pending"
    );
  }

  if (typeof current.chargedIdr === "number" && current.chargedIdr > 0) {
    throw new PanggilApiError(
      `Operasi ${op} mengembalikan tagihan tak terduga (Rp${current.chargedIdr}).`,
      422,
      "unexpected_charge"
    );
  }

  if (Array.isArray(current.data)) {
    return current.data[0] ?? null;
  }

  return current;
}

/**
 * Cache-first wrapper for free IDX operations to stay well below
 * the 50 req/hr free tier limit (data is monthly/quarterly).
 */
export async function queryPanggilFreeIdxCached(
  op: PanggilFreeIdxOp,
  ticker: string,
  options?: { forceRefresh?: boolean }
): Promise<{
  data: unknown;
  fromCache: boolean;
  fetchedAt: number;
  expiresAt: number;
}> {
  const normalizedTicker = ticker.trim().toUpperCase().replace(/\.JK$/i, "");
  const cacheKey = `v1:${op}:${normalizedTicker}`;
  const ttlMs = OP_TTL_MS[op];

  const loaded = await getOrLoadCached(
    cacheKey,
    ttlMs,
    () => executePanggilFreeIdxOp(op, normalizedTicker),
    options?.forceRefresh ?? false
  );

  return {
    data: loaded.value,
    fromCache: loaded.fromCache,
    fetchedAt: loaded.fetchedAt,
    expiresAt: loaded.expiresAt,
  };
}
