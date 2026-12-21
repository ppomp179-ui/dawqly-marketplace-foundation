import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

type AuthModule = typeof import("./auth-context");
type AuthValue = Pick<
  ReturnType<AuthModule["useAuth"]>,
  "status" | "user" | "signIn" | "signOut"
>;

let authModule: AuthModule;
let currentAuth: AuthValue | null = null;

const OLD_USER_ID = "10000000-0000-4000-8000-000000000001";
const NEW_USER_ID = "10000000-0000-4000-8000-000000000002";

function makeSession(userId: string, email: string, expiresAt: number) {
  return {
    access_token: `header.${btoa(JSON.stringify({ sub: userId, role: "authenticated" }))}.signature`,
    refresh_token: `refresh-token-for-${userId}-long-enough`,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expiresAt,
    user: { id: userId, email },
  };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function ContextProbe() {
  currentAuth = authModule.useAuth();
  return null;
}

function renderProvider() {
  const Provider = authModule.AuthProvider;
  return render(
    <Provider>
      <ContextProbe />
    </Provider>,
  );
}

beforeAll(async () => {
  vi.stubEnv("VITE_DAWQLY_AUTH_MODE", "live");
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_context_test_key");
  authModule = await import("./auth-context");
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  currentAuth = null;
  vi.unstubAllGlobals();
});

describe("AuthProvider operation ordering", () => {
  it("does not let a delayed session restore overwrite a newer sign-in", async () => {
    const now = Math.floor(Date.now() / 1000);
    const expiredOldSession = makeSession(OLD_USER_ID, "old@example.com", now - 5);
    const refreshedOldSession = makeSession(OLD_USER_ID, "old@example.com", now + 3600);
    const newSession = makeSession(NEW_USER_ID, "new@example.com", now + 3600);
    window.sessionStorage.setItem("dawqly-auth-session", JSON.stringify(expiredOldSession));

    const refreshResponse = deferred<Response>();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(() => refreshResponse.promise)
      .mockResolvedValueOnce(jsonResponse(newSession));
    vi.stubGlobal("fetch", fetcher);

    const view = renderProvider();
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));

    await act(async () => {
      await currentAuth?.signIn("new@example.com", "a-valid-password");
    });

    expect(currentAuth?.user?.id).toBe(NEW_USER_ID);
    expect(currentAuth?.status).toBe("signed-in");

    await act(async () => {
      refreshResponse.resolve(jsonResponse(refreshedOldSession));
      await refreshResponse.promise;
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(currentAuth?.user?.id).toBe(NEW_USER_ID);
    const stored = JSON.parse(window.sessionStorage.getItem("dawqly-auth-session") ?? "null");
    expect(stored?.user?.id).toBe(NEW_USER_ID);
    view.unmount();
  });

  it("does not restore a session after the user signs out while refresh is pending", async () => {
    const now = Math.floor(Date.now() / 1000);
    const expiredSession = makeSession(OLD_USER_ID, "old@example.com", now - 5);
    const lateRefresh = makeSession(OLD_USER_ID, "old@example.com", now + 3600);
    window.sessionStorage.setItem("dawqly-auth-session", JSON.stringify(expiredSession));

    const refreshResponse = deferred<Response>();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(() => refreshResponse.promise)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetcher);

    const view = renderProvider();
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));

    await act(async () => {
      await currentAuth?.signOut();
    });

    expect(currentAuth?.user).toBeNull();
    expect(currentAuth?.status).toBe("signed-out");
    expect(window.sessionStorage.getItem("dawqly-auth-session")).toBeNull();

    await act(async () => {
      refreshResponse.resolve(jsonResponse(lateRefresh));
      await refreshResponse.promise;
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(currentAuth?.user).toBeNull();
    expect(currentAuth?.status).toBe("signed-out");
    expect(window.sessionStorage.getItem("dawqly-auth-session")).toBeNull();
    view.unmount();
  });
});
