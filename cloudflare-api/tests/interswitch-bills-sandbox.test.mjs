import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync(
  new URL("../src/providers/interswitch-bills-sandbox.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
  },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { InterSwitchBillsSandboxClient, BillsProviderError, INTERSWITCH_BILLS_SANDBOX_BASE } =
  await import(moduleUrl);

test("retired bill operations reject before transport, including explicit sandbox opt-in", async () => {
  for (const optIn of [false, true]) {
    let calls = 0;
    const client = new InterSwitchBillsSandboxClient({
      accessToken: "synthetic-token", allowSandboxPaymentSubmission: optIn,
      fetchImpl: async () => { calls++; throw new Error("unexpected network"); },
    });
    for (const invoke of [
      () => client.getBillers(), () => client.getPaymentItems("EXAMPLE"),
      () => client.validateCustomer("EXAMPLE", "CODE"),
      () => client.pay({ customerId: "EXAMPLE", paymentCode: "CODE", reference: "TEST-01", amount: 1000 }),
      () => client.getTransaction("TEST-01"),
    ]) {
      await assert.rejects(invoke(), error => error instanceof BillsProviderError && error.kind === "disabled");
    }
    assert.equal(calls, 0);
  }
});
