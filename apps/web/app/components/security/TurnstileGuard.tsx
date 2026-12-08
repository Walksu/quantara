// apps/web/app/components/security/TurnstileGuard.tsx
import { useEffect, useRef, useState } from "react";

export interface TurnstileGuardProps {
  siteKey?: string;
  onSuccess: (token: string) => void;
  onError?: () => void;
  className?: string;
}

export function TurnstileGuard({
  siteKey,
  onSuccess,
  onError,
  className = "",
}: TurnstileGuardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // If no siteKey configured or in development/SSR, bypass silently
    if (!siteKey || siteKey === "disabled" || siteKey === "dev") {
      onSuccess("dev-bypass-token");
      return;
    }

    if (typeof window === "undefined") return;

    const scriptId = "cf-turnstile-script";
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;

    const renderWidget = () => {
      const win = window as any;
      if (win.turnstile && containerRef.current) {
        try {
          win.turnstile.render(containerRef.current, {
            sitekey: siteKey,
            callback: (token: string) => onSuccess(token),
            "error-callback": () => onError?.(),
            theme: "auto",
            size: "flexible",
          });
          setLoaded(true);
        } catch {
          // Widget already rendered or container unmounted
        }
      }
    };

    if (!script) {
      script = document.createElement("script");
      script.id = scriptId;
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = renderWidget;
      document.head.appendChild(script);
    } else if ((window as any).turnstile) {
      renderWidget();
    }
  }, [siteKey, onSuccess, onError]);

  if (!siteKey || siteKey === "disabled" || siteKey === "dev") {
    return null;
  }

  return (
    <div className={`my-3 flex flex-col items-center justify-center ${className}`}>
      <div ref={containerRef} className="min-h-[65px] min-w-[300px]" />
      {!loaded && (
        <p className="text-xs text-muted-foreground animate-pulse mt-1">
          正在进行安全环境校验...
        </p>
      )}
    </div>
  );
}
