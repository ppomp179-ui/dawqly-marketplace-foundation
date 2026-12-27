import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  signIn: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  requestPasswordReset: vi.fn(),
  completePasswordReset: vi.fn(),
  discardPasswordRecovery: vi.fn(),
}));

vi.mock("@/contexts/auth-context", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("@/components/auth/customer-account-panel", () => ({
  CustomerAccountPanel: () => null,
}));

import { AccountDialog } from "@/components/auth/account-dialog";
import { LocaleProvider } from "@/contexts/locale-context";
import { AuthError } from "@/lib/auth-client";

function authValue(overrides: Record<string, unknown> = {}) {
  return {
    status: "signed-out" as const,
    user: null,
    authConfig: {
      url: "https://example.supabase.co",
      publishableKey: "sb_publishable_test",
    },
    accessToken: null,
    signIn: mocks.signIn,
    signUp: mocks.signUp,
    signInAnonymously: vi.fn(),
    signOut: mocks.signOut,
    recoveryPending: false,
    requestPasswordReset: mocks.requestPasswordReset,
    completePasswordReset: mocks.completePasswordReset,
    discardPasswordRecovery: mocks.discardPasswordRecovery,
    ...overrides,
  };
}

function renderAccount(overrides: Record<string, unknown> = {}) {
  mocks.useAuth.mockReturnValue(authValue(overrides));
  return render(
    <LocaleProvider>
      <AccountDialog />
    </LocaleProvider>,
  );
}

describe("AccountDialog password recovery", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("requests a reset link from the signed-out dialog and shows a neutral confirmation", async () => {
    mocks.requestPasswordReset.mockResolvedValueOnce(undefined);
    renderAccount();

    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول" }));
    fireEvent.click(screen.getByRole("button", { name: "نسيت كلمة المرور؟" }));
    expect(screen.queryByLabelText("كلمة المرور")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), {
      target: { value: "customer@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "إرسال رابط إعادة التعيين" }));

    await waitFor(() => {
      expect(mocks.requestPasswordReset).toHaveBeenCalledWith("customer@example.test");
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "إذا كان هذا البريد مسجلاً لدينا فسيصلك رابط لإعادة تعيين كلمة المرور",
    );

    fireEvent.click(screen.getByRole("button", { name: "العودة لتسجيل الدخول" }));
    expect(screen.getByRole("button", { name: "دخول آمن" })).toBeInTheDocument();
  });

  it("opens the recovery form when a recovery link is active and sets the new password", async () => {
    mocks.completePasswordReset.mockResolvedValueOnce(undefined);
    renderAccount({ recoveryPending: true });

    expect(await screen.findByLabelText("كلمة المرور الجديدة")).toBeInTheDocument();
    expect(screen.queryByLabelText("البريد الإلكتروني")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("كلمة المرور الجديدة"), {
      target: { value: "NewPassword123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "حفظ كلمة المرور وتسجيل الدخول" }));

    await waitFor(() => {
      expect(mocks.completePasswordReset).toHaveBeenCalledWith("NewPassword123");
    });
  });

  it("shows the Auth error when the recovery link is rejected", async () => {
    mocks.completePasswordReset.mockRejectedValueOnce(
      new AuthError(
        "رابط إعادة التعيين غير صالح أو منتهي الصلاحية. اطلب رابطاً جديداً.",
        "invalid",
      ),
    );
    renderAccount({ recoveryPending: true });

    fireEvent.change(screen.getByLabelText("كلمة المرور الجديدة"), {
      target: { value: "NewPassword123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "حفظ كلمة المرور وتسجيل الدخول" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "رابط إعادة التعيين غير صالح أو منتهي الصلاحية",
    );
  });

  it("lets the visitor cancel an active recovery link and return to sign in", async () => {
    renderAccount({ recoveryPending: true });

    fireEvent.click(screen.getByRole("button", { name: "إلغاء والعودة لتسجيل الدخول" }));

    expect(mocks.discardPasswordRecovery).toHaveBeenCalledTimes(1);
  });

  it("renders the recovery labels in English when the locale is English", async () => {
    window.localStorage.setItem("dawqly-locale", "en");
    renderAccount({ recoveryPending: true });

    expect(await screen.findByLabelText("New password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save password and sign in" })).toBeInTheDocument();
  });
});
