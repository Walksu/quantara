import { useEffect, useRef, useState } from "react";
import { FEATURES } from "@aihot/industry/features";
import { SITE } from "@aihot/industry/site";
import { NavLink, Outlet, useLocation, useNavigation, type ShouldRevalidateFunction } from "react-router";
import type { Route } from "./+types/layout";
import { Mark } from "../../components/Logo";
import { NavigationProgress } from "../../components/shell/Chrome";
import { ThemeSwitch } from "../../components/shell/ThemeSwitch";
import type { AdminMe } from "../../features/admin/action";
import { Toaster } from "../../features/admin/toast";
import { adminGet } from "../../lib/admin.server";

type Counts = Partial<Record<"feedback" | "sources" | "runs" | "monitor", number>>;

export async function loader({ request }: Route.LoaderArgs) {
  const [me, counts] = await Promise.all([adminGet<AdminMe>(request, "/api/admin/me"), adminGet<Counts>(request, "/api/admin/nav-counts").catch(() => ({}) as Counts)]);
  return { me, counts };
}

// Counts follow every navigation and command; the identity does not change.
export const shouldRevalidate: ShouldRevalidateFunction = () => true;

export const meta: Route.MetaFunction = () => [{ title: `${SITE.nameZh}后台` }, { name: "robots", content: "noindex, nofollow" }];

export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" });

const DIRECT_NAV: Array<{ to: string; label: string; count?: keyof Counts; tone?: "bad" | "accent" }> = [
  { to: "/admin/frontier", label: "前沿论文" },
  { to: "/admin/content", label: "内容诊断" },
  { to: "/admin/library", label: "文章库" },
  { to: "/admin/sources", label: "信源", count: "sources", tone: "bad" },
  { to: "/admin/pro", label: "PRO通讯" },
];

const COMMERCIAL_NAV: Array<{ to: string; label: string; count?: keyof Counts; tone?: "bad" | "accent" }> = [
  { to: "/admin/commerce", label: "会员与订单" },
  { to: "/admin/interviews", label: "访谈管理" },
  { to: "/admin/products", label: "行业产品" },
  { to: "/admin/license-keys", label: "授权码" },
  { to: "/admin/sponsors", label: "商业赞助" },
  { to: "/admin/headline-sponsors", label: "周报冠名" },
  { to: "/admin/daas", label: "DaaS与API" },
  { to: "/admin/digital-products", label: "白皮书资产" },
  { to: "/admin/council", label: "私享智囊团" },
];

const SYSTEM_NAV: Array<{ to: string; label: string; count?: keyof Counts; tone?: "bad" | "accent" }> = [
  { to: "/admin/runs", label: "运行监控", count: "runs", tone: "bad" },
  { to: "/admin/selectbench", label: "SelectBench" },
  { to: "/admin/settings", label: "系统设置" },
  { to: "/admin/audit", label: "审计记录" },
  ...(FEATURES.codexResetMonitor ? [{ to: "/admin/monitor", label: "Codex 重置", count: "monitor" as const, tone: "accent" as const }] : []),
];

const FEEDBACK_NAV = { to: "/admin/feedback", label: "反馈", count: "feedback" as const, tone: "accent" as const };

function Count({ count, tone, onDark }: { count?: number; tone?: "bad" | "accent"; onDark?: boolean }) {
  if (!count) return null;
  return (
    <span className={`num min-w-4 rounded-full px-1 text-center text-[11px] font-semibold leading-5 ${onDark ? "text-bg/70" : tone === "bad" ? "text-hot" : "text-accent"}`}>{count}</span>
  );
}

function NavItem({ to, label, count, tone }: { to: string; label: string; count?: number; tone?: "bad" | "accent" }) {
  return (
    <NavLink to={to} prefetch="intent" className="shrink-0">
      {({ isActive }) => (
        <span className={`inline-flex items-center gap-1 text-[14px] transition-colors ${isActive ? "font-semibold text-ink" : "font-medium text-ink-3 hover:text-ink"}`}>
          {label}
          <Count count={count} tone={tone} />
        </span>
      )}
    </NavLink>
  );
}

