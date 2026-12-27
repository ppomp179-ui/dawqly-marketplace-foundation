import { useEffect, useState, type FormEvent } from "react";
import { UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import { AuthError } from "@/lib/auth-client";
import { CustomerAccountPanel } from "@/components/auth/customer-account-panel";

type AccountDialogProps = { compact?: boolean };

export function AccountDialog({ compact = false }: AccountDialogProps) {
  const { locale } = useLocale();
  const {
    status,
    user,
    signIn,
    signUp,
    signOut,
    recoveryPending,
    requestPasswordReset,
    completePasswordReset,
    discardPasswordRecovery,
  } = useAuth();
  const isArabic = locale === "ar";
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"sign-in" | "sign-up" | "reset">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!recoveryPending) return;
    setMessage("");
    setError("");
    setOpen(true);
  }, [recoveryPending]);

  const copy = isArabic
    ? {
        account: "حسابي",
        signIn: "تسجيل الدخول",
        signUp: "إنشاء حساب",
        signOut: "تسجيل الخروج",
        title: "حساب ذوقلي",
        description: "أنشئ حسابًا أو سجل الدخول لمتابعة خدماتك عند تفعيلها.",
        name: "الاسم",
        email: "البريد الإلكتروني",
        password: "كلمة المرور",
        submitIn: "دخول آمن",
        submitUp: "إنشاء الحساب",
        switchIn: "لديك حساب؟ سجل الدخول",
        switchUp: "ليس لديك حساب؟ أنشئ حسابًا",
        disabled:
          "خدمة الحسابات غير مفعّلة في بيئة التشغيل الحالية. يجب تفعيل إعداد Supabase Auth أولاً.",
        loading: "جارٍ استعادة الجلسة...",
        signedIn: "تم تسجيل الدخول",
        guestSession: "جلسة ضيف مؤقتة",
        guestWarning:
          "لا تسجّل الخروج ولا تمسح بيانات هذا المتصفح قبل متابعة طلبك؛ جلسة الضيف مرتبطة بهذا المتصفح فقط.",
        emailConfirmation: "تم إنشاء الحساب. افحص بريدك الإلكتروني لتأكيده، ثم ارجع لتسجيل الدخول.",
        signOutDone: "تم تسجيل الخروج من هذا الجهاز.",
        genericError: "تعذر إتمام العملية. حاول مرة أخرى.",
        pending: "جارٍ التنفيذ...",
        passwordHint: "8 أحرف على الأقل",
        forgot: "نسيت كلمة المرور؟",
        resetSubmit: "إرسال رابط إعادة التعيين",
        resetSent:
          "إذا كان هذا البريد مسجلاً لدينا فسيصلك رابط لإعادة تعيين كلمة المرور. افحص صندوق الوارد.",
        backToSignIn: "العودة لتسجيل الدخول",
        recoveryDescription: "أدخل كلمة مرور جديدة لحسابك، ثم تابع استخدام ذوقلي.",
        newPassword: "كلمة المرور الجديدة",
        recoverySubmit: "حفظ كلمة المرور وتسجيل الدخول",
        recoveryDone: "تم تحديث كلمة المرور. تم تسجيل الدخول على هذا الجهاز.",
        recoveryCancel: "إلغاء والعودة لتسجيل الدخول",
        close: "إغلاق",
      }
    : {
        account: "My account",
        signIn: "Sign in",
        signUp: "Create account",
        signOut: "Sign out",
        title: "DAWQLY account",
        description: "Create an account or sign in to use customer services when enabled.",
        name: "Name",
        email: "Email address",
        password: "Password",
        submitIn: "Sign in securely",
        submitUp: "Create account",
        switchIn: "Already have an account? Sign in",
        switchUp: "New to DAWQLY? Create an account",
        disabled:
          "Accounts are disabled in this runtime. Configure Supabase Auth before enabling sign-up.",
        loading: "Restoring your session...",
        signedIn: "You are signed in.",
        guestSession: "Temporary guest session",
        guestWarning:
          "Keep this browser session to access your guest orders. Signing out or clearing browser data removes access to this guest session.",
        emailConfirmation:
          "Account created. Check your email to confirm it, then return to sign in.",
        signOutDone: "You have signed out on this device.",
        genericError: "The operation could not be completed. Try again.",
        pending: "Working...",
        passwordHint: "At least 8 characters",
        forgot: "Forgot your password?",
        resetSubmit: "Send reset link",
        resetSent:
          "If this email is registered, a password reset link is on its way. Check your inbox.",
        backToSignIn: "Back to sign in",
        recoveryDescription: "Choose a new password for your account, then continue using DAWQLY.",
        newPassword: "New password",
        recoverySubmit: "Save password and sign in",
        recoveryDone: "Your password was updated. You are signed in on this device.",
        recoveryCancel: "Cancel and return to sign in",
        close: "Close",
      };

  function resetFeedback() {
    setMessage("");
    setError("");
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetFeedback();
    setPending(true);
    try {
      if (mode === "sign-in") {
        await signIn(email, password);
        setMessage(copy.signedIn);
      } else if (mode === "sign-up") {
        const result = await signUp({ email, password, displayName });
        setMessage(result.requiresEmailConfirmation ? copy.emailConfirmation : copy.signedIn);
      } else {
        await requestPasswordReset(email);
        setMessage(copy.resetSent);
      }
    } catch (caught) {
      setError(caught instanceof AuthError ? caught.message : copy.genericError);
    } finally {
      setPending(false);
    }
  }

  async function onCompleteRecovery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetFeedback();
    setPending(true);
    try {
      await completePasswordReset(newPassword);
      setNewPassword("");
      setMessage(copy.recoveryDone);
    } catch (caught) {
      setError(caught instanceof AuthError ? caught.message : copy.genericError);
    } finally {
      setPending(false);
    }
  }

  async function onSignOut() {
    setPending(true);
    resetFeedback();
    await signOut();
    setMessage(copy.signOutDone);
    setPending(false);
  }

  const buttonLabel = status === "signed-in" ? copy.account : copy.signIn;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size={compact ? "default" : "sm"}
        className={compact ? "h-11 w-full rounded-xl" : "rounded-full"}
        onClick={() => {
          resetFeedback();
          setOpen(true);
        }}
      >
        <UserRound aria-hidden="true" />
        <span>{buttonLabel}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="max-h-[85vh] overflow-y-auto sm:max-w-md"
          dir={isArabic ? "rtl" : "ltr"}
          closeLabel={copy.close}
        >
          <DialogHeader className={isArabic ? "text-right" : "text-left"}>
            <DialogTitle>{copy.title}</DialogTitle>
            <DialogDescription>{copy.description}</DialogDescription>
          </DialogHeader>

          {recoveryPending ? (
            <form className="space-y-4" onSubmit={(event) => void onCompleteRecovery(event)}>
              <p className="text-sm leading-7 text-muted-foreground">{copy.recoveryDescription}</p>
              <div className="space-y-2">
                <Label htmlFor="dawqly-recovery-password">{copy.newPassword}</Label>
                <Input
                  id="dawqly-recovery-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  dir="ltr"
                  required
                />
                <p className="text-xs text-muted-foreground">{copy.passwordHint}</p>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {error}
                </p>
              ) : null}

              <Button type="submit" className="w-full" disabled={pending}>
                {pending ? copy.pending : copy.recoverySubmit}
              </Button>
              <button
                type="button"
                className="w-full text-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
                disabled={pending}
                onClick={() => {
                  discardPasswordRecovery();
                  resetFeedback();
                  setMode("sign-in");
                  setNewPassword("");
                }}
              >
                {copy.recoveryCancel}
              </button>
            </form>
          ) : null}

          {!recoveryPending && status === "disabled" ? (
            <div
              role="status"
              className="rounded-xl border border-border bg-secondary/50 p-4 text-sm leading-7 text-muted-foreground"
            >
              {copy.disabled}
            </div>
          ) : null}

          {!recoveryPending && status === "loading" ? (
            <p
              role="status"
              className="rounded-xl border border-border bg-secondary/50 p-4 text-sm"
            >
              {copy.loading}
            </p>
          ) : null}

          {!recoveryPending && status === "signed-in" && user ? (
            <div className="space-y-5">
              <div className="rounded-xl border border-border bg-secondary/50 p-4">
                <p className="text-sm font-semibold">
                  {user.is_anonymous ? copy.guestSession : copy.signedIn}
                </p>
                {user.is_anonymous ? (
                  <p className="mt-2 text-xs leading-6 text-muted-foreground">
                    {copy.guestWarning}
                  </p>
                ) : (
                  <p className="mt-2 break-all text-sm text-muted-foreground" dir="ltr">
                    {user.email ?? user.id}
                  </p>
                )}
              </div>
              <CustomerAccountPanel />
              <div className="border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={pending}
                  onClick={() => void onSignOut()}
                >
                  {pending ? copy.pending : copy.signOut}
                </Button>
              </div>
            </div>
          ) : null}

          {!recoveryPending && status === "signed-out" ? (
            <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
              {mode === "sign-up" ? (
                <div className="space-y-2">
                  <Label htmlFor="dawqly-account-name">{copy.name}</Label>
                  <Input
                    id="dawqly-account-name"
                    autoComplete="name"
                    maxLength={160}
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    required
                  />
                </div>
              ) : null}
              <div className="space-y-2">
                <Label htmlFor="dawqly-account-email">{copy.email}</Label>
                <Input
                  id="dawqly-account-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  maxLength={320}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  dir="ltr"
                  required
                />
              </div>
              {mode !== "reset" ? (
                <div className="space-y-2">
                  <Label htmlFor="dawqly-account-password">{copy.password}</Label>
                  <Input
                    id="dawqly-account-password"
                    type="password"
                    autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
                    minLength={8}
                    maxLength={128}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    dir="ltr"
                    required
                  />
                  <p className="text-xs text-muted-foreground">{copy.passwordHint}</p>
                </div>
              ) : null}

              {error ? (
                <p
                  role="alert"
                  className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {error}
                </p>
              ) : null}
              {message ? (
                <p role="status" className="rounded-lg bg-secondary p-3 text-sm">
                  {message}
                </p>
              ) : null}

              <Button type="submit" className="w-full" disabled={pending}>
                {pending
                  ? copy.pending
                  : mode === "sign-in"
                    ? copy.submitIn
                    : mode === "sign-up"
                      ? copy.submitUp
                      : copy.resetSubmit}
              </Button>
              {mode === "sign-in" ? (
                <button
                  type="button"
                  className="w-full text-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
                  disabled={pending}
                  onClick={() => {
                    setMode("reset");
                    resetFeedback();
                  }}
                >
                  {copy.forgot}
                </button>
              ) : null}
              <button
                type="button"
                className="w-full text-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
                disabled={pending}
                onClick={() => {
                  setMode(mode === "sign-in" ? "sign-up" : "sign-in");
                  resetFeedback();
                }}
              >
                {mode === "sign-in"
                  ? copy.switchUp
                  : mode === "sign-up"
                    ? copy.switchIn
                    : copy.backToSignIn}
              </button>
            </form>
          ) : null}

          {status === "disabled" && error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          {status === "signed-in" && message ? (
            <p role="status" className="text-sm text-muted-foreground">
              {message}
            </p>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
