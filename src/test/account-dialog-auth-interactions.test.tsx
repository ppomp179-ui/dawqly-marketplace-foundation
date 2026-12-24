import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  signIn: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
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

const signedOutAuth = {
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
};

function renderAccount(status: "signed-out" | "signed-in" = "signed-out") {
  mocks.useAuth.mockReturnValue(
    status === "signed-in"
      ? {
          ...signedOutAuth,
          status,
          user: {
            id: "a4100000-0000-4000-8000-000000000001",
            email: "customer@example.test",
            is_anonymous: false,
          },
          accessToken: "synthetic-access-token",
        }
      : signedOutAuth,
  );

  return render(
    <LocaleProvider>
      <AccountDialog />
    </LocaleProvider>,
  );
}

describe("AccountDialog authenticated interactions", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("submits the sign-in form and reports success", async () => {
    mocks.signIn.mockResolvedValueOnce(undefined);
    renderAccount();

    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول" }));
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), {
      target: { value: "customer@example.test" },
    });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), {
      target: { value: "SyntheticPassword123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "دخول آمن" }));

    await waitFor(() => {
      expect(mocks.signIn).toHaveBeenCalledWith(
        "customer@example.test",
        "SyntheticPassword123",
      );
    });
    expect(await screen.findByRole("status")).toHaveTextContent("تم تسجيل الدخول");
  });

  it("submits sign-up details and explains email confirmation", async () => {
    mocks.signUp.mockResolvedValueOnce({ session: null, requiresEmailConfirmation: true });
    renderAccount();

    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول" }));
    fireEvent.click(screen.getByRole("button", { name: "ليس لديك حساب؟ أنشئ حسابًا" }));
    fireEvent.change(screen.getByLabelText("الاسم"), {
      target: { value: "Customer Test" },
    });
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), {
      target: { value: "new-customer@example.test" },
    });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), {
      target: { value: "SyntheticPassword123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "إنشاء الحساب" }));

    await waitFor(() => {
      expect(mocks.signUp).toHaveBeenCalledWith({
        email: "new-customer@example.test",
        password: "SyntheticPassword123",
        displayName: "Customer Test",
      });
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "تم إنشاء الحساب. افحص بريدك الإلكتروني لتأكيده، ثم ارجع لتسجيل الدخول.",
    );
  });

  it("shows a safe authentication error without exposing raw exception details", async () => {
    mocks.signIn.mockRejectedValueOnce(new AuthError("بيانات الدخول غير صحيحة.", "invalid_credentials"));
    renderAccount();

    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول" }));
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), {
      target: { value: "customer@example.test" },
    });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), {
      target: { value: "WrongPassword123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "دخول آمن" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("بيانات الدخول غير صحيحة.");
    expect(screen.queryByText(/invalid_credentials/)).not.toBeInTheDocument();
  });

  it("calls sign-out from the signed-in account panel and confirms the action", async () => {
    mocks.signOut.mockResolvedValueOnce(undefined);
    renderAccount("signed-in");

    fireEvent.click(screen.getByRole("button", { name: "حسابي" }));
    expect(screen.getByText("customer@example.test")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "تسجيل الخروج" }));

    await waitFor(() => expect(mocks.signOut).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "تم تسجيل الخروج من هذا الجهاز.",
    );
  });
});