function AdminDropdown({
  label,
  items,
  counts,
}: {
  label: string;
  items: Array<{ to: string; label: string; count?: keyof Counts; tone?: "bad" | "accent" }>;
  counts: Counts;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const location = useLocation();
  const isActive = items.some((i) => location.pathname === i.to || location.pathname.startsWith(`${i.to}/`));
  const totalCount = items.reduce((acc, i) => acc + (i.count && counts[i.count] ? (counts[i.count] ?? 0) : 0), 0);

  const handleMouseEnter = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setOpen(true);
  };

  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => {
      setOpen(false);
    }, 150);
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  return (
    <div
      className="relative shrink-0"
      ref={ref}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 py-5 text-[14px] transition-colors cursor-pointer ${
          isActive || open ? "font-semibold text-ink" : "font-medium text-ink-3 hover:text-ink"
        }`}
        aria-expanded={open}
      >
        <span>{label}</span>
        {totalCount > 0 && (
          <span className="num min-w-4 rounded-full bg-hot/15 px-1 text-center text-[11px] font-semibold leading-5 text-hot">
            {totalCount}
          </span>
        )}
        <svg
          className={`size-3 text-ink-4 transition-transform duration-200 ${open ? "rotate-180 text-ink" : ""}`}
          viewBox="0 0 10 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <path d="M2 3.5L5 6.5L8 3.5" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 top-full -mt-2 z-50 min-w-[190px] rounded-xl border border-line bg-raised p-1.5 shadow-[var(--shadow-pop)]">
          {items.map((i) => {
            const on = location.pathname === i.to || location.pathname.startsWith(`${i.to}/`);
            const c = i.count ? counts[i.count] : undefined;
            return (
              <NavLink
                key={i.to}
                to={i.to}
                onClick={() => setOpen(false)}
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-[13.5px] transition-colors ${
                  on ? "bg-accent-soft font-semibold text-accent" : "text-ink-2 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <span>{i.label}</span>
                <Count count={c} tone={i.tone} />
              </NavLink>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Account({ me, compact = false }: { me: AdminMe; compact?: boolean }) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      {!compact && <span className="max-w-[7rem] truncate text-[13px] text-ink-3">{me.name}</span>}
      {me.dev && <span className="rounded-full bg-amber/15 px-1.5 text-[11px] font-medium text-amber">开发</span>}
      <form method="post" action="/api/auth/logout">
        <button type="submit" className="text-[13px] text-ink-4 transition-colors hover:text-ink">退出</button>
      </form>
      <ThemeSwitch className="w-[108px]" />
    </div>
  );
}

export default function AdminLayout({ loaderData }: Route.ComponentProps) {
  const { me, counts } = loaderData;
  const navigation = useNavigation();
  const location = useLocation();
  const flat = [
    ...DIRECT_NAV,
    ...COMMERCIAL_NAV,
    { to: "/admin/models", label: "模型与评测" },
    ...SYSTEM_NAV,
    { to: "/admin/developer", label: "开放接口" },
    FEEDBACK_NAV,
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <NavigationProgress active={navigation.state === "loading"} />
      <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-[14px]">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center gap-4 px-4 sm:px-6 lg:gap-6">
          <a href="/" className="flex shrink-0 items-center gap-2 text-ink">
            <Mark size={22} />
            <span className="text-[15px] font-semibold tracking-[-0.02em]">{SITE.nameZh}</span>
            <span className="text-[13px] font-medium text-ink-4">后台</span>
          </a>
          <nav className="hidden min-w-0 flex-1 items-center gap-4 lg:flex xl:gap-5" aria-label="后台导航">
            {DIRECT_NAV.map((i) => (
              <NavItem key={i.to} to={i.to} label={i.label} count={i.count ? counts[i.count] : undefined} tone={i.tone} />
            ))}
            <AdminDropdown label="商业运营" items={COMMERCIAL_NAV} counts={counts} />
            <NavItem to="/admin/models" label="模型与评测" />
            <AdminDropdown label="系统运维" items={SYSTEM_NAV} counts={counts} />
            <NavItem to="/admin/developer" label="开放接口" />
            <NavItem to={FEEDBACK_NAV.to} label={FEEDBACK_NAV.label} count={counts.feedback} tone={FEEDBACK_NAV.tone} />
          </nav>
          <div className="ml-auto hidden lg:block">
            <Account me={me} />
          </div>
          <div className="ml-auto lg:hidden">
            <Account me={me} compact />
          </div>
        </div>
        <nav className="scrollbar-none mx-auto flex max-w-[1360px] gap-1 overflow-x-auto px-3 pb-2.5 sm:px-5 lg:hidden" aria-label="后台导航">
          {flat.map((i) => {
            const active = location.pathname === i.to || location.pathname.startsWith(`${i.to}/`);
            const n = i.count ? counts[i.count] : 0;
            return (
              <NavLink key={i.to} to={i.to} className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-[13px] ${active ? "bg-ink font-semibold text-bg" : "font-medium text-ink-4"}`}>
                {i.label}
                <Count count={n} tone={i.tone} onDark={active} />
              </NavLink>
            );
          })}
        </nav>
      </header>
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
      <Toaster />
    </div>
  );
}
