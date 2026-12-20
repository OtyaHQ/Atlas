/**
 * Quickteller Business OAuth + transaction-status client.
 *
 * This adapter is isolated from the InterSwitch Marketplace Routing Bills API.
 * It can obtain a sandbox OAuth token and requery an existing transaction.
 * It intentionally has no payment-initiation, refund, payout, or wallet method.
 *
 * Do not log credentials, Authorization headers, access tokens, request bodies,
 * or raw provider exceptions. Never pass credentials from a browser/mobile app.
 */

export const QUICKTELLER_SANDBOX_TOKEN_URL =
  "https://passport-sandbox.interswitchng.com/passport/oauth/token";
export const QUICKTELLER_SANDBOX_STATUS_URL =
  "https://sandbox.interswitchng.com/api/v3/purchases";

const MAX_PROVIDER_RESPONSE_BYTES = 64 * 1024;

export type QuicktellerSandboxOptions = {
  clientId: string;
  clientSecret: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
};

export type QuicktellerStatusResult = {
  status: "CONFIRMED_SUCCESS" | "NOT_CONFIRMED";
  responseCode: string;
  amountMatched: boolean;
};

type TokenPayload = {
  access_token?: unknown;
  token_type?: unknown;
  expires_in?: unknown;
};

type TransactionPayload = {
  ResponseCode?: unknown;
  responseCode?: unknown;
  Amount?: unknown;
  amount?: unknown;
};

export class QuicktellerBusinessError extends Error {
  readonly kind: "configuration" | "transport" | "http" | "invalid_response";
  readonly httpStatus?: number;

  constructor(
    kind: QuicktellerBusinessError["kind"],
    message: string,
    httpStatus?: number
  ) {
    super(message);
    this.name = "QuicktellerBusinessError";
    this.kind = kind;
    this.httpStatus = httpStatus;
  }
}

function requiredText(value: unknown, field: string, max = 2048): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new QuicktellerBusinessError("configuration", `Invalid ${field} configuration.`);
  }
  return value.trim();
}

