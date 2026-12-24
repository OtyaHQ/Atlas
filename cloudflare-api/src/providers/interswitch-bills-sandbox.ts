/**
 * Retired bill-payment adapter. Physical provider SIM channels are outside
 * Otya/Atlas. Preserve the old import contract without storing credentials,
 * forwarding requests or enabling any sandbox or production bill operation.
 */
export const INTERSWITCH_BILLS_SANDBOX_BASE =
  "https://sandbox.interswitchng.com/marketplace-routing/api";
export type BillsApiEnvelope<T = unknown> = Record<string, unknown> & {
  success?: boolean; code?: string; message?: string; data?: T;
};
export type BillsClientOptions = {
  accessToken: string;
  fetchImpl?: typeof fetch;
  allowSandboxPaymentSubmission?: boolean;
  timeoutMs?: number;
};
export class BillsProviderError extends Error {
  readonly kind: "disabled" | "transport" | "http" | "invalid_response";
  readonly httpStatus?: number;
  constructor(kind: BillsProviderError["kind"], message: string, httpStatus?: number) {
    super(message);
    this.name = "BillsProviderError";
    this.kind = kind;
    this.httpStatus = httpStatus;
  }
}
export class InterSwitchBillsSandboxClient {
  constructor(_options: BillsClientOptions) {}
  private async disabled(): Promise<BillsApiEnvelope> {
    throw new BillsProviderError("disabled", "Bill transactions are outside Otya and Atlas.");
  }
  getBillers(): Promise<BillsApiEnvelope> { return this.disabled(); }
  getPaymentItems(_billerId: string | number): Promise<BillsApiEnvelope> { return this.disabled(); }
  validateCustomer(_customerId: string, _paymentCode: string): Promise<BillsApiEnvelope> { return this.disabled(); }
  pay(_input: { customerId: string; paymentCode: string; reference: string; amount: number }): Promise<BillsApiEnvelope> {
    return this.disabled();
  }
  getTransaction(_requestReference: string): Promise<BillsApiEnvelope> { return this.disabled(); }
}
