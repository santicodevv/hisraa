import "server-only";

export const INTERNAL_API_KEY_HEADER = "X-Internal-Api-Key";

export function getApiBaseUrl(env: Record<string, string | undefined> = process.env): string {
  return (env.API_BASE_URL ?? "http://localhost:5080").trim().replace(/\/$/, "");
}

/**
 * Cabeceras que identifican al BFF ante la API (clave interna compartida).
 * Solo servidor: la clave nunca llega al navegador ni se registra en logs.
 */
export function internalApiHeaders(
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const key = env.INTERNAL_API_KEY?.trim();
  return key ? { [INTERNAL_API_KEY_HEADER]: key } : {};
}

/** Elimina una clave interna enviada por el cliente y aplica la del servidor. */
export function applyInternalApiKey(
  headers: Headers,
  env: Record<string, string | undefined> = process.env,
): Headers {
  headers.delete(INTERNAL_API_KEY_HEADER);
  for (const [name, value] of Object.entries(internalApiHeaders(env))) headers.set(name, value);
  return headers;
}
