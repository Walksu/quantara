import { useEffect, useState, useCallback } from "react";
import type { TeamFeishuSubscription } from "@aihot/contracts/team-feishu";
import { useMember } from "../../lib/member";
import { IconCheck, IconExternal } from "../icons";
import { useLocale } from "../../i18n/use-locale";

const IconRefresh = ({ className }: { className?: string }) => (
  <svg
    className={className}
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2" />
  </svg>
);

export function TeamFeishuPanel() {
  const { member, openModal } = useMember();
  const locale = useLocale();
  const isEn = locale === "en";

  const isTeam = Boolean(member?.tier === "pro_team");

  const [sub, setSub] = useState<TeamFeishuSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  // Form State
  const [webhookUrl, setWebhookUrl] = useState("");
  const [name, setName] = useState("");
  const [enabled, setEnabled] = useState(true);

  // Status message
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchSubscription = useCallback(async () => {
    if (!isTeam) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await fetch("/api/site/team/feishu/subscription");
      if (res.ok) {
        const json = await res.json();
        if (json.data?.subscription) {
          const s = json.data.subscription as TeamFeishuSubscription;
          setSub(s);
          setWebhookUrl(s.webhookUrl);
          setName(s.name);
          setEnabled(s.enabled);
        }
      }
    } catch (err: any) {
      console.warn("Failed to fetch team feishu subscription:", err);
    } finally {
      setLoading(false);
    }
  }, [isTeam]);

  useEffect(() => {
    fetchSubscription();
  }, [fetchSubscription]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webhookUrl.trim()) {
      setFeedbackMsg({
        type: "error",
        text: isEn ? "Please enter a valid Feishu webhook URL" : "请输入飞书群机器人的 Webhook 地址",
      });
      return;
    }

    setSaving(true);
    setFeedbackMsg(null);

    try {
      const res = await fetch("/api/site/team/feishu/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookUrl: webhookUrl.trim(),
          name: name.trim() || (isEn ? "Team Intelligence Group" : "团队情报群"),
          enabled,
        }),
      });
      const json = await res.json();
      if (res.ok && json.code === "success") {
        setSub(json.data.subscription);
        setFeedbackMsg({
          type: "success",
          text: isEn ? "Team Feishu 4-Hour Intelligence Line saved successfully!" : "团队飞书 4小时情报专线配置已成功保存！",
        });
      } else {
        setFeedbackMsg({
          type: "error",
          text: json.error?.message || (isEn ? "Failed to save settings" : "保存配置失败"),
        });
      }
    } catch (err: any) {
      setFeedbackMsg({
        type: "error",
        text: err.message || (isEn ? "Network error" : "网络连接异常"),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!webhookUrl.trim()) {
      setFeedbackMsg({
        type: "error",
        text: isEn ? "Please enter Webhook URL first" : "请先输入飞书 Webhook 地址",
      });
      return;
    }

    setTesting(true);
    setFeedbackMsg(null);

    try {
      const res = await fetch("/api/site/team/feishu/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhookUrl: webhookUrl.trim() }),
      });
      const json = await res.json();
      if (res.ok && json.code === "success") {
        setFeedbackMsg({
          type: "success",
          text: isEn
            ? "Test card delivered! Please check your Feishu group chat."
            : "测试卡片已成功送达您的飞书群，请前往群聊查看真实排版效果！",
        });
      } else {
        setFeedbackMsg({
          type: "error",
          text: json.error?.message || (isEn ? "Test delivery failed" : "测试投递失败，请检查 Webhook 是否有效"),
        });
      }
    } catch (err: any) {
      setFeedbackMsg({
        type: "error",
        text: err.message || (isEn ? "Network error" : "网络连接异常"),
      });
    } finally {
      setTesting(false);
    }
  };

  // 1. 未升级团队版的展示面板 (Upgrade Lock Banner)
  if (!isTeam) {
    return (
      <div className="bg-surface rounded-2xl border border-line p-6 md:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-line pb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-semibold bg-accent-soft text-accent border border-accent/20 mb-2">
              💎 {isEn ? "Team PRO Exclusive Capability" : "企业团队版 (Team) 专属特权"}
            </div>
            <h2 className="text-xl md:text-2xl font-bold text-ink">
              {isEn ? "Feishu 4-Hour All Updates Intelligence Line" : "全部动态 · 飞书 4小时企业情报专线"}
            </h2>
            <p className="text-sm text-ink-3 mt-1">
              {isEn
                ? "Every 4 hours, our engine packages all newly crawled updates worldwide and delivers them straight to your team's Feishu group."
                : "每间隔 4 小时，全网新抓取并清洗入库的全部公开动态，全自动打包直发至您的企业飞书群。"}
            </p>
          </div>
          <button
            onClick={() => openModal()}
            className="px-5 py-2.5 bg-accent hover:bg-accent/90 text-white font-bold rounded-xl text-sm transition-all shadow-sm shrink-0"
          >
            {isEn ? "Upgrade to Team Edition" : "升级企业团队版立即开通"}
          </button>
        </div>

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-surface-2 border border-line/60">
            <div className="text-sm font-bold text-ink flex items-center gap-2">
              ⏱️ {isEn ? "Scheduled 4-Hour Cadence" : "4小时固定时间窗准点派送"}
            </div>
            <p className="text-xs text-ink-3 mt-1.5 leading-relaxed">
              {isEn
                ? "Dispatched at 00:00, 04:00, 08:00, 12:00, 16:00, and 20:00 Asia/Shanghai. Perfectly aligned with executive rhythm without spamming."
                : "每日 00:00、04:00、08:00、12:00、16:00、20:00 六大时段准点汇编，不频繁骚扰，节奏精准。"}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-surface-2 border border-line/60">
            <div className="text-sm font-bold text-ink flex items-center gap-2">
              📑 {isEn ? "100% Faithful Content & Zero Omission" : "内容绝对一致 · 零遗漏全量送达"}
            </div>
            <p className="text-xs text-ink-3 mt-1.5 leading-relaxed">
              {isEn
                ? "Faithfully reflects crawled real headlines, source names, time, structured takeaways, and dual direct links (in-depth & original)."
                : "100% 忠实还原全网动态：规范标题、真实信源、相对时间、提取要点摘要、站内精读与一手出处双直达。"}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-surface-2 border border-line/60">
            <div className="text-sm font-bold text-ink flex items-center gap-2">
              📦 {isEn ? "Intelligent Multi-Card Pacing" : "大容量自动拆包 · 分卷顺序连发"}
            </div>
            <p className="text-xs text-ink-3 mt-1.5 leading-relaxed">
              {isEn
                ? "When updates exceed single-card limit, automatically chunks into [1/N] cards sent with 750ms pacing to maintain clean order."
                : "单周期动态过多时，按每 5 条拆分一张独立卡片，带 [1/N] 分卷序号，加入防乱序缓冲平稳送达。"}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-surface-2 border border-line/60">
            <div className="text-sm font-bold text-ink flex items-center gap-2">
              ⚡ {isEn ? "Pure Text Markdown Cards" : "纯文本结构卡片 · 秒级极速加载"}
            </div>
            <p className="text-xs text-ink-3 mt-1.5 leading-relaxed">
              {isEn
                ? "No bloated graphics or poster rendering delays. Clean, professional typography across Feishu desktop and mobile."
                : "摒弃繁复低效的海报制图，原生飞书 Interactive Markdown 文本卡片，零图片延迟，全端阅读极其流畅。"}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // 2. 团队版已开通配置面板 (Team Configuration Active Panel)
  return (
    <div className="bg-surface rounded-2xl border border-line p-6 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 mb-2">
            💎 {isEn ? "Team Edition Active" : "企业团队版专享通道已激活"}
          </div>
          <h2 className="text-xl md:text-2xl font-bold text-ink">
            {isEn ? "Feishu 4-Hour All Updates Intelligence Line" : "全部动态 · 飞书 4小时企业情报专线"}
          </h2>
          <p className="text-sm text-ink-3 mt-1">
            {isEn
              ? "Every 4 hours (00:00, 04:00, 08:00, 12:00, 16:00, 20:00), new updates are packaged and posted to your Feishu group."
              : "每 4 小时定时盘点全网新入库的全部公开动态，并分卷打包直接推送到您配置的飞书群。"}
          </p>
        </div>

        <button
          onClick={fetchSubscription}
          disabled={loading}
          className="p-2 text-ink-3 hover:text-ink hover:bg-surface-2 rounded-xl transition-colors self-start md:self-auto"
          title={isEn ? "Refresh status" : "刷新状态"}
        >
          <IconRefresh className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {feedbackMsg && (
        <div
          className={`p-4 rounded-xl text-sm font-medium border ${
            feedbackMsg.type === "success"
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
              : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
          }`}
        >
          {feedbackMsg.text}
        </div>
      )}

      {/* Subscription Status Details */}
      {sub && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-surface-2 border border-line/60">
          <div>
            <div className="text-xs text-ink-3">{isEn ? "Line Status" : "专线状态"}</div>
            <div className="text-sm font-bold text-ink mt-1 flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${sub.enabled ? "bg-emerald-500" : "bg-ink-4"}`} />
              {sub.enabled ? (isEn ? "Active & Listening" : "已开启 · 准点排班中") : (isEn ? "Paused" : "已暂停")}
            </div>
          </div>
          <div>
            <div className="text-xs text-ink-3">{isEn ? "Last Dispatched" : "最近一次推送时间"}</div>
            <div className="text-sm font-medium text-ink mt-1">
              {sub.lastPushedAt
                ? new Date(sub.lastPushedAt).toLocaleString(locale === "en" ? "en-US" : "zh-CN", {
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : (isEn ? "Awaiting next 4h window" : "等待下一个4小时结算窗口")}
            </div>
          </div>
          <div>
            <div className="text-xs text-ink-3">{isEn ? "Next Windows (UTC+8)" : "推送时刻表 (北京时间)"}</div>
            <div className="text-xs font-mono text-ink-2 mt-1">
              00:00 · 04:00 · 08:00 · 12:00 · 16:00 · 20:00
            </div>
          </div>
        </div>
      )}

      {/* Configuration Form */}
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-ink-3 mb-1.5">
            {isEn ? "Feishu Custom Bot Webhook URL" : "飞书群自定义机器人 Webhook 地址"} *
          </label>
          <input
            type="url"
            required
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
            className="w-full px-3.5 py-2.5 rounded-xl border border-line bg-surface text-ink text-sm focus:outline-none focus:ring-2 focus:ring-accent font-mono"
          />
          <p className="text-xs text-ink-3 mt-1.5">
            {isEn
              ? "In Feishu group settings -> Bots -> Add Bot -> Custom Bot, copy and paste the Webhook URL."
              : "在飞书群设置 -> 群机器人 -> 添加机器人 -> 选择『自定义机器人』，复制生成的 Webhook 地址粘贴在此处。"}
          </p>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-ink-3 mb-1.5">
            {isEn ? "Group / Department Label" : "群名称 / 团队备注"}
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isEn ? "e.g. AI Strategy Research Group" : "例如：产研战略研发组 / 算法前沿追踪群"}
            className="w-full px-3.5 py-2.5 rounded-xl border border-line bg-surface text-ink text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        <div className="flex items-center gap-2 pt-1">
          <input
            type="checkbox"
            id="enablePush"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="w-4 h-4 rounded text-accent focus:ring-accent border-line"
          />
          <label htmlFor="enablePush" className="text-sm font-medium text-ink cursor-pointer">
            {isEn
              ? "Enable 4-Hour All Updates Auto Push"
              : "开启 4 小时全网动态定时自动推送"}
          </label>
        </div>

        <div className="flex items-center gap-3 pt-3">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-ink text-bg font-bold rounded-xl text-sm hover:opacity-90 transition-opacity flex items-center gap-2 disabled:opacity-50"
          >
            {saving ? (isEn ? "Saving..." : "正在保存...") : (isEn ? "Save Configuration" : "保存专线配置")}
          </button>

          <button
            type="button"
            onClick={handleTest}
            disabled={testing || !webhookUrl.trim()}
            className="px-5 py-2.5 bg-surface-2 hover:bg-surface-3 text-ink font-semibold rounded-xl text-sm border border-line transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            {testing ? (
              <>
                <IconRefresh className="w-4 h-4 animate-spin" />
                {isEn ? "Testing..." : "正在投递..."}
              </>
            ) : (
              <>
                <span>🧪</span>
                {isEn ? "Send Test Card to Feishu" : "发送测试卡片到飞书群"}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