function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export class QuicktellerBusinessSandboxClient {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly now: () => number;
  private accessToken?: string;
  private tokenExpiresAt = 0;
  private tokenRequest?: Promise<string>;

  constructor(options: QuicktellerSandboxOptions) {
    this.clientId = requiredText(options.clientId, "client ID");
    this.clientSecret = requiredText(options.clientSecret, "client secret");
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 8000;
    this.now = options.now ?? Date.now;

    if (!Number.isSafeInteger(this.timeoutMs) || this.timeoutMs < 1000 || this.timeoutMs > 30000) {
      throw new QuicktellerBusinessError("configuration", "timeoutMs must be between 1000 and 30000.");
    }
  }

  /**
   * Requests and caches a sandbox OAuth token. Concurrent callers share one
   * in-flight token request. Expired tokens are never reused.
   */
  async getAccessToken(): Promise<string> {
    if (this.accessToken && this.now() < this.tokenExpiresAt) return this.accessToken;
    if (this.tokenRequest) return this.tokenRequest;

    this.tokenRequest = this.requestAccessToken();
    try {
      return await this.tokenRequest;
    } finally {
      this.tokenRequest = undefined;
    }
  }

  /**
   * Read-only transaction requery. The provider API documents amount in major
   * denomination for this status endpoint. The caller must supply the exact
   * amount originally submitted; no minor/major conversion is guessed here.
   */
  async getTransactionStatus(
    transactionRef: string,
    amountMajor: number
  ): Promise<QuicktellerStatusResult> {
    const reference = requiredText(transactionRef, "transaction reference", 128);
    if (!Number.isFinite(amountMajor) || amountMajor <= 0 || amountMajor > Number.MAX_SAFE_INTEGER) {
      throw new QuicktellerBusinessError("configuration", "Invalid transaction amount.");
    }

    const token = await this.getAccessToken();
    // Interswitch documents amount and transactionRef as request headers,
    // not query parameters. Amount is in the major denomination for this
    // status endpoint (distinct from Web Checkout's minor-unit create amount).
    const payload = await this.fetchJson(QUICKTELLER_SANDBOX_STATUS_URL, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        amount: String(amountMajor),
        transactionRef: reference
      },
      redirect: "error"
    });

    if (!isRecord(payload)) {
      throw new QuicktellerBusinessError("invalid_response", "Quickteller sandbox returned an unexpected response.");
    }

    const transaction = payload as TransactionPayload;
    const rawCode = transaction.ResponseCode ?? transaction.responseCode;
    const rawAmount = transaction.Amount ?? transaction.amount;
    const responseCode = typeof rawCode === "string" ? rawCode : "";
    const returnedAmount = typeof rawAmount === "number" ? rawAmount
      : typeof rawAmount === "string" && rawAmount.trim() ? Number(rawAmount) : NaN;
    const amountMatched = Number.isFinite(returnedAmount) && returnedAmount === amountMajor;

    return {
      status: responseCode === "00" && amountMatched ? "CONFIRMED_SUCCESS" : "NOT_CONFIRMED",
      responseCode,
      amountMatched
    };
  }

  private async requestAccessToken(): Promise<string> {
    const authorization = "Basic " + encodeBase64Utf8(`${this.clientId}:${this.clientSecret}`);
    const form = new URLSearchParams({ grant_type: "client_credentials" });

    const payload = await this.fetchJson(
      `${QUICKTELLER_SANDBOX_TOKEN_URL}?grant_type=client_credentials`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: authorization,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: form.toString(),
        redirect: "error"
      }
    );

    if (!isRecord(payload)) {
      throw new QuicktellerBusinessError("invalid_response", "Quickteller sandbox authentication returned an unexpected response.");
    }

    const data = payload as TokenPayload;
    const token = typeof data.access_token === "string" ? data.access_token.trim() : "";
    const tokenType = typeof data.token_type === "string" ? data.token_type.trim().toLowerCase() : "";
    const expiresIn = data.expires_in;

    if (!token || token.length > 16384 || (tokenType && tokenType !== "bearer") ||
        !Number.isSafeInteger(expiresIn) || Number(expiresIn) <= 0 || Number(expiresIn) > 86400) {
      throw new QuicktellerBusinessError("invalid_response", "Quickteller sandbox authentication returned invalid token metadata.");
    }

    // Refresh one minute early where possible; short-lived tokens are not cached.
    const safetyWindowMs = Math.min(60000, Math.floor(Number(expiresIn) * 100));
    this.accessToken = token;
    this.tokenExpiresAt = this.now() + (Number(expiresIn) * 1000) - safetyWindowMs;
    return token;
  }

  /** The deadline covers headers and the entire bounded response body. */
  private async fetchJson(input: string, init: RequestInit): Promise<unknown> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new QuicktellerBusinessError("transport", "Quickteller sandbox request failed or timed out."));
      }, this.timeoutMs);
    });
    const responseBody = async (): Promise<unknown> => {
      const response = await this.fetchImpl(input, { ...init, signal: controller.signal });
      if (controller.signal.aborted) {
        void response.body?.cancel().catch(() => {});
        throw new QuicktellerBusinessError("transport", "Quickteller sandbox request failed or timed out.");
      }
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw new QuicktellerBusinessError("http", `Quickteller sandbox returned HTTP ${response.status}.`, response.status);
      }
      if (!response.body || Number(response.headers.get("Content-Length")) > MAX_PROVIDER_RESPONSE_BYTES) {
        void response.body?.cancel().catch(() => {});
        throw new QuicktellerBusinessError("invalid_response", "Quickteller sandbox returned an invalid response size.");
      }
      reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let size = 0;
      let body = "";
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > MAX_PROVIDER_RESPONSE_BYTES) {
            throw new QuicktellerBusinessError("invalid_response", "Quickteller sandbox returned an invalid response size.");
          }
          body += decoder.decode(value, { stream: true });
        }
        body += decoder.decode();
        return JSON.parse(body);
      } catch (error) {
        if (controller.signal.aborted || error instanceof QuicktellerBusinessError) throw error;
        throw new QuicktellerBusinessError("invalid_response", "Quickteller sandbox returned invalid JSON.");
      }
    };
    try {
      return await Promise.race([responseBody(), timeout]);
    } catch (error) {
      if (error instanceof QuicktellerBusinessError) throw error;
      // Never expose provider exception detail; it may include request headers.
      throw new QuicktellerBusinessError("transport", "Quickteller sandbox request failed or timed out.");
    } finally {
      clearTimeout(timer);
      if (reader) void reader.cancel().catch(() => {});
    }
  }
}
