import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { parseWebhook } from "../src/lib/whatsapp/parsing";

function payload(errors?: unknown, status = "failed") {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "10001",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { phone_number_id: "20001" },
              statuses: [
                {
                  id: "wamid.DIAGNOSTIC_FIXTURE",
                  recipient_id: "15550000001",
                  timestamp: "1800000000",
                  status,
                  ...(errors === undefined ? {} : { errors }),
                },
              ],
            },
          },
        ],
      },
    ],
  };
}
it("preserva somente códigos numéricos, únicos e ordenados; descarta texto privado", () => {
  const events = parseWebhook(
    payload([
      {
        code: 131000,
        title: "PRIVATE TITLE",
        message: "PRIVATE TOKEN",
        error_data: { details: "PRIVATE BODY" },
      },
      { code: 130497, href: "PRIVATE URL" },
      { code: 130497 },
    ]),
  );
  expect(events[0]).toMatchObject({
    status: "FAILED",
    provider_error_codes: [130497, 131000],
  });
  expect(JSON.stringify(events)).not.toContain("PRIVATE");
  expect(Object.keys(events[0]).sort()).toEqual([
    "external_message_id",
    "kind",
    "phone_number_id",
    "provider_error_codes",
    "provider_timestamp",
    "status",
    "wa_id",
    "waba_id",
  ]);
});
it.each([undefined, []])(
  "callback legado sem diagnóstico continua válido: %j",
  (errors) => {
    expect(parseWebhook(payload(errors))[0]).not.toHaveProperty(
      "provider_error_codes",
    );
  },
);
it.each(["sent", "delivered", "read"])(
  "não associa erro a status %s",
  (status) => {
    expect(
      parseWebhook(payload([{ code: 130497 }], status))[0],
    ).not.toHaveProperty("provider_error_codes");
  },
);
it.each([null, "130497", -1, 1.5, 2147483648, {}, NaN])(
  "recusa código malformado %j",
  (code) => {
    expect(() => parseWebhook(payload([{ code }]))).toThrow();
  },
);
it("limita a dez códigos antes de deduplicar", () => {
  expect(() =>
    parseWebhook(payload(Array.from({ length: 11 }, () => ({ code: 130497 })))),
  ).toThrow();
});
