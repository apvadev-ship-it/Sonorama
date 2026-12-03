import { createHmac } from "node:crypto";
import { expect, test } from "bun:test";
import {
  billingStore,
  billingEnvironment,
  verifiedEvent,
  type BillingConfig,
} from "../server/church/billing";
import { openChurchDatabase } from "../server/church/schema";
import { churchStore } from "../server/church/store";
import { planAmount } from "../src/workstation/billing-model";

const origin = "https://sonorama.example";
const config: BillingConfig = {
  mode: "test",

  token: "test-only",
  secret: "test-signing-key",
  origin,
};
const now = () => new Date().toISOString();
function notification(topic: string, id: string, valid = true) {
  const ts = String(Math.floor(Date.now() / 1000)),
    requestId = "prueba-confirmacion";
  const signature = createHmac("sha256", valid ? config.secret : "otra-firma")
    .update("id:" + id + ";request-id:" + requestId + ";ts:" + ts + ";")
    .digest("hex");
  const url = new URL(origin + "/api/billing/webhook?data.id=" + id);
  return {
    url,
    req: new Request(url, {
      method: "POST",
      headers: {
        "x-request-id": requestId,
        "x-signature": "ts=" + ts + ",v1=" + signature,
      },
    }),
    body: async () => ({ type: topic }),
  };
}
function provider(handlers: (path: string, init?: RequestInit) => unknown) {
  return (async (url: URL | string, init?: RequestInit) =>
    Response.json(handlers(new URL(url).pathname, init))) as typeof fetch;
}
async function user(
  db: ReturnType<typeof openChurchDatabase>,
  username: string,
) {
  const store = churchStore(db);
  const auth = await store.register(
    username,
    username,
    "Test credential for billing",
  );
  return store.authenticate(auth.session)!;
}

test("la facturación exige credenciales y HTTPS antes de iniciar", () => {
  expect(billingEnvironment({})).toBeUndefined();
  expect(() =>
    billingEnvironment({
      SONORAMA_BILLING_MODE: "test",
    }),
  ).toThrow();
  expect(planAmount).toBe(10000);
  const invalid = notification("payment", "1234", false);
  expect(verifiedEvent(invalid.req, invalid.url, config.secret)).toBeNull();
  const signed = notification("payment", "1234");
  expect(verifiedEvent(signed.req, signed.url, config.secret)).toBe("1234");
  expect(
    verifiedEvent(
      signed.req,
      signed.url,
      config.secret,
      Date.now() + 1_000_000,
    ),
  ).toBeNull();
});

test("el plan anual desbloquea la iglesia solo después de un cobro aprobado", async () => {
  const db = openChurchDatabase(":memory:");
  try {
    const owner = await user(db, "dueña-prueba"),
      other = await user(db, "otra-prueba");
    const churchId = churchStore(db).create(
      owner,
      "Iglesia de prueba de cobro",
    );
    let ref = "",
      paymentState = "pending",
      currency = "COP",
      value = 10_000,
      updates = 0;
    const billing = billingStore(
      db,
      config,
      provider((path, init) => {
        if (path === "/preapproval" && init?.method === "POST") {
          const sent = JSON.parse(String(init.body));
          ref = sent.external_reference;
          updates++;
          expect(sent.auto_recurring).toEqual({
            frequency: 12,
            frequency_type: "months",
            transaction_amount: 10000,
            currency_id: "COP",
          });
          return {
            id: "sub001",
            init_point: "https://www.mercadopago.com.co/subscriptions/checkout",
          };
        }
        if (path === "/preapproval/sub001")
          return {
            id: "sub001",
            external_reference: ref,
            status: init?.method === "PUT" ? "cancelled" : "authorized",
          };
        if (path === "/authorized_payments/501")
          return { id: 501, preapproval_id: "sub001", payment: { id: 2300 } };
        if (path === "/v1/payments/2300")
          return {
            id: 2300,
            status: paymentState,
            transaction_amount: value,
            currency_id: currency,
            date_approved: now(),
            date_last_updated: now(),
            live_mode: false,
          };
        throw Error(path);
      }),
    );
    const relay = async (topic: string, id: string, valid = true) => {
      const sent = notification(topic, id, valid);
      return billing.webhook(sent.req, sent.url, sent.body);
    };
    expect(() => billing.checkPersonal(owner.id)).toThrow();
    expect(billing.churchAccess(churchId)).toBe(false);
    await billing.start(owner.id, "titular@example.test");
    await billing.start(owner.id, "titular@example.test");
    expect(updates).toBe(1);
    expect(billing.status(owner.id).state).toBe("awaiting");
    await relay("subscription_preapproval", "sub001");
    expect(billing.status(owner.id).state).toBe("awaiting");
    await expect(
      relay("subscription_authorized_payment", "501", false),
    ).rejects.toThrow();
    await relay("subscription_authorized_payment", "501");
    expect(billing.status(owner.id).state).toBe("awaiting");
    paymentState = "approved";
    currency = "USD";
    await relay("subscription_authorized_payment", "501");
    expect(billing.churchAccess(churchId)).toBe(false);
    currency = "COP";
    value = 9000;
    await relay("subscription_authorized_payment", "501");
    expect(billing.churchAccess(churchId)).toBe(false);
    value = 10_000;
    await relay("subscription_authorized_payment", "501");
    await relay("subscription_authorized_payment", "501");
    expect(billing.status(owner.id).state).toBe("active");
    expect(billing.status(other.id).state).toBe("inactive");
    expect(billing.churchAccess(churchId)).toBe(true);
    expect(
      billingStore(db, { ...config, mode: "live" }).status(owner.id).state,
    ).toBe("inactive");
    expect(billing.status(owner.id).through).toBeGreaterThan(Date.now());
    expect((await billing.cancel(owner.id)).state).toBe("active");
    expect(billing.status(owner.id).canCancel).toBe(false);
    paymentState = "refunded";
    await relay("payment", "2300");
    expect(billing.churchAccess(churchId)).toBe(false);
  } finally {
    db.close();
  }
});
