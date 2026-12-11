export const MAX_MULTIPART_BODY_BYTES = 22 * 1024 * 1024;

// Vercel limita el cuerpo de las funciones a 4.5 MB. Cargas mayores requieren subida directa a
// almacenamiento con URL prefirmada (pendiente); mientras tanto se rechaza con un 413 claro.
export const VERCEL_MAX_BODY_BYTES = 4 * 1024 * 1024;

export function getMaxProxiedBodyBytes(
  env: Record<string, string | undefined> = process.env,
): number {
  return env.VERCEL === "1" ? VERCEL_MAX_BODY_BYTES : MAX_MULTIPART_BODY_BYTES;
}

export function bodyLimitDetail(env: Record<string, string | undefined> = process.env): string {
  return env.VERCEL === "1"
    ? "El archivo supera el límite de 4 MB permitido en este entorno. Reduzca su tamaño e inténtelo de nuevo."
    : "La carga supera el tamaño máximo permitido.";
}

export class BffBodyTooLargeError extends Error {}

export async function readBoundedBody(
  request: Request,
  maximumBytes: number,
): Promise<ArrayBuffer> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maximumBytes) {
    throw new BffBodyTooLargeError();
  }
  if (!request.body) return new ArrayBuffer(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      length += result.value.byteLength;
      if (length > maximumBytes) {
        await reader.cancel();
        throw new BffBodyTooLargeError();
      }
      chunks.push(result.value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body.buffer;
}
