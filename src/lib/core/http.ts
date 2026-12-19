export async function readErrorDetail(
  response: Response,
): Promise<{ message: string | null; code: string | null }> {
  try {
    const body = (await response.json()) as { message?: unknown; code?: unknown };
    return {
      message: typeof body.message === "string" && body.message.trim() ? body.message.trim() : null,
      code: typeof body.code === "string" && body.code.trim() ? body.code.trim() : null,
    };
  } catch {
    return { message: null, code: null };
  }
}

export async function errorSuffix(response: Response): Promise<string> {
  try {
    const text = await response.text();
    const parsed = JSON.parse(text) as { message?: unknown };
    if (typeof parsed.message !== "string") return "";
    const message = parsed.message.replace(/\s+/g, " ").trim().slice(0, 300);
    return message ? `: ${message}` : "";
  } catch {
    return "";
  }
}

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "HttpError";
  }
}

type JsonOptions = RequestInit & {
  fetchImpl?: typeof fetch;
  networkError?: (cause: unknown) => Error;
  responseError?: (response: Response) => Promise<Error>;
};

export async function fetchJson<T = unknown>(
  url: string | URL,
  { fetchImpl = fetch, networkError, responseError, ...options }: JsonOptions = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetchImpl(url, options);
  } catch (error) {
    throw networkError ? networkError(error) : error;
  }
  if (response.ok) return response.json();
  if (responseError) throw await responseError(response);
  throw new HttpError(response.status, `HTTP ${response.status}${await errorSuffix(response)}`);
}
