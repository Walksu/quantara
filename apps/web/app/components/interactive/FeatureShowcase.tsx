import { useState } from "react";

export interface StageTableData {
  headers: string[];
  rows: Array<Array<{
    text: string;
    status?: "success" | "warning" | "error" | "neutral";
  }>>;
}

export interface StageCodeSnippet {
  language: string;
  code: string;
}

export interface StageMetric {
  label: string;
  value: string;
  delta?: string;
  subtext?: string;
}

export interface ShowcaseSubFeature {
  id: string;
  title: string;
  badge?: string;
  descriptionZh: string;
  stage: {
    type: "table" | "code" | "metrics" | "interactive_demo";
    title?: string;
    caption?: string;
    tableData?: StageTableData;
    codeSnippet?: StageCodeSnippet;
    metricData?: StageMetric[];
    demoState?: {
      initialStatus: string;
      activeStatus: string;
      actionLabel: string;
      details: string[];
    };
  };
}

export interface ShowcaseTab {
  id: string;
  tabLabel: string;
  badge?: string;
  subFeatures: ShowcaseSubFeature[];
}

export interface FeatureShowcaseProps {
  tabs: ShowcaseTab[];
  title?: string;
  subtitle?: string;
  className?: string;
}

export function FeatureShowcase({
  tabs,
  title,
  subtitle,
  className = "",
}: FeatureShowcaseProps) {
  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const [activeSubIdx, setActiveSubIdx] = useState(0);
  const [demoActive, setDemoActive] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const currentTab = tabs[activeTabIdx] ?? tabs[0];
  const currentSub = currentTab?.subFeatures[activeSubIdx] ?? currentTab?.subFeatures[0];

  const handleTabChange = (idx: number) => {
    setActiveTabIdx(idx);
    setActiveSubIdx(0);
    setDemoActive(false);
  };

  const handleSubChange = (idx: number) => {
    setActiveSubIdx(idx);
    setDemoActive(false);
  };

  const copySnippet = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  if (!tabs || tabs.length === 0) return null;

  return (
    <section
      className={`my-12 overflow-hidden rounded-3xl border border-line-soft bg-surface/40 p-5 sm:p-7 md:p-8 backdrop-blur-sm shadow-sm transition-all duration-300 hover:shadow-md ${className}`}
      aria-label="特性交互全景演示台"
    >
      {/* Title & Subtitle if provided */}
      {(title || subtitle) && (
        <div className="mb-6 max-w-2xl">
          {title && <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">{title}</h3>}
          {subtitle && <p className="mt-1 text-sm text-ink-3 leading-relaxed">{subtitle}</p>}
        </div>
      )}

      {/* Top Scenario Pills / Tabs (OpenAI Top Tabs style) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-3 border-b border-line-soft/80 scrollbar-none">
        {tabs.map((tab, idx) => {
          const isActive = activeTabIdx === idx;
          return (
            <button
              key={tab.id || idx}
              type="button"
              onClick={() => handleTabChange(idx)}
              className={`group flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer ${
                isActive
                  ? "bg-accent text-accent-contrast shadow-sm font-semibold"
                  : "bg-surface-soft/80 text-ink-3 hover:bg-surface-soft hover:text-ink"
              }`}
            >
              <span>{tab.tabLabel}</span>
              {tab.badge && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] uppercase font-mono tracking-wider ${
                    isActive ? "bg-white/20 text-white" : "bg-accent/15 text-accent"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Main Grid: Left Features List + Right Dynamic Stage */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Sub-Features Navigation */}
        <div className="lg:col-span-5 space-y-2">
          {currentTab?.subFeatures.map((sub, idx) => {
            const isActive = activeSubIdx === idx;
            return (
              <div
                key={sub.id || idx}
                onClick={() => handleSubChange(idx)}
                onMouseEnter={() => handleSubChange(idx)}
                className={`group cursor-pointer rounded-2xl p-4 transition-all duration-200 border ${
                  isActive
                    ? "border-accent/30 bg-surface shadow-xs"
                    : "border-transparent hover:border-line-soft/60 hover:bg-surface/50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full transition-transform ${
                        isActive ? "bg-accent scale-125" : "bg-ink-4/40 group-hover:bg-ink-4"
                      }`}
                    />
                    <h4
                      className={`text-sm sm:text-base font-semibold transition-colors ${
                        isActive ? "text-accent font-bold" : "text-ink group-hover:text-ink-2"
                      }`}
                    >
                      {sub.title}
                    </h4>
                  </div>
                  {sub.badge && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-soft text-ink-3">
                      {sub.badge}
                    </span>
                  )}
                </div>

                {/* Expanded Description for Active Item */}
                {isActive && (
                  <p className="mt-2.5 text-xs sm:text-[13px] leading-relaxed text-ink-3 pl-4 border-l border-accent/25 animate-fadeIn">
                    {sub.descriptionZh}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Right Column: Wide Dynamic Stage Card (OpenAI Deep Card Prototype) */}
        <div className="lg:col-span-7">
          <div className="relative overflow-hidden rounded-3xl border border-line-soft/80 bg-gradient-to-br from-surface to-surface-soft p-5 sm:p-7 shadow-lg min-h-[340px] flex flex-col justify-between">
            {/* Stage Header */}
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-line-soft/60">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-accent uppercase tracking-wider">
                    {currentSub?.stage.type === "table" && "Live Security Ledger"}
                    {currentSub?.stage.type === "code" && "Engine Kernel Spec"}
                    {currentSub?.stage.type === "metrics" && "Empirical Benchmark"}
                    {currentSub?.stage.type === "interactive_demo" && "Agent Sandbox State"}
                  </span>
                  {currentSub?.stage.title && (
                    <>
                      <span className="text-ink-4">/</span>
                      <span className="text-xs font-medium text-ink-2">{currentSub.stage.title}</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500/80" />
                  <span className="text-[11px] font-mono text-ink-4">VERIFIED</span>
                </div>
              </div>

              {/* Dynamic Content based on stage type */}
              <div className="mt-5">
                {/* 1. Table Stage (Like Zero Data Retention Policy table) */}
                {currentSub?.stage.type === "table" && currentSub.stage.tableData && (
                  <div className="overflow-x-auto rounded-xl border border-line-soft bg-surface/80 p-1">
                    <table className="w-full text-left text-xs sm:text-[13px]">
                      <thead>
                        <tr className="border-b border-line-soft/60 text-ink-3 font-medium">
                          {currentSub.stage.tableData.headers.map((h, i) => (
                            <th key={i} className="px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-wider">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-soft/40">
                        {currentSub.stage.tableData.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-surface-soft/60 transition-colors">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-3.5 py-2.5 text-ink">
                                {cell.status === "success" ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 font-mono">
                                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                    </svg>
                                    {cell.text}
                                  </span>
                                ) : cell.status === "warning" ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400 font-mono">
                                    {cell.text}
                                  </span>
                                ) : (
                                  <span className="font-mono text-xs">{cell.text}</span>
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* 2. Code Snippet Stage */}
                {currentSub?.stage.type === "code" && currentSub.stage.codeSnippet && (
                  <div className="relative rounded-xl border border-line-soft bg-black/60 p-4 font-mono text-xs leading-relaxed text-gray-200 shadow-inner">
                    <div className="absolute right-3 top-3">
                      <button
                        type="button"
                        onClick={() => copySnippet(currentSub?.stage.codeSnippet?.code || "")}
                        className="rounded bg-white/10 px-2 py-1 text-[10px] text-gray-300 hover:bg-white/20 hover:text-white transition-colors"
                      >
                        {copiedCode ? "已复制 ✓" : "复制"}
                      </button>
                    </div>
                    <pre className="overflow-x-auto pr-12">
                      <code>{currentSub.stage.codeSnippet.code}</code>
                    </pre>
                  </div>
                )}

                {/* 3. Metric Cards Stage */}
                {currentSub?.stage.type === "metrics" && currentSub.stage.metricData && (
                  <div className="grid grid-cols-2 gap-3.5">
                    {currentSub.stage.metricData.map((m, idx) => (
                      <div key={idx} className="rounded-2xl border border-line-soft bg-surface/90 p-4 shadow-xs">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-ink-4">{m.label}</div>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="text-2xl font-bold font-mono tracking-tight text-ink">{m.value}</span>
                          {m.delta && (
                            <span className="text-xs font-semibold text-emerald-500 font-mono">{m.delta}</span>
                          )}
                        </div>
                        {m.subtext && <div className="mt-1 text-[11px] text-ink-3">{m.subtext}</div>}
                      </div>
                    ))}
                  </div>
                )}

                {/* 4. Interactive Sandbox Demo Stage */}
                {currentSub?.stage.type === "interactive_demo" && currentSub.stage.demoState && (
                  <div className="rounded-2xl border border-line-soft bg-surface/90 p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            demoActive ? "bg-emerald-500 animate-ping" : "bg-sky-500"
                          }`}
                        />
                        <span className="font-mono text-xs font-semibold text-ink">
                          {demoActive
                            ? currentSub.stage.demoState.activeStatus
                            : currentSub.stage.demoState.initialStatus}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDemoActive(!demoActive)}
                        className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-contrast shadow-sm hover:opacity-90 transition-opacity"
                      >
                        {demoActive ? "重置演示" : currentSub.stage.demoState.actionLabel}
                      </button>
                    </div>

                    <div className="rounded-xl bg-surface-soft/80 p-3 text-xs font-mono space-y-1.5 text-ink-3">
                      {currentSub.stage.demoState.details.map((line, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="text-accent">›</span>
                          <span>{line}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Stage Footer Caption */}
            {currentSub?.stage.caption && (
              <div className="mt-6 pt-3 border-t border-line-soft/60 flex items-center gap-2 text-xs text-ink-4">
                <svg className="w-3.5 h-3.5 text-accent shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{currentSub.stage.caption}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
