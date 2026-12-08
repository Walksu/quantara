import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useMember, writeCachedMember } from "../lib/member";

function GoogleLogo({ className = "size-8" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.4 7.34 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.97 0 12s.45 3.82 1.25 5.42l4.03-3.15Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.6 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98Z"
      />
    </svg>
  );
}

export default function AuthCallbackGoogle() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { member, refresh } = useMember();

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [userName, setUserName] = useState("");

  const code = searchParams.get("code");
  const errorParam = searchParams.get("error");
  const state = searchParams.get("state") || "/";

  // Prevent double-invocation in React StrictMode development
  const processedCodeRef = useRef<string | null>(null);

  useEffect(() => {
    if (errorParam) {
      setStatus("error");
      setErrorMessage(`Google 授权取消或失败：${errorParam}`);
      return;
    }

    if (!code) {
      setStatus("error");
      setErrorMessage("未收到有效的授权凭证 (code)");
      return;
    }

    // If user is already authenticated in global context, fast-track
    if (member) {
      setUserName(member.nickname);
      setStatus("success");
      const timer = setTimeout(() => {
        navigate(state.startsWith("/") ? state : "/", { replace: true });
      }, 500);
      return () => clearTimeout(timer);
    }

    // Deduplicate code exchange calls
    if (processedCodeRef.current === code) {
      return;
    }
    processedCodeRef.current = code;

    let active = true;

    async function processLogin() {
      try {
        const res = await fetch("/api/site/auth/google/callback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });

        let data: any = null;
        try {
          data = await res.json();
        } catch {
          const text = await res.text().catch(() => "");
          throw new Error(text || "后端服务响应异常 (502)，请稍后重试");
        }

        if (!res.ok || !data?.success) {
          // If code was already redeemed on previous hit, verify if session is already active
          const meRes = await fetch("/api/site/auth/me", {
            headers: { "Cache-Control": "no-cache" },
          }).catch(() => null);
          if (meRes?.ok) {
            const meData = await meRes.json().catch(() => null);
            if (meData?.member) {
              if (!active) return;
              setUserName(meData.member.nickname || "用户");
              setStatus("success");
              await refresh();
              setTimeout(() => {
                navigate(state.startsWith("/") ? state : "/", { replace: true });
              }, 600);
              return;
            }
          }

          throw new Error(data?.detail || data?.message || "Google 身份验证失败");
        }

        if (!active) return;

        if (data.member) {
          writeCachedMember(data.member);
        }

        setUserName(data.member?.nickname || "用户");
        setStatus("success");

        // Refresh global member context to reflect new state
        await refresh();

        // Redirect after brief pleasant success indicator
        setTimeout(() => {
          navigate(state.startsWith("/") ? state : "/", { replace: true });
        }, 800);
      } catch (err: any) {
        if (!active) return;
        setStatus("error");
        setErrorMessage(err.message || "无法完成 Google 登录处理，请稍后重试");
      }
    }

    processLogin();

    return () => {
      active = false;
    };
  }, [code, errorParam, state, navigate, refresh, member]);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl border border-line-soft bg-surface p-8 shadow-xl text-center">
        {status === "loading" && (
          <div className="flex flex-col items-center">
            <div className="relative mb-5 grid size-16 place-items-center rounded-2xl bg-surface-2 shadow-xs">
              <GoogleLogo className="size-9 animate-pulse" />
            </div>
            <h2 className="text-[18px] font-bold text-ink">正在验证 Google 身份...</h2>
            <p className="mt-2 text-[13px] text-ink-3 leading-relaxed">
              正在同步您的账户信息并建立安全会话，请稍候片刻
            </p>
            <div className="mt-6 flex items-center gap-2">
              <div className="size-2 rounded-full bg-blue-500 animate-bounce" />
              <div className="size-2 rounded-full bg-red-500 animate-bounce [animation-delay:0.15s]" />
              <div className="size-2 rounded-full bg-yellow-500 animate-bounce [animation-delay:0.3s]" />
              <div className="size-2 rounded-full bg-green-500 animate-bounce [animation-delay:0.45s]" />
            </div>
          </div>
        )}

        {status === "success" && (
          <div className="flex flex-col items-center animate-in fade-in zoom-in-95 duration-200">
            <div className="mb-4 grid size-14 place-items-center rounded-full bg-green-500/10 text-green-600 text-2xl font-bold">
              ✓
            </div>
            <h2 className="text-[18px] font-bold text-ink">欢迎回来，{userName}！</h2>
            <p className="mt-1.5 text-[13px] text-ink-3">登录成功，正在带您回到量子基态...</p>
          </div>
        )}

        {status === "error" && (
          <div className="flex flex-col items-center animate-in fade-in duration-200">
            <div className="mb-4 grid size-14 place-items-center rounded-full bg-red-500/10 text-red-600 text-2xl font-bold">
              ✕
            </div>
            <h2 className="text-[18px] font-bold text-ink">登录遇到问题</h2>
            <p className="mt-2 text-[13px] text-red-600 bg-red-500/5 p-3 rounded-xl border border-red-500/10 break-all leading-relaxed">
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={() => navigate("/", { replace: true })}
              className="mt-6 w-full rounded-xl bg-ink px-4 py-2.5 text-[13.5px] font-medium text-surface shadow-xs transition-opacity hover:opacity-90"
            >
              返回首页
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
