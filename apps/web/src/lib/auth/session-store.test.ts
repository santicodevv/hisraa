import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
const fakeRedis = {
  get: vi.fn(async (key: string) => store.get(key) ?? null),
  set: vi.fn(async (key: string, value: string, ...args: unknown[]) => {
    if (args.includes("NX") && store.has(key)) return null;
    store.set(key, value);
    return "OK";
  }),
  del: vi.fn(async (key: string) => (store.delete(key) ? 1 : 0)),
  pttl: vi.fn(async () => 60_000),
  smembers: vi.fn(async () => []),
  srem: vi.fn(async () => 0),
  multi: vi.fn(() => ({ del: vi.fn(), exec: vi.fn(async () => []) })),
};

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/auth/redis", () => ({ getRedisClient: () => fakeRedis }));
vi.mock("@/lib/auth/crypto", () => ({
  encryptJson: (value: unknown) => JSON.stringify(value),
  decryptJson: (value: string) => JSON.parse(value),
  generateSecureId: () => Math.random().toString(36).slice(2),
}));
const refreshBackendTokens = vi.fn();
vi.mock("@/lib/auth/backend-auth", () => ({
  refreshBackendTokens: (token: string) => refreshBackendTokens(token),
}));

const { getValidSessionById } = await import("./session-store");

function seedSession(sessionId: string) {
  const now = Date.now();
  const session = {
    sessionId,
    user: { sub: "u1", name: "Test", email: "test@example.test" },
    tokens: {
      accessToken: "old-access",
      refreshToken: "old-refresh",
      accessTokenExpiresAt: now + 5_000,
    },
    csrfToken: "csrf",
    createdAt: now - 60_000,
    lastActivityAt: now - 1_000,
    expiresAt: now + 3_600_000,
    host: "colegio-a.test.localhost",
  };
  for (const key of [...store.keys()]) store.delete(key);
  return session;
}

describe("getValidSessionById token refresh", () => {
  beforeEach(() => {
    refreshBackendTokens.mockReset();
  });

  it("rotates the refresh token once when many requests arrive together", async () => {
    const session = seedSession("s1");
    // Seed the session under whatever key the module reads first.
    fakeRedis.get.mockImplementationOnce(async (key: string) => {
      store.set(key, JSON.stringify(session));
      return store.get(key)!;
    });
    let release!: () => void;
    refreshBackendTokens.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () =>
            resolve({
              accessToken: "new-access",
              refreshToken: "new-refresh",
              accessTokenExpiresAtUtc: new Date(Date.now() + 900_000).toISOString(),
            });
        }),
    );

    const first = getValidSessionById("s1");
    await vi.waitFor(() => expect(refreshBackendTokens).toHaveBeenCalledTimes(1));
    const others = Array.from({ length: 5 }, () => getValidSessionById("s1"));
    release();

    const results = await Promise.all([first, ...others]);
    expect(refreshBackendTokens).toHaveBeenCalledTimes(1);
    for (const result of results) expect(result?.tokens.refreshToken).toBe("new-refresh");
  });

  it("revokes the session when the backend rejects the refresh", async () => {
    const session = seedSession("s2");
    fakeRedis.get.mockImplementationOnce(async (key: string) => {
      store.set(key, JSON.stringify(session));
      return store.get(key)!;
    });
    refreshBackendTokens.mockResolvedValue(null);

    await expect(getValidSessionById("s2")).resolves.toBeNull();
  });
});
