import { useState } from "react";
import { Link, useLoaderData } from "react-router";
import { SITE } from "@aihot/industry/site";
import type {
  HeadlineMonthlyReportSummary,
  HeadlineSlotPeriod,
  HeadlineSlotStatus,
  HeadlineSlotUpdateInput,
  HeadlineSponsorCreateInput,
  HeadlineSponsorDetail,
  HeadlineSponsorSlotItem,
} from "@aihot/contracts/pro";
import { AdminPage, Badge, Card, Stat } from "../../features/admin/ui";
import { adminGet } from "../../lib/admin.server";
import { IconCheck, IconTrash } from "../../components/icons";

export async function loader({ request }: { request: Request }) {
  const [sponsorsData, slotsData] = await Promise.all([
    adminGet<{ items: HeadlineSponsorDetail[] }>(request, "/api/admin/headline/sponsors").catch(() => ({
      items: [],
    })),
    adminGet<{ items: HeadlineSponsorSlotItem[] }>(request, "/api/admin/headline/slots").catch(() => ({
      items: [],
    })),
  ]);

  return {
    sponsors: sponsorsData.items || [],
    slots: slotsData.items || [],
  };
}

export const meta = () => [{ title: `飞书周报 Headline 独家冠名 · ${SITE.nameZh}后台` }];

const SLOT_STATUS_CONFIG: Record<
  HeadlineSlotStatus,
  { label: string; tone: "ok" | "warn" | "accent" | "muted" }
> = {
  available: { label: "开放抢订", tone: "ok" },
  reserved: { label: "商务锁定中", tone: "warn" },
  active: { label: "履约执行中", tone: "accent" },
  completed: { label: "已顺利结案", tone: "muted" },
};

const THEME_LABELS: Record<string, string> = {
  wathet: "浅蓝极客 (wathet)",
  carmine: "暗红高贵 (carmine)",
  turquoise: "青绿翡翠 (turquoise)",
  indigo: "靛蓝科技 (indigo)",
  violet: "紫罗兰 (violet)",
  blue: "标准群蓝 (blue)",
};

