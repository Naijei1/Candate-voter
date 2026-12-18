export function normalizeBasePath(value: string | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed === "/") return "";
  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeadingSlash.replace(/\/+$/, "");
}

export function basePathFromEnv(
  env?: Record<string, string | undefined>,
): string {
  return normalizeBasePath(env ? env.NEXT_PUBLIC_BASE_PATH : process.env.NEXT_PUBLIC_BASE_PATH);
}

export function withBasePath(
  path: string,
  env?: Record<string, string | undefined>,
): string {
  const base = basePathFromEnv(env);
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${base}${suffix}`;
}
