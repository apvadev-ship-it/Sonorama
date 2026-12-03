import { createHmac, timingSafeEqual } from "node:crypto";
import type { Database } from "bun:sqlite";
import { HttpError } from "./store";
import {
  planAmount,
  planCurrency,
  type BillingStatus,
} from "../../src/workstation/billing-model";

export type BillingConfig = {
  mode: "test" | "live";

  token: string;
  secret: string;
  origin: string;
};
type Checkout = {
  ref: string;
  account_id: string;

  environment: BillingConfig["mode"];
  provider_id: string | null;
  url: string | null;
  state: string;
  created: number;
};
type MPResult = Record<string, any>;
const clock = () => Date.now();
const idPattern = /^[a-z0-9_-]{1,100}$/i;
const urlPattern = /(^|\.)mercadopago\.com(\.co)?$/i;
const allowedEvents = new Set([
  "payment",
  "subscription_preapproval",
  "subscription_authorized_payment",
]);
const statesWithLink = new Set(["pending", "authorized"]);

export function billingEnvironment(
  env: NodeJS.ProcessEnv,
): BillingConfig | undefined {
  const mode = env.SONORAMA_BILLING_MODE;
  if (!mode || mode === "off") return undefined;
  if (mode !== "test" && mode !== "live")
    throw Error("Configura SONORAMA_BILLING_MODE con off, test o live.");
  const token = env.SONORAMA_MP_ACCESS_TOKEN,
    secret = env.SONORAMA_MP_WEBHOOK_SECRET,
    origin = env.SONORAMA_ORIGIN;
  if (!token || !secret || !origin?.startsWith("https://"))
    throw Error(
      "Los pagos requieren credenciales de Mercado Pago y un origen HTTPS.",
    );
  return { mode, token, secret, origin };
}

export function verifiedEvent(
  request: Request,
  url: URL,
  secret: string,
  now = clock(),
) {
  const id = url.searchParams.get("data.id")?.toLowerCase();
  const requestId = request.headers.get("x-request-id");
  const header = request.headers.get("x-signature");
  if (
    !id ||
    !idPattern.test(id) ||
    !requestId ||
    !/^[a-z0-9_-]{1,128}$/i.test(requestId) ||
    !header
  )
    return null;
  const parts = new Map(
    header
      .split(",")
      .map((item) => item.trim().split("=", 2) as [string, string]),
  );
  const ts = parts.get("ts") || "",
    signature = parts.get("v1") || "";
  if (!/^\d{10,13}$/.test(ts) || !/^[a-f0-9]{64}$/i.test(signature))
    return null;
  const stamp = Number(ts) * (ts.length === 10 ? 1000 : 1);
  if (Math.abs(now - stamp) > 10 * 60_000) return null;
  const signed = "id:" + id + ";request-id:" + requestId + ";ts:" + ts + ";";
  const hash = createHmac("sha256", secret).update(signed).digest();
  return timingSafeEqual(hash, Buffer.from(signature, "hex")) ? id : null;
}

function checkoutLink(value: unknown) {
  if (typeof value !== "string")
    throw new HttpError(502, "Mercado Pago no devolvió un enlace de pago.");
  const target = new URL(value);
  if (
    target.protocol !== "https:" ||
    target.username ||
    target.password ||
    !urlPattern.test(target.hostname)
  )
    throw new HttpError(
      502,
      "El enlace de pago no corresponde a Mercado Pago.",
    );
  return target.href;
}
function paidThrough(stamp: number) {
  const date = new Date(stamp),
    day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 12);
  const maximum = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(day, maximum));
  return date.getTime();
}

