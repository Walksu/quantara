import { useState, type FormEvent } from "react";
import { Button } from "../ui/Controls";

interface ReaderProbeModalProps {
  isOpen: boolean;
  onClose: () => void;
  articleSlug: string;
  defaultHighlightedText?: string;
  onSuccess?: () => void;
}

export function ReaderProbeModal({
  isOpen,
  onClose,
  articleSlug,
  defaultHighlightedText = "",
  onSuccess,
}: ReaderProbeModalProps) {
  const [highlightedText, setHighlightedText] = useState(defaultHighlightedText);
  const [question, setQuestion] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!highlightedText.trim() || !question.trim()) {
      setError("请填写需要质疑/求证的研报段落原文及具体问题");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/site/library/${encodeURIComponent(articleSlug)}/probes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          highlightedText: highlightedText.trim(),
          question: question.trim(),
          guestEmail: guestEmail.trim() || undefined,
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as any;
        throw new Error(body.detail || body.title || "提交求证失败，请稍后重试");
      }

      setSubmitted(true);
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setError(err.message || "提交失败");
    } finally {
      setLoading(false);
    }
  }

  function handleResetAndClose() {
    setSubmitted(false);
    setError(null);
    setQuestion("");
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-ink/40 backdrop-blur-sm transition-opacity"
        onClick={handleResetAndClose}
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-xl rounded-2xl border border-line-strong bg-surface p-6 shadow-2xl transition-all sm:p-7">
        <div className="flex items-center justify-between border-b border-line-soft pb-4">
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 rounded-full bg-accent" />
            <h3 className="text-[17px] font-bold text-ink">
              发起倒置需求求证 (Demand Probe)
            </h3>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="text-ink-4 hover:text-ink transition-colors p-1"
          >
            ✕
          </button>
        </div>

        {submitted ? (
          <div className="py-6 text-center">
            <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h4 className="text-[16px] font-semibold text-ink">特工工单已下发调度</h4>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
              求证探针特工已唤醒，正在检索 GitHub PR、复现代码、基准评测并运行贝叶斯冲突网络研判。
              核实结论将自动回写并追加至研报正文下方，沉淀为公开的技术附录！
            </p>
            <div className="mt-6">
              <Button variant="primary" onClick={handleResetAndClose}>
                完成并返回研报
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label className="block text-[12px] font-semibold uppercase tracking-wider text-ink-3 mb-1.5">
                研报原断言文字 (可编辑或粘贴)
              </label>
              <textarea
                value={highlightedText}
                onChange={(e) => setHighlightedText(e.target.value)}
                placeholder="例如：在短文本下吞吐提升 3x，通信拓扑采用全双工流水线..."
                className="w-full rounded-lg border border-line-strong bg-bg-sunk/40 p-3 text-[13px] text-ink outline-none focus:border-accent"
                rows={3}
                required
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold uppercase tracking-wider text-ink-3 mb-1.5">
                您的技术质疑、失效边界或深挖诉求
              </label>
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="例如：在长文本或极端并发场景下，调度锁是否有开销回退？开源第三方复现数据表现如何？"
                className="w-full rounded-lg border border-line-strong bg-surface p-3 text-[13px] text-ink outline-none focus:border-accent"
                rows={4}
                required
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold uppercase tracking-wider text-ink-3 mb-1">
                接收特工核实附录通知的邮箱 (可选 · 支持匿名)
              </label>
              <input
                type="email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                placeholder="your.email@organization.com"
                className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
              />
            </div>

            {error ? (
              <div className="rounded border border-rose-500/20 bg-rose-500/10 p-2.5 text-[12.5px] text-rose-600 dark:text-rose-400">
                {error}
              </div>
            ) : null}

            <div className="rounded-lg bg-bg-sunk/60 p-3 text-[11.5px] leading-relaxed text-ink-4">
              <strong>智库认识论机制：</strong>提交后将由求证探针特工（Probe Investigator）自动聚合多源权威信源（代码/论文/社区评测），通过贝叶斯冲突网络计算后验几率比并标定生效边界。
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-line-soft">
              <Button variant="ghost" onClick={handleResetAndClose} disabled={loading}>
                取消
              </Button>
              <Button variant="primary" type="submit" disabled={loading}>
                {loading ? "派遣特工核实中..." : "提交求证并唤醒特工"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
