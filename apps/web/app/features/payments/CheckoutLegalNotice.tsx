import { Link } from "react-router";
import { useLocale } from "../../i18n/use-locale";

/**
 * Compliance consent notice for checkout flows (Terms of Service, Privacy Policy, and digital content non-refund policy).
 */
export function CheckoutLegalNotice({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const en = locale === "en";

  return (
    <div className={`mt-3 text-center text-[11px] leading-relaxed text-ink-4 ${className}`}>
      {en ? (
        <>
          By completing payment, you agree to our{" "}
          <Link
            to="/terms"
            target="_blank"
            rel="noreferrer"
            className="text-ink-3 underline transition-colors hover:text-accent"
          >
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link
            to="/privacy"
            target="_blank"
            rel="noreferrer"
            className="text-ink-3 underline transition-colors hover:text-accent"
          >
            Privacy Policy
          </Link>
          . Digital subscriptions and research reports are non-refundable once activated.
        </>
      ) : (
        <>
          支付即代表您已阅读并同意
          <Link
            to="/terms"
            target="_blank"
            rel="noreferrer"
            className="mx-0.5 text-ink-3 underline transition-colors hover:text-accent"
          >
            《使用规则》
          </Link>
          与
          <Link
            to="/privacy"
            target="_blank"
            rel="noreferrer"
            className="mx-0.5 text-ink-3 underline transition-colors hover:text-accent"
          >
            《隐私说明》
          </Link>
          。本商品为数字化知识服务，开通后不适用七日无理由退款。
        </>
      )}
    </div>
  );
}
