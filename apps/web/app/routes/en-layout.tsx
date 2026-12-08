// English reader pages. Links written as /library are rewritten to /en/library.
// A link marked data-keep-href is left alone so the language switch can return to Chinese.
import { useEffect } from "react";
import { Outlet, useNavigate } from "react-router";
import { localize } from "../i18n/locale";

export default function EnglishLayout() {
  const navigate = useNavigate();
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.dataset.keepHref !== undefined) return;
      if (anchor.target && anchor.target !== "_self") return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      const next = localize(href, "en");
      if (next === href) return;
      event.preventDefault();
      event.stopPropagation();
      navigate(next);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [navigate]);
  return <Outlet />;
}
