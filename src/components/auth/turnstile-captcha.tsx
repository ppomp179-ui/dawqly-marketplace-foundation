import { useEffect, useRef, useState } from "react";

type TurnstileRenderOptions = {
  sitekey: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
  appearance: "always";
  theme: "auto";
  size: "flexible";
};

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
      remove: (widgetId: string) => void;
    };
  }
}

let turnstileScriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window !== "undefined" && window.turnstile) return Promise.resolve();
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(
      "cloudflare-turnstile-script",
    ) as HTMLScriptElement | null;
    const script = existing ?? document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.id = "cloudflare-turnstile-script";

    script.addEventListener(
      "load",
      () => {
        if (window.turnstile) resolve();
        else reject(new Error("Turnstile script loaded without its API."));
      },
      { once: true },
    );
    script.addEventListener(
      "error",
      () => reject(new Error("Turnstile script could not be loaded.")),
      { once: true },
    );

    if (!existing) document.head.appendChild(script);
    else if (window.turnstile) resolve();
  }).catch((error: unknown) => {
    turnstileScriptPromise = null;
    throw error;
  });

  return turnstileScriptPromise;
}

export function TurnstileCaptcha({
  siteKey,
  onTokenChange,
  errorMessage,
}: {
  siteKey: string;
  onTokenChange: (token: string | null) => void;
  errorMessage: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    let widgetId: string | null = null;
    setUnavailable(false);
    onTokenChange(null);

    void loadTurnstileScript()
      .then(() => {
        if (!active || !containerRef.current || !window.turnstile) return;
        widgetId = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          callback: (token) => {
            if (active) onTokenChange(token);
          },
          "expired-callback": () => {
            if (active) onTokenChange(null);
          },
          "error-callback": () => {
            if (active) {
              onTokenChange(null);
              setUnavailable(true);
            }
          },
          appearance: "always",
          theme: "auto",
          size: "flexible",
        });
      })
      .catch(() => {
        if (active) setUnavailable(true);
      });

    return () => {
      active = false;
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
      onTokenChange(null);
    };
  }, [onTokenChange, siteKey]);

  return (
    <div className="space-y-2">
      <div ref={containerRef} className="min-h-16" />
      {unavailable ? (
        <p role="alert" className="text-xs text-destructive">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
