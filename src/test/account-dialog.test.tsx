import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AccountDialog } from "@/components/auth/account-dialog";
import { AuthProvider } from "@/contexts/auth-context";
import { LocaleProvider } from "@/contexts/locale-context";

describe("customer account dialog", () => {
  it("keeps account actions disabled in the default demo runtime", () => {
    render(
      <LocaleProvider>
        <AuthProvider>
          <AccountDialog />
        </AuthProvider>
      </LocaleProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول" }));

    expect(screen.getByRole("status")).toHaveTextContent(
      "خدمة الحسابات غير مفعّلة في بيئة التشغيل الحالية",
    );
    expect(screen.queryByLabelText("البريد الإلكتروني")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("كلمة المرور")).not.toBeInTheDocument();
  });
});
