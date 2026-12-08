import { useState } from "react";
import type { AlgorithmSimulation, SimulationParameter } from "@aihot/contracts/interviews";
import { Badge } from "../ui/Badge";

interface AlgorithmSimulatorCardProps {
  simulations?: AlgorithmSimulation[];
  className?: string;
}

interface SingleSimulationProps {
  simulation: AlgorithmSimulation;
}

function SingleSimulationItem({ simulation }: SingleSimulationProps) {
  const [params, setParams] = useState<Record<string, any>>({
    ...simulation.defaultParameters,
  });
  const [running, setRunning] = useState(false);
  const [currentOutput, setCurrentOutput] = useState<unknown>(
    simulation.executedOutput
  );
  const [logs, setLogs] = useState<string[]>([]);
  const [execTimeMs, setExecTimeMs] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleParamChange = (name: string, val: any) => {
    setParams((prev) => ({ ...prev, [name]: val }));
  };

  const handleRun = async () => {
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/site/interviews/simulations/${simulation.id}/run`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ parameters: params }),
        }
      );
      if (!res.ok) {
        throw new Error(`执行失败 (HTTP ${res.status})`);
      }
      const data = await res.json();
      if (!data.success) {
        setErrorMsg(data.error || "沙箱执行异常");
      } else {
        setCurrentOutput(data.output);
        setLogs(data.logs || []);
        setExecTimeMs(data.executionTimeMs ?? 0);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "请求推演失败");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="rounded-panel border border-line-soft bg-surface p-5 lg:p-6 transition-all hover:border-line">
      {/* 标题与语言 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-3.5">
        <div className="flex items-center gap-2">
          <Badge tone="accent">仿真模型</Badge>
          <h3 className="text-[15.5px] font-bold text-ink">{simulation.title}</h3>
        </div>
        <span className="font-mono text-[11px] text-ink-4 uppercase bg-bg-sunk px-2 py-0.5 rounded">
          {simulation.language}
        </span>
      </div>

      {/* 1. 嘉宾直觉原文 */}
      <div className="mt-4">
        <div className="text-[12px] font-semibold text-ink-3 mb-1">
          受访者核心算法直觉：
        </div>
        <blockquote className="border-l-2 border-accent pl-3 text-[13.5px] leading-relaxed italic text-ink-2">
          “{simulation.intuitionZh}”
        </blockquote>
      </div>

      {/* 2. 理论剖析 */}
      <div className="mt-3.5 rounded bg-surface-raised/40 p-3.5 text-[13px] leading-relaxed text-ink-2">
        <div className="text-[12px] font-semibold text-ink mb-1">
          特工理论与架构推演：
        </div>
        {simulation.theoryBreakdownZh}
      </div>

      {/* 3. 仿真代码展示 */}
      <div className="mt-4">
        <div className="flex items-center justify-between text-[12px] font-semibold text-ink-3 mb-1.5">
          <span>可运行仿真伪代码 (CodeAct Sandbox Executable)：</span>
        </div>
        <pre className="max-h-64 overflow-x-auto rounded bg-bg-sunk p-3 font-mono text-[12px] leading-snug text-ink-2 border border-line-soft">
          <code>{simulation.codeSnippet}</code>
        </pre>
      </div>

      {/* 4. 交互式参数调节面板 */}
      {simulation.parameterSchema && simulation.parameterSchema.length > 0 && (
        <div className="mt-4 rounded border border-line-soft bg-surface-raised/30 p-3.5">
          <div className="text-[12px] font-semibold text-ink mb-2">
            动态仿真参数调节：
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {simulation.parameterSchema.map((p: SimulationParameter) => (
              <div key={p.name} className="flex flex-col gap-1">
                <label className="text-[11.5px] font-medium text-ink-3">
                  {p.label || p.name}
                </label>
                {p.type === "number" ? (
                  <input
                    type="number"
                    min={p.min}
                    max={p.max}
                    step={p.step || 1}
                    value={params[p.name] ?? p.default}
                    onChange={(e) =>
                      handleParamChange(p.name, Number(e.target.value))
                    }
                    className="h-7 w-full rounded border border-line-soft bg-surface px-2 font-mono text-[12px] text-ink focus:border-accent focus:outline-none"
                  />
                ) : p.type === "boolean" ? (
                  <label className="flex items-center gap-2 mt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(params[p.name] ?? p.default)}
                      onChange={(e) =>
                        handleParamChange(p.name, e.target.checked)
                      }
                      className="size-4 rounded text-accent focus:ring-0"
                    />
                    <span className="text-[12px] text-ink">开启启用</span>
                  </label>
                ) : (
                  <input
                    type="text"
                    value={params[p.name] ?? p.default}
                    onChange={(e) =>
                      handleParamChange(p.name, e.target.value)
                    }
                    className="h-7 w-full rounded border border-line-soft bg-surface px-2 text-[12px] text-ink focus:border-accent focus:outline-none"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="mt-3.5 flex items-center justify-end">
            <button
              onClick={handleRun}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded bg-accent px-3 py-1 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <span>{running ? "沙箱推演计算中..." : "▶ 运行仿真推演"}</span>
            </button>
          </div>
        </div>
      )}

      {/* 5. 推演输出展示 */}
      {(currentOutput !== null && currentOutput !== undefined) || errorMsg ? (
        <div className="mt-4">
          <div className="flex items-center justify-between text-[12px] font-semibold text-ink-3 mb-1.5">
            <span>沙箱推演输出 (Execution Output)：</span>
            {execTimeMs !== null && (
              <span className="font-mono text-[11px] text-ink-4">
                耗时 {execTimeMs}ms · 隔离沙箱
              </span>
            )}
          </div>
          {errorMsg ? (
            <div className="rounded bg-rose-500/10 p-3 font-mono text-[12px] text-rose-600 dark:text-rose-400 border border-rose-500/20">
              {errorMsg}
            </div>
          ) : (
            <pre className="max-h-48 overflow-x-auto rounded bg-bg-sunk p-3 font-mono text-[12px] leading-snug text-ink border border-line-soft">
              <code>
                {typeof currentOutput === "object"
                  ? JSON.stringify(currentOutput, null, 2)
                  : String(currentOutput)}
              </code>
            </pre>
          )}
        </div>
      ) : null}

      {/* 6. 学术与工程定论 */}
      <div className="mt-4 rounded bg-accent/5 p-3 text-[12.5px] leading-relaxed text-ink-2 border border-accent/15">
        <span className="font-semibold text-accent mr-1">
          理论与选型定论：
        </span>
        {simulation.benchmarkConclusion}
      </div>
    </div>
  );
}

export function AlgorithmSimulatorCard({
  simulations = [],
  className = "",
}: AlgorithmSimulatorCardProps) {
  if (!simulations || simulations.length === 0) return null;

  return (
    <section
      className={`mt-8 border-t border-line-soft pt-6 ${className}`}
      aria-label="算法真实度仿真推演"
    >
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="accent">深度推演</Badge>
            <h2 className="text-[16px] font-bold text-ink">
              访谈暗线到伪代码真实度仿真推演 (Transcript-to-Code)
            </h2>
          </div>
          <p className="mt-1 text-[12.5px] text-ink-3">
            由特工从漫谈中提炼可重现算法核心模型，在安全隔离沙箱中进行参数化推演与工程边界定论
          </p>
        </div>
        <span className="num text-[12px] text-ink-4">
          {simulations.length} 组仿真模型
        </span>
      </div>

      <div className="space-y-5">
        {simulations.map((sim) => (
          <SingleSimulationItem key={sim.id} simulation={sim} />
        ))}
      </div>
    </section>
  );
}