export function billingStore(
  db: Database,
  config?: BillingConfig,
  fetchProvider = fetch,
) {
  const sql = <T>(query: string) => db.query<T, any>(query);
  const latest = sql<Checkout>(
    "SELECT * FROM billing_checkouts WHERE account_id=? AND environment=? AND period=? ORDER BY created DESC LIMIT 1",
  );
  const byRef = sql<Checkout>(
    "SELECT * FROM billing_checkouts WHERE ref=? AND environment=? AND period='year'",
  );
  const byProvider = sql<Checkout>(
    "SELECT * FROM billing_checkouts WHERE provider_id=? AND environment=? AND period='year'",
  );
  const activeByUser = new Set<string>();
  const stateOf = (value: unknown) =>
    typeof value === "string" &&
    ["pending", "authorized", "paused", "cancelled", "canceled"].includes(value)
      ? value
      : "inactive";
  function entitlement(userId: string) {
    if (!config) return { active: true, through: null };
    const payments = sql<{ expiry: number | null }>(`
    SELECT p.paid_through AS expiry FROM billing_payments p JOIN billing_checkouts c ON c.ref=p.checkout_ref
    WHERE c.account_id=? AND c.environment=? AND c.period='year' AND p.state='approved' AND (p.paid_through IS NULL OR p.paid_through>?)
    ORDER BY p.paid_through IS NULL DESC,p.paid_through DESC LIMIT 1
  `).get(userId, config.mode, clock());
    return { active: Boolean(payments), through: payments?.expiry ?? null };
  }
  function churchAccess(id: string) {
    if (!config) return true;
    const owner = sql<{ id: string }>(
      "SELECT user_id AS id FROM memberships WHERE church_id=? AND role='owner'",
    ).get(id);
    return Boolean(owner && entitlement(owner.id).active);
  }
  async function mp(
    path: string,
    method = "GET",
    body?: MPResult,
    key?: string,
  ) {
    if (!config)
      throw new HttpError(503, "Los cobros todavía no están habilitados.");
    let r: Response;
    try {
      r = await fetchProvider("https://api.mercadopago.com" + path, {
        method,
        signal: AbortSignal.timeout(12000),
        headers: {
          Authorization: "Bearer " + config.token,
          "Content-Type": "application/json",
          ...(key ? { "X-Idempotency-Key": key } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new HttpError(
        502,
        "No se pudo comunicar con Mercado Pago. Intenta de nuevo.",
      );
    }
    if (!r.ok)
      throw new HttpError(502, "Mercado Pago no pudo completar la operación.");
    return (await r.json()) as MPResult;
  }
  function savePayment(checkout: Checkout, transaction: MPResult) {
    const id = String(transaction.id ?? "");
    if (
      !config ||
      !idPattern.test(id) ||
      transaction.currency_id !== planCurrency ||
      Number(transaction.transaction_amount) !== planAmount
    )
      return;
    if (
      typeof transaction.live_mode === "boolean" &&
      transaction.live_mode !== (config.mode === "live")
    )
      return;
    const approvedAt = Date.parse(transaction.date_approved);
    const state =
      transaction.status === "approved" &&
      !(Number(transaction.transaction_amount_refunded) > 0) &&
      Number.isFinite(approvedAt) &&
      approvedAt <= clock() + 60_000
        ? "approved"
        : "inactive";
    const last = Date.parse(transaction.date_last_updated) || clock();
    const existing = sql<{ ref: string }>(
      "SELECT checkout_ref AS ref FROM billing_payments WHERE id=?",
    ).get(id);
    if (existing && existing.ref !== checkout.ref) return;
    sql(`INSERT INTO billing_payments VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
     state=excluded.state,paid_through=excluded.paid_through,verified=excluded.verified
     WHERE billing_payments.checkout_ref=excluded.checkout_ref AND billing_payments.verified<=excluded.verified`).run(
      id,
      checkout.ref,
      state,
      state === "approved" ? paidThrough(approvedAt) : null,
      last,
    );
  }
  function status(userId: string): BillingStatus {
    const benefit = entitlement(userId);
    const current = config ? latest.get(userId, config.mode, "year") : null;
    const awaiting = Boolean(
      current && statesWithLink.has(current.state) && current.url,
    );
    return {
      enabled: Boolean(config),
      test: config?.mode === "test",
      canStart: Boolean(
        config && !benefit.active && current?.state !== "authorized",
      ),
      state: !config
        ? "preview"
        : benefit.active
          ? "active"
          : awaiting
            ? "awaiting"
            : "inactive",
      through: benefit.through,
      canCancel: Boolean(
        current?.provider_id && statesWithLink.has(current.state),
      ),
    };
  }
  async function webhook(
    request: Request,
    url: URL,
    body: () => Promise<MPResult>,
  ) {
    if (!config) throw new HttpError(404, "Ruta no encontrada.");
    const id = verifiedEvent(request, url, config.secret);
    if (!id) throw new HttpError(401, "Firma de notificación no válida.");
    const payload = await body();
    const topic = payload.type || url.searchParams.get("type");
    if (!allowedEvents.has(topic)) return;
    if (topic === "subscription_preapproval") {
      const subscription = await mp("/preapproval/" + id);
      const reference = String(subscription.external_reference ?? "");
      const checkout = byRef.get(reference, config.mode);
      if (!checkout || checkout.provider_id !== String(subscription.id)) return;
      sql("UPDATE billing_checkouts SET state=? WHERE ref=?").run(
        stateOf(subscription.status),
        reference,
      );
      return;
    }
    if (topic === "subscription_authorized_payment") {
      const invoice = await mp("/authorized_payments/" + id);
      const checkout = byProvider.get(
        String(invoice.preapproval_id ?? ""),
        config.mode,
      );
      const payment = String(invoice.payment?.id ?? "");
      if (checkout && idPattern.test(payment))
        savePayment(checkout, await mp("/v1/payments/" + payment));
      return;
    }
    const known = sql<{ ref: string }>(
      "SELECT checkout_ref AS ref FROM billing_payments WHERE id=?",
    ).get(id);
    if (!known) return;
    const checkout = byRef.get(known.ref, config.mode);
    if (checkout) savePayment(checkout, await mp("/v1/payments/" + id));
  }

  return {
    status,
    churchAccess,
    webhook,
    checkPersonal: (uid: string) => {
      if (config && !entitlement(uid).active)
        throw new HttpError(
          402,
          "Activa Sonorama Completo para usar esta función.",
        );
    },
    checkChurch: (id: string) => {
      if (!churchAccess(id))
        throw new HttpError(
          402,
          "La persona administradora puede activar Sonorama Completo para la iglesia.",
        );
    },
    async start(uid: string, email: string) {
      if (!config)
        throw new HttpError(
          503,
          "El cobro se habilitará cuando esté conectado Mercado Pago.",
        );
      if (entitlement(uid).active)
        throw new HttpError(409, "Tu acceso a Sonorama ya está activo.");
      if (activeByUser.has(uid))
        throw new HttpError(409, "Ya estamos preparando tu enlace.");
      activeByUser.add(uid);
      try {
        const checkout = latest.get(uid, config.mode, "year");
        if (checkout?.state === "authorized")
          throw new HttpError(
            409,
            "Ya existe una suscripción en proceso. Espera la confirmación del cobro.",
          );
        if (checkout?.url && checkout.state === "pending")
          return { url: checkout.url };
        const reusable = checkout?.state === "creating";
        const ref = reusable ? checkout.ref : crypto.randomUUID();
        if (!reusable)
          sql(
            "INSERT INTO billing_checkouts (ref,account_id,period,environment,state,created) VALUES (?,?,?,?,?,?)",
          ).run(ref, uid, "year", config.mode, "creating", clock());
        const back = config.origin + "/?suscripcion=volver";
        const next = await mp(
          "/preapproval",
          "POST",
          {
            reason: "Sonorama Completo anual",
            external_reference: ref,
            payer_email: email,
            back_url: back,
            status: "pending",
            auto_recurring: {
              frequency: 12,
              frequency_type: "months",
              transaction_amount: planAmount,
              currency_id: planCurrency,
            },
          },
          ref,
        );
        const url = checkoutLink(next.init_point);
        const providerId = String(next.id || "");
        if (!idPattern.test(providerId))
          throw new HttpError(
            502,
            "Mercado Pago no devolvió un identificador válido.",
          );
        sql(
          "UPDATE billing_checkouts SET provider_id=?,url=?,state='pending' WHERE ref=?",
        ).run(providerId, url, ref);
        return { url };
      } finally {
        activeByUser.delete(uid);
      }
    },
    async cancel(uid: string) {
      if (!config)
        throw new HttpError(503, "Los cobros todavía no están habilitados.");
      const checkout = latest.get(uid, config.mode, "year");
      if (!checkout?.provider_id || !statesWithLink.has(checkout.state))
        throw new HttpError(404, "No hay una renovación que cancelar.");
      const answer = await mp(
        "/preapproval/" + encodeURIComponent(checkout.provider_id),
        "PUT",
        { status: "canceled" },
      );
      if (!["canceled", "cancelled"].includes(String(answer.status)))
        throw new HttpError(502, "Mercado Pago no confirmó la cancelación.");
      sql("UPDATE billing_checkouts SET state='cancelled' WHERE ref=?").run(
        checkout.ref,
      );
      return status(uid);
    },
  };
}
