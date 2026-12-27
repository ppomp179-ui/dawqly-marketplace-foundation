import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  AuthError,
  clearStoredAuthSession,
  getAuthConfig,
  getBrowserAuthStorage,
  isSessionExpiring,
  readStoredAuthSession,
  readPasswordRecoverySessionFromHash,
  refreshAuthSession,
  requestPasswordResetEmail,
  signInWithPassword,
  signInAnonymously as createAnonymousSession,
  isGuestCheckoutEnabled,
  signOutFromAuth,
  signUpWithEmail,
  updatePasswordWithRecovery,
  writeStoredAuthSession,
  type AuthConfig,
  type AuthSession,
  type AuthUser,
  type SignUpResult,
} from "@/lib/auth-client";

type AuthStatus = "disabled" | "loading" | "signed-out" | "signed-in";

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  authConfig: AuthConfig | null;
  accessToken: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: {
    email: string;
    password: string;
    displayName: string;
  }) => Promise<SignUpResult>;
  signInAnonymously: (captchaToken: string) => Promise<void>;
  signOut: () => Promise<void>;
  recoveryPending: boolean;
  requestPasswordReset: (email: string) => Promise<void>;
  completePasswordReset: (password: string) => Promise<void>;
  discardPasswordRecovery: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const authConfig = getAuthConfig(
  {
    VITE_DAWQLY_AUTH_MODE: import.meta.env["VITE_DAWQLY_AUTH_MODE"],
    VITE_SUPABASE_URL: import.meta.env["VITE_SUPABASE_URL"],
    VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
    VITE_SUPABASE_ANON_KEY: import.meta.env["VITE_SUPABASE_ANON_KEY"],
  },
  { isDev: import.meta.env.DEV },
);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(authConfig ? "loading" : "disabled");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [recoverySession, setRecoverySession] = useState<AuthSession | null>(() => {
    if (!authConfig || typeof window === "undefined") return null;
    return readPasswordRecoverySessionFromHash(window.location.hash);
  });
  const operationRef = useRef(0);
  const refreshInFlightRef = useRef<Promise<void> | null>(null);

  const storeSession = useCallback((nextSession: AuthSession) => {
    operationRef.current += 1;
    writeStoredAuthSession(getBrowserAuthStorage(), nextSession);
    setSession(nextSession);
    setStatus("signed-in");
  }, []);

  const discardSession = useCallback(() => {
    operationRef.current += 1;
    clearStoredAuthSession(getBrowserAuthStorage());
    setSession(null);
    setStatus(authConfig ? "signed-out" : "disabled");
  }, []);

  const beginAuthOperation = useCallback(() => {
    const operation = ++operationRef.current;
    // If initial restoration is still pending, a new user action supersedes it.
    // Drop the stale persisted token and leave the provider in a stable signed-out state.
    if (status === "loading") {
      clearStoredAuthSession(getBrowserAuthStorage());
      setSession(null);
      setStatus("signed-out");
    }
    return operation;
  }, [status]);

  const refreshCurrentSession = useCallback(async () => {
    if (!authConfig) return;
    if (refreshInFlightRef.current) return refreshInFlightRef.current;

    const current = session ?? readStoredAuthSession(getBrowserAuthStorage());
    if (!current || !isSessionExpiring(current)) return;

    const operation = operationRef.current;
    const refreshTask = (async () => {
      try {
        const refreshed = await refreshAuthSession(authConfig, current.refresh_token);
        if (operationRef.current === operation) storeSession(refreshed);
      } catch {
        if (operationRef.current === operation) discardSession();
      }
    })();

    refreshInFlightRef.current = refreshTask;
    try {
      await refreshTask;
    } finally {
      if (refreshInFlightRef.current === refreshTask) {
        refreshInFlightRef.current = null;
      }
    }
  }, [discardSession, session, storeSession]);

  useEffect(() => {
    if (!authConfig) return;
    const config = authConfig;
    let active = true;

    async function restore() {
      // A delayed restore must not overwrite a newer sign-in/sign-out operation.
      const operation = operationRef.current;
      const storage = getBrowserAuthStorage();
      const saved = readStoredAuthSession(storage);
      if (!saved) {
        if (active && operationRef.current === operation) setStatus("signed-out");
        return;
      }

      if (!isSessionExpiring(saved)) {
        if (active && operationRef.current === operation) {
          setSession(saved);
          setStatus("signed-in");
        }
        return;
      }

      try {
        const refreshed = await refreshAuthSession(config, saved.refresh_token);
        if (active && operationRef.current === operation) storeSession(refreshed);
      } catch {
        if (active && operationRef.current === operation) discardSession();
      }
    }

    void restore();
    return () => {
      active = false;
    };
  }, [discardSession, storeSession]);

  useEffect(() => {
    if (!authConfig || status !== "signed-in") return;

    function onFocus() {
      void refreshCurrentSession();
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") void refreshCurrentSession();
    }

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refreshCurrentSession, status]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!authConfig) {
        throw new AuthError("تسجيل الحسابات غير مفعّل في إعدادات المشروع.", "disabled");
      }
      const operation = beginAuthOperation();
      const nextSession = await signInWithPassword(authConfig, email, password);
      if (operationRef.current === operation) storeSession(nextSession);
    },
    [beginAuthOperation, storeSession],
  );

  const signInAnonymously = useCallback(
    async (captchaToken: string) => {
      if (!authConfig) {
        throw new AuthError("تسجيل الدخول كضيف غير مهيأ في إعدادات المشروع.", "disabled");
      }
      if (
        !isGuestCheckoutEnabled({
          VITE_DAWQLY_GUEST_CHECKOUT: import.meta.env["VITE_DAWQLY_GUEST_CHECKOUT"],
          VITE_DAWQLY_TURNSTILE_SITE_KEY: import.meta.env["VITE_DAWQLY_TURNSTILE_SITE_KEY"],
        })
      ) {
        throw new AuthError("تسجيل الدخول كضيف غير مفعّل أو أن الحماية غير مهيأة.", "disabled");
      }
      const operation = beginAuthOperation();
      const nextSession = await createAnonymousSession(authConfig, captchaToken);
      if (operationRef.current === operation) storeSession(nextSession);
    },
    [beginAuthOperation, storeSession],
  );

  const signUp = useCallback(
    async (input: { email: string; password: string; displayName: string }) => {
      if (!authConfig) {
        throw new AuthError("تسجيل الحسابات غير مفعّل في إعدادات المشروع.", "disabled");
      }
      const operation = beginAuthOperation();
      const result = await signUpWithEmail(authConfig, {
        ...input,
        ...(typeof window !== "undefined" ? { emailRedirectTo: window.location.origin } : {}),
      });
      if (result.session && operationRef.current === operation) storeSession(result.session);
      return result;
    },
    [beginAuthOperation, storeSession],
  );

  const signOut = useCallback(async () => {
    const current = session ?? readStoredAuthSession(getBrowserAuthStorage());
    discardSession();
    if (!authConfig || !current) return;
    try {
      await signOutFromAuth(authConfig, current.access_token);
    } catch {
      // Local credentials are cleared even if the remote logout endpoint is unavailable.
    }
  }, [discardSession, session]);

  const requestPasswordReset = useCallback(async (email: string) => {
    if (!authConfig) {
      throw new AuthError("خدمة الحسابات غير مفعّلة في إعدادات المشروع.", "disabled");
    }
    await requestPasswordResetEmail(
      authConfig,
      email,
      typeof window !== "undefined" ? { redirectTo: window.location.origin } : {},
    );
  }, []);

  const completePasswordReset = useCallback(
    async (password: string) => {
      if (!authConfig) {
        throw new AuthError("خدمة الحسابات غير مفعّلة في إعدادات المشروع.", "disabled");
      }
      const current =
        recoverySession ??
        (typeof window !== "undefined"
          ? readPasswordRecoverySessionFromHash(window.location.hash)
          : null);
      if (!current) {
        throw new AuthError(
          "رابط إعادة التعيين غير صالح أو منتهي الصلاحية. اطلب رابطاً جديداً.",
          "invalid",
        );
      }
      const updatedUser = await updatePasswordWithRecovery(
        authConfig,
        current.access_token,
        password,
      );
      if (typeof window !== "undefined" && window.history?.replaceState) {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
      }
      setRecoverySession(null);
      storeSession({ ...current, user: { ...current.user, ...updatedUser } });
    },
    [recoverySession, storeSession],
  );

  const discardPasswordRecovery = useCallback(() => {
    if (typeof window !== "undefined" && window.history?.replaceState) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
    setRecoverySession(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user: session?.user ?? null,
      authConfig,
      accessToken: session?.access_token ?? null,
      signIn,
      signUp,
      signInAnonymously,
      signOut,
      recoveryPending: recoverySession !== null,
      requestPasswordReset,
      completePasswordReset,
      discardPasswordRecovery,
    }),
    [
      completePasswordReset,
      discardPasswordRecovery,
      requestPasswordReset,
      recoverySession,
      signIn,
      signInAnonymously,
      signOut,
      signUp,
      session,
      status,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