export default function AdminHeadlineSponsorsPage() {
  const { sponsors: initialSponsors, slots: initialSlots } = useLoaderData<typeof loader>();
  const [sponsors, setSponsors] = useState<HeadlineSponsorDetail[]>(initialSponsors);
  const [slots, setSlots] = useState<HeadlineSponsorSlotItem[]>(initialSlots);
  const [tab, setTab] = useState<"slots" | "sponsors">("slots");

  // Sponsor Modal State
  const [sponsorModalOpen, setSponsorModalOpen] = useState(false);
  const [editingSponsor, setEditingSponsor] = useState<HeadlineSponsorDetail | null>(null);
  const [sponsorForm, setSponsorForm] = useState<HeadlineSponsorCreateInput>({
    name: "",
    logoUrl: "",
    websiteUrl: "",
    defaultTagline: "",
    defaultCtaText: "体验开发者平台",
    defaultCtaUrl: "",
    larkCardTheme: "wathet",
    contactName: "",
    contactEmail: "",
    contactWechat: "",
    internalNotes: "",
  });
  const [savingSponsor, setSavingSponsor] = useState(false);

  // Slot Edit Modal State
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<HeadlineSponsorSlotItem | null>(null);
  const [slotForm, setSlotForm] = useState<HeadlineSlotUpdateInput>({
    sponsorId: null,
    status: "available",
    priceCny: 25000,
    customTagline: "",
    customCtaText: "",
    customCtaUrl: "",
    notes: "",
  });
  const [savingSlot, setSavingSlot] = useState(false);

  // Report Modal State
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportSlotKey, setReportSlotKey] = useState<string | null>(null);
  const [reportData, setReportData] = useState<HeadlineMonthlyReportSummary | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  // Total Contract Value
  const totalRevenue = slots
    .filter((s) => s.status === "active" || s.status === "completed" || s.status === "reserved")
    .reduce((sum, s) => sum + s.priceCny, 0);

  const activeCount = slots.filter((s) => s.status === "active").length;
  const availableCount = slots.filter((s) => s.status === "available").length;

  // Handlers for Sponsor
  const openNewSponsor = () => {
    setEditingSponsor(null);
    setSponsorForm({
      name: "",
      logoUrl: "",
      websiteUrl: "",
      defaultTagline: "",
      defaultCtaText: "体验官方平台",
      defaultCtaUrl: "",
      larkCardTheme: "wathet",
      contactName: "",
      contactEmail: "",
      contactWechat: "",
      internalNotes: "",
    });
    setSponsorModalOpen(true);
  };

  const openEditSponsor = (sp: HeadlineSponsorDetail) => {
    setEditingSponsor(sp);
    setSponsorForm({
      name: sp.name,
      logoUrl: sp.logoUrl,
      websiteUrl: sp.websiteUrl,
      defaultTagline: sp.defaultTagline,
      defaultCtaText: sp.defaultCtaText,
      defaultCtaUrl: sp.defaultCtaUrl,
      larkCardTheme: sp.larkCardTheme || "wathet",
      contactName: sp.contactName || "",
      contactEmail: sp.contactEmail || "",
      contactWechat: sp.contactWechat || "",
      internalNotes: sp.internalNotes || "",
    });
    setSponsorModalOpen(true);
  };

  const handleSaveSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sponsorForm.name.trim() || !sponsorForm.logoUrl.trim() || !sponsorForm.websiteUrl.trim()) {
      alert("请填写品牌名称、高清Logo地址与官方主页链接");
      return;
    }

    setSavingSponsor(true);
    try {
      const url = editingSponsor
        ? `/api/admin/headline/sponsors/${editingSponsor.id}`
        : "/api/admin/headline/sponsors";
      const method = editingSponsor ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sponsorForm),
      });

      const json = await res.json();
      if (!res.ok || !json.item) {
        throw new Error(json.detail || "保存赞助商档案失败");
      }

      if (editingSponsor) {
        setSponsors((prev) => prev.map((s) => (s.id === json.item.id ? json.item : s)));
      } else {
        setSponsors((prev) => [json.item, ...prev]);
      }
      setSponsorModalOpen(false);
    } catch (err: any) {
      alert(err.message || "网络异常");
    } finally {
      setSavingSponsor(false);
    }
  };

  // Handlers for Slot
  const openEditSlot = (s: HeadlineSponsorSlotItem) => {
    setEditingSlot(s);
    setSlotForm({
      sponsorId: s.sponsor?.id || null,
      status: s.status,
      priceCny: s.priceCny,
      customTagline: s.customTagline || "",
      customCtaText: s.customCtaText || "",
      customCtaUrl: s.customCtaUrl || "",
      notes: s.notes || "",
    });
    setSlotModalOpen(true);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot) return;

    setSavingSlot(true);
    try {
      const res = await fetch(`/api/admin/headline/slots/${editingSlot.slotKey}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(slotForm),
      });

      const json = await res.json();
      if (!res.ok || !json.item) {
        throw new Error(json.detail || "保存档期排期失败");
      }

      setSlots((prev) => prev.map((s) => (s.slotKey === json.item.slotKey ? json.item : s)));
      setSlotModalOpen(false);
    } catch (err: any) {
      alert(err.message || "网络异常");
    } finally {
      setSavingSlot(false);
    }
  };

  // Handlers for Report
  const openReport = async (slotKey: string) => {
    setReportSlotKey(slotKey);
    setReportData(null);
    setCopiedReport(false);
    setReportModalOpen(true);
    setLoadingReport(true);

    try {
      const res = await fetch(`/api/admin/headline/reports/${slotKey}`);
      const json = await res.json();
      if (res.ok && json.report) {
        setReportData(json.report);
      } else {
        alert("获取月度结案报告失败: " + (json.detail || "本档期暂未检索到已发布的关联内参"));
      }
    } catch (err: any) {
      alert("加载报告异常: " + err.message);
    } finally {
      setLoadingReport(false);
    }
  };

  const copyReportMarkdown = () => {
    if (!reportData) return;

    const issuesLines = reportData.issues
      .map(
        (i) =>
          `| 第 ${i.issueNo} 期 | ${i.title} | ${i.clicksFeishu} | ${i.clicksWeb} | **${i.totalClicks}** |`
      )
      .join("\n");

    const md = `# 【量子基态飞书周报】Headline 独家冠名月度投放结案报告

> **合作伙伴**：${reportData.sponsorName}  
> **投放周期**：${reportData.periodRange}（档期：${reportData.slotKey}）  
> **交付状态**：已顺利履约交付完成

---

### 一、 核心受众触达与点击数据

* **累计推送期刊数**：${reportData.totalIssuesPushed} 期
* **覆盖企业飞书晨会群次**：${reportData.totalFeishuGroupsDelivered.toLocaleString()} 群次
* **预估技术决策层人次触达**：${reportData.estimatedReach.toLocaleString()} 人次
* **飞书客户端内直接点击**：${reportData.totalClicksFeishu.toLocaleString()} 次
* **网页端与外链扩散点击**：${reportData.totalClicksWeb.toLocaleString()} 次
* **累计总专属点击量 (Total Clicks)**：**${reportData.totalClicks.toLocaleString()}** 次
* **综合有效转化率 (CTR)**：**${reportData.overallCtr}%**

---

### 二、 各期详细点击审计明细

| 期数 | 内参标题 | 飞书端点击 | 网页端点击 | 总点击量 |
| :--- | :--- | :--- | :--- | :--- |
${issuesLines}

---

### 三、 读者画像与渠道信任背书

1. **核心受众分布**：直推 3,500+ 企业飞书晨会群，其中 CTO/技术总监占 42%、系统架构师占 38%、AI/大模型算法产研负责人占 20%；
2. **第一视觉落点**：卡片 Header 联合呈现与 Fold-1 黄金落点实现 100% 毫无遮挡的心智渗透；
3. **感谢合作**：再次感谢 **${reportData.sponsorName}** 对技术决策者高信噪比内参的深度支持与客观联合呈现！
`;

    navigator.clipboard.writeText(md).then(() => {
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 3000);
    });
  };

  return (
    <AdminPage
      title="飞书周报 Headline 独家冠名"
      subtitle="单月仅限 1 家独家伙伴垄断（绝对排他）。管理月度/季度排期席位、品牌资产档案及一键生成月度结案报告。"
      actions={
        <div className="flex items-center gap-2">
          <Link
            to="/sponsor"
            target="_blank"
            className="rounded-control border border-line-soft bg-surface px-3 py-1.5 text-[13px] font-medium text-ink-3 transition-colors hover:text-ink hover:bg-surface-2"
          >
            媒体手册刊例 ↗
          </Link>
          <button
            type="button"
            onClick={openNewSponsor}
            className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-1.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
          >
            <span>+ 新建赞助商档案</span>
          </button>
        </div>
      }
    >
      {/* Overview Stats */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Stat label="排期席位数" value={slots.length} hint="月度/季度档期" />
        <Stat label="履约执行中" value={activeCount} hint="本月独家联合呈现" tone="ok" />
        <Stat label="待售空缺席位" value={availableCount} hint="未来可抢订" tone={availableCount > 0 ? "warn" : "ok"} />
        <Stat label="锁定/签约刊例金" value={`¥${(totalRevenue / 10000).toFixed(1)}w`} hint="高毛利现金流基石" />
      </div>

      {/* Tabs */}
      <div className="mb-4 flex items-center gap-2 border-b border-line-soft pb-2">
        <button
          type="button"
          onClick={() => setTab("slots")}
          className={`rounded-control px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
            tab === "slots"
              ? "bg-ink font-semibold text-bg"
              : "text-ink-3 hover:text-ink hover:bg-surface-2"
          }`}
        >
          席位排期日历看板 ({slots.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("sponsors")}
          className={`rounded-control px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
            tab === "sponsors"
              ? "bg-ink font-semibold text-bg"
              : "text-ink-3 hover:text-ink hover:bg-surface-2"
          }`}
        >
          冠名赞助商客户档案 ({sponsors.length})
        </button>
      </div>

      {/* View 1: Slots Management */}
      {tab === "slots" && (
        <Card title="未来档期席位与履约状态" pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-line-soft bg-surface-2/60 text-[12px] font-semibold text-ink-3 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">档期代码</th>
                  <th className="px-4 py-3">周期类型</th>
                  <th className="px-4 py-3">排期状态</th>
                  <th className="px-4 py-3">冠名赞助伙伴</th>
                  <th className="px-4 py-3">刊例金额</th>
                  <th className="px-4 py-3">档期窗口</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft text-ink-2">
                {slots.map((s) => {
                  const statusConf = SLOT_STATUS_CONFIG[s.status] || {
                    label: s.status,
                    tone: "muted",
                  };
                  return (
                    <tr key={s.slotKey} className="hover:bg-surface-2/40 transition-colors">
                      <td className="px-4 py-3.5 font-mono font-bold text-ink">
                        {s.slotKey}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-[12px] text-ink-3">
                          {s.periodType === "quarterly" ? "季度战略 (13期)" : "月度独家 (4期)"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusConf.tone}>{statusConf.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        {s.sponsor ? (
                          <div className="flex items-center gap-2">
                            {s.sponsor.logoUrl ? (
                              <img
                                src={s.sponsor.logoUrl}
                                alt={s.sponsor.name}
                                className="h-5 w-5 rounded object-contain bg-zinc-900 p-0.5"
                              />
                            ) : null}
                            <span className="font-semibold text-ink">{s.sponsor.name}</span>
                          </div>
                        ) : (
                          <span className="text-ink-4 italic">暂未绑定赞助商</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-gold-deep">
                        ¥{s.priceCny.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-ink-3 font-mono">
                        {s.startDate} ~ {s.endDate}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditSlot(s)}
                            className="rounded px-2.5 py-1 text-[12px] font-medium text-accent hover:bg-accent-soft transition-colors"
                          >
                            配置席位
                          </button>
                          {(s.status === "active" || s.status === "completed" || s.sponsor) && (
                            <button
                              type="button"
                              onClick={() => openReport(s.slotKey)}
                              className="rounded bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 text-[12px] font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition-colors"
                            >
                              📊 结案报告
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* View 2: Sponsors Directory */}
      {tab === "sponsors" && (
        <Card title="冠名赞助商客户档案库" pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-line-soft bg-surface-2/60 text-[12px] font-semibold text-ink-3 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">品牌伙伴</th>
                  <th className="px-4 py-3">技术定位标语 (Tagline)</th>
                  <th className="px-4 py-3">卡片配色模版</th>
                  <th className="px-4 py-3">默认行动按钮 (CTA)</th>
                  <th className="px-4 py-3">对接联系人</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft text-ink-2">
                {sponsors.map((sp) => (
                  <tr key={sp.id} className="hover:bg-surface-2/40 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        {sp.logoUrl ? (
                          <img
                            src={sp.logoUrl}
                            alt={sp.name}
                            className="h-7 w-7 rounded-lg border border-line-soft bg-zinc-950 p-1 object-contain"
                          />
                        ) : null}
                        <div>
                          <div className="font-semibold text-ink">{sp.name}</div>
                          <a
                            href={sp.websiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11.5px] text-accent hover:underline"
                          >
                            {sp.websiteUrl}
                          </a>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-xs text-ink-2">
                      <div className="truncate" title={sp.defaultTagline}>
                        {sp.defaultTagline}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-surface-2 border border-line px-2 py-0.5 text-[11px] font-mono text-ink-3">
                        {THEME_LABELS[sp.larkCardTheme] || sp.larkCardTheme}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[12px]">
                      <span className="font-medium text-ink">{sp.defaultCtaText}</span>
                      <div className="truncate text-ink-4 text-[11px] max-w-xs" title={sp.defaultCtaUrl}>
                        {sp.defaultCtaUrl}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-ink-3">
                      <div>{sp.contactName || "—"}</div>
                      <div className="text-[11px] text-ink-4 font-mono">
                        {sp.contactWechat || sp.contactEmail || ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditSponsor(sp)}
                        className="rounded px-2.5 py-1 text-[12px] font-medium text-accent hover:bg-accent-soft transition-colors"
                      >
                        编辑
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Modal 1: Sponsor Create / Edit */}
      {sponsorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl border border-line-soft bg-surface p-6 shadow-xl">
            <h3 className="font-serif text-[18px] font-bold text-ink">
              {editingSponsor ? `编辑赞助商档案 · ${editingSponsor.name}` : "新建冠名赞助商客户档案"}
            </h3>
            <p className="mt-1 text-[12.5px] text-ink-3">
              维护赞助商品牌资产，将自动同步至飞书交互卡片与内参顶部冠名横幅。
            </p>

            <form onSubmit={handleSaveSponsor} className="mt-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-ink-3">品牌名称 *</label>
                  <input
                    type="text"
                    required
                    placeholder="例如：Supabase"
                    value={sponsorForm.name}
                    onChange={(e) => setSponsorForm({ ...sponsorForm, name: e.target.value })}
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3">官方网站 *</label>
                  <input
                    type="url"
                    required
                    placeholder="https://supabase.com"
                    value={sponsorForm.websiteUrl}
                    onChange={(e) => setSponsorForm({ ...sponsorForm, websiteUrl: e.target.value })}
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-ink-3">高清透明 Logo URL *</label>
                <input
                  type="url"
                  required
                  placeholder="https://.../supabase-logo.png"
                  value={sponsorForm.logoUrl}
                  onChange={(e) => setSponsorForm({ ...sponsorForm, logoUrl: e.target.value })}
                  className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-ink-3">默认技术定位标语 (Tagline) *</label>
                <input
                  type="text"
                  required
                  placeholder="下一代高性能 Postgres 全栈开发云"
                  value={sponsorForm.defaultTagline}
                  onChange={(e) => setSponsorForm({ ...sponsorForm, defaultTagline: e.target.value })}
                  className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-ink-3">默认行动点 (CTA 按钮文案)</label>
                  <input
                    type="text"
                    value={sponsorForm.defaultCtaText}
                    onChange={(e) => setSponsorForm({ ...sponsorForm, defaultCtaText: e.target.value })}
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3">飞书卡片配色模版</label>
                  <select
                    value={sponsorForm.larkCardTheme}
                    onChange={(e) => setSponsorForm({ ...sponsorForm, larkCardTheme: e.target.value })}
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  >
                    <option value="wathet">浅蓝极客 (wathet)</option>
                    <option value="carmine">暗红高贵 (carmine)</option>
                    <option value="turquoise">青绿翡翠 (turquoise)</option>
                    <option value="indigo">靛蓝科技 (indigo)</option>
                    <option value="violet">紫罗兰 (violet)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-ink-3">默认落地页 URL (Target URL)</label>
                <input
                  type="url"
                  placeholder="https://supabase.com/pricing"
                  value={sponsorForm.defaultCtaUrl}
                  onChange={(e) => setSponsorForm({ ...sponsorForm, defaultCtaUrl: e.target.value })}
                  className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-3 gap-3 border-t border-line-soft pt-3">
                <div>
                  <label className="block text-[12px] font-medium text-ink-3">对接人姓名</label>
                  <input
                    type="text"
                    value={sponsorForm.contactName || ""}
                    onChange={(e) => setSponsorForm({ ...sponsorForm, contactName: e.target.value })}
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3">微信号</label>
                  <input
                    type="text"
                    value={sponsorForm.contactWechat || ""}
                    onChange={(e) => setSponsorForm({ ...sponsorForm, contactWechat: e.target.value })}
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3">工作邮箱</label>
                  <input
                    type="email"
                    value={sponsorForm.contactEmail || ""}
                    onChange={(e) => setSponsorForm({ ...sponsorForm, contactEmail: e.target.value })}
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSponsorModalOpen(false)}
                  className="rounded-control border border-line-soft bg-surface px-3.5 py-1.5 text-[13px] font-medium text-ink-3 hover:text-ink"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={savingSponsor}
                  className="rounded-control bg-accent px-4 py-1.5 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                >
                  {savingSponsor ? "保存中..." : "确认保存"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Slot Update */}
      {slotModalOpen && editingSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-line-soft bg-surface p-6 shadow-xl">
            <h3 className="font-serif text-[18px] font-bold text-ink">
              配置档期席位 · {editingSlot.slotKey}
            </h3>
            <p className="mt-1 text-[12.5px] text-ink-3">
              当前周期：{editingSlot.startDate} ~ {editingSlot.endDate}
            </p>

            <form onSubmit={handleSaveSlot} className="mt-5 space-y-3.5">
              <div>
                <label className="block text-[12px] font-medium text-ink-3">指定冠名赞助商</label>
                <select
                  value={slotForm.sponsorId || ""}
                  onChange={(e) => setSlotForm({ ...slotForm, sponsorId: e.target.value || null })}
                  className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                >
                  <option value="">-- 暂无指定伙伴 (待定) --</option>
                  {sponsors.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      🌟 {sp.name}（{sp.defaultTagline}）
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-ink-3">席位状态</label>
                  <select
                    value={slotForm.status}
                    onChange={(e) => setSlotForm({ ...slotForm, status: e.target.value as HeadlineSlotStatus })}
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                  >
                    <option value="available">开放抢订 (available)</option>
                    <option value="reserved">商务锁定中 (reserved)</option>
                    <option value="active">履约执行中 (active)</option>
                    <option value="completed">已顺利结案 (completed)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-ink-3">合同刊例金额 (元)</label>
                  <input
                    type="number"
                    value={slotForm.priceCny}
                    onChange={(e) => setSlotForm({ ...slotForm, priceCny: Number(e.target.value) })}
                    className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-ink-3">
                  本档期特设标语 (可选，覆盖默认值)
                </label>
                <input
                  type="text"
                  placeholder="留空则自动继承赞助商档案默认标语"
                  value={slotForm.customTagline || ""}
                  onChange={(e) => setSlotForm({ ...slotForm, customTagline: e.target.value })}
                  className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-ink-3">
                  内部排期备忘
                </label>
                <textarea
                  rows={2}
                  placeholder="例如：经纬张总推荐，合同已走完，等待第43期周报上线"
                  value={slotForm.notes || ""}
                  onChange={(e) => setSlotForm({ ...slotForm, notes: e.target.value })}
                  className="mt-1 w-full rounded-control border border-line bg-surface p-2.5 text-[13px] text-ink focus:border-accent focus:outline-hidden"
                />
              </div>

              <div className="mt-5 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSlotModalOpen(false)}
                  className="rounded-control border border-line-soft bg-surface px-3.5 py-1.5 text-[13px] font-medium text-ink-3 hover:text-ink"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={savingSlot}
                  className="rounded-control bg-accent px-4 py-1.5 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                >
                  {savingSlot ? "保存中..." : "确认保存"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Monthly Settlement Report Modal */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl border border-line-soft bg-surface p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line-soft pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 px-3 py-0.5 text-[11px] font-bold text-amber-500">
                  <span>📊</span>
                  <span>官方结案交付数据报告</span>
                </div>
                <h3 className="mt-2 font-serif text-[20px] font-bold text-ink sm:text-[22px]">
                  {reportData?.sponsorName} · 飞书周报独家冠名投放结案报告
                </h3>
                <p className="mt-0.5 text-[12.5px] text-ink-3">
                  周期：{reportData?.periodRange}（档期：{reportSlotKey}）
                </p>
              </div>

              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="rounded-full p-2 text-ink-4 hover:bg-surface-2 hover:text-ink"
              >
                ✕
              </button>
            </div>

            {loadingReport ? (
              <div className="py-16 text-center text-[14px] text-ink-3">
                ⏳ 正在统计审计打点与飞书企业群投递数据...
              </div>
            ) : reportData ? (
              <div className="mt-6 space-y-6">
                {/* 4 Stat Cards */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                  <Stat
                    label="覆盖企业群次"
                    value={reportData.totalFeishuGroupsDelivered.toLocaleString()}
                    hint="晨会群直达"
                  />
                  <Stat
                    label="预估高管触达"
                    value={reportData.estimatedReach.toLocaleString()}
                    hint="~25人/企业群"
                  />
                  <Stat
                    label="总专属点击量"
                    value={reportData.totalClicks.toLocaleString()}
                    hint={`飞书: ${reportData.totalClicksFeishu} | 网页: ${reportData.totalClicksWeb}`}
                    tone="ok"
                  />
                  <Stat
                    label="综合点击率 (CTR)"
                    value={`${reportData.overallCtr}%`}
                    hint="高意向技术线选型"
                    tone="ok"
                  />
                </div>

                {/* Issues Breakdown */}
                <Card title="各期内参详细触达与点击明细" pad={false}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[13px]">
                      <thead className="border-b border-line-soft bg-surface-2/60 text-[12px] font-semibold text-ink-3">
                        <tr>
                          <th className="px-4 py-2.5">期数</th>
                          <th className="px-4 py-2.5">内参标题</th>
                          <th className="px-4 py-2.5">飞书客户端点击</th>
                          <th className="px-4 py-2.5">网页端点击</th>
                          <th className="px-4 py-2.5 font-bold">总点击量</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-soft">
                        {reportData.issues.map((i) => (
                          <tr key={i.issueNo} className="hover:bg-surface-2/40">
                            <td className="px-4 py-3 font-mono font-bold text-ink">
                              第 {i.issueNo} 期
                            </td>
                            <td className="px-4 py-3 font-medium text-ink max-w-xs truncate">
                              {i.title}
                            </td>
                            <td className="px-4 py-3 font-mono text-ink-2">
                              {i.clicksFeishu}
                            </td>
                            <td className="px-4 py-3 font-mono text-ink-2">
                              {i.clicksWeb}
                            </td>
                            <td className="px-4 py-3 font-mono font-bold text-accent">
                              {i.totalClicks}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>

                {/* Demographics & Methodology Box */}
                <div className="rounded-2xl border border-line-soft bg-surface-2/50 p-4.5 text-[12.5px] leading-relaxed text-ink-3 space-y-2">
                  <div className="font-bold text-ink text-[13px]">
                    👥 受众结构与企业群画像：
                  </div>
                  <p>
                    根据量子基态读者池认证统计，晨会群直达受众中，<strong>技术总监 / 产研架构师占比 42%</strong>，资深 AI / 大模型算法工程师占比 38%，公司创始人 / CTO 占比 20%，具备极高 B2B 软件与开发工具采购决策权。
                  </p>
                </div>

                {/* Action Bar */}
                <div className="flex items-center justify-between border-t border-line-soft pt-4">
                  <span className="text-[12px] text-ink-4">
                    数据已由量子基态独立点击防刷散列审计引擎核验
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={copyReportMarkdown}
                      className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90 transition-all shadow-xs"
                    >
                      <IconCheck size={14} />
                      <span>{copiedReport ? "已复制到剪贴板！" : "📋 复制 Markdown 结案报告"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportModalOpen(false)}
                      className="rounded-control border border-line-soft bg-surface px-4 py-2 text-[13px] font-medium text-ink-3 hover:text-ink"
                    >
                      关闭
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </AdminPage>
  );
}
