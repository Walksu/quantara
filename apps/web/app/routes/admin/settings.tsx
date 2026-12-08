import { SITE } from "@aihot/industry/site";
import { useRef, useState } from "react";
import type { Route } from "./+types/settings";
import { adminGet } from "../../lib/admin.server";
import { useAdminAction } from "../../features/admin/action";
import { bj, num } from "../../features/admin/format";
import { AdminPage, Badge, Button, Card, DataTable, Input, ReasonDialog, Select } from "../../features/admin/ui";
import { toast } from "../../features/admin/toast";

interface Settings {
  contact: { wechatQr: string; feishuQr: string };
  targets: Array<{ key: string; purpose: string; kind: string; enabled: boolean; enabled_at: string | null; config_ref: string | null; note: string | null; deliveries_7d: number; last_sent_at: string | null }>;
  budgets: Array<{ service: string; per_minute: number; per_hour: number; per_day: number; note: string | null; updated_at: string; used_day: number; used_hour: number }>;
  xProvider?: {
    activeProvider: "socialdata" | "twitterapi_io";
    socialdataApiKey: string | null;
    twitterapiIoApiKey: string | null;
    pollingIntervalMinutes: number;
  };
}

export async function loader({ request }: Route.LoaderArgs) {
  return adminGet<Settings>(request, "/api/admin/settings");
}

export const meta: Route.MetaFunction = () => [{ title: `设置 · ${SITE.nameZh}后台` }];

function QrSlot({ slot, label, src }: { slot: "wechatQr" | "feishuQr"; label: string; src: string }) {
  const { run, pending } = useAdminAction();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-4">
      <img src={src} alt={label} className="size-28 rounded-card bg-white object-contain p-1.5 ring-1 ring-line" />
      <div>
        <div className="text-[14px] font-medium text-ink">{label}</div>
        <div className="mt-0.5 break-all font-mono text-[11.5px] text-ink-4">{src}</div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            if (file.size > 2 * 1024 * 1024) return toast("图片最大 2MB", "error");
            const image = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = reject;
              reader.readAsDataURL(file);
            });
            await run("POST", "/api/admin/settings/contact-qr", { slot, image }, { label: `qr-${slot}`, success: `${label}已更换，关于页 5 分钟内更新` });
          }}
        />
        <Button className="mt-2" size="sm" busy={pending === `qr-${slot}`} onClick={() => input.current?.click()}>更换图片</Button>
      </div>
    </div>
  );
}

function BudgetRow({ b }: { b: Settings["budgets"][number] }) {
  const { run, pending } = useAdminAction();
  const [v, setV] = useState({ perMinute: b.per_minute, perHour: b.per_hour, perDay: b.per_day });
  const [open, setOpen] = useState(false);
  const changed = v.perMinute !== b.per_minute || v.perHour !== b.per_hour || v.perDay !== b.per_day;
  return (
    <tr className="border-b border-line/70 last:border-0">
      <td className="px-3 py-2 font-mono text-[12.5px]">{b.service}</td>
      {(["perMinute", "perHour", "perDay"] as const).map((k) => (
        <td key={k} className="px-3 py-2">
          <Input type="number" min={0} className="!w-24 !py-1 text-right" value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} />
        </td>
      ))}
      <td className="num px-3 py-2 text-right text-ink-3">{num(b.used_hour)} / {num(b.used_day)}</td>
      <td className="px-3 py-2 text-right">
        <Button size="sm" tone="primary" disabled={!changed} onClick={() => setOpen(true)}>保存</Button>
        <ReasonDialog
          open={open}
          title={`调整 ${b.service} 的请求上限`}
          description="上限是付费请求的熔断：超过后请求暂停并按窗口重试。填 0 表示立即停用这个服务。"
          confirmLabel="保存"
          busy={pending === "budget"}
          onClose={() => setOpen(false)}
          onSubmit={async (reason) => (await run("PUT", `/api/admin/budgets/${encodeURIComponent(b.service)}`, { ...v, reason }, { label: "budget", success: "上限已更新" })) !== null}
        />
      </td>
    </tr>
  );
}

function TargetToggle({ t }: { t: Settings["targets"][number] }) {
  const { run, pending } = useAdminAction();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" tone={t.enabled ? "danger" : "primary"} onClick={() => setOpen(true)}>{t.enabled ? "停用" : "启用"}</Button>
      <ReasonDialog
        open={open}
        title={`${t.enabled ? "停用" : "启用"}：${t.note ?? t.key}`}
        description={t.enabled ? "停用后新的推送不再发往这个群。" : "启用时间会被记录：启用之前的内容不会补推。开发与彩排环境即使启用也不会真的发出。"}
        danger={t.enabled}
        confirmLabel={t.enabled ? "停用" : "启用"}
        busy={pending === "target"}
        onClose={() => setOpen(false)}
        onSubmit={async (reason) => (await run("POST", `/api/admin/notify-targets/${encodeURIComponent(t.key)}`, { enabled: !t.enabled, reason }, { label: "target", success: "已更新" })) !== null}
      />
    </>
  );
}

function XProviderCard({ initial }: { initial?: Settings["xProvider"] }) {
  const { run, pending } = useAdminAction();
  const [provider, setProvider] = useState<"socialdata" | "twitterapi_io">(initial?.activeProvider ?? "socialdata");
  const [socialdataKey, setSocialdataKey] = useState(initial?.socialdataApiKey ?? "");
  const [twitterapiIoKey, setTwitterapiIoKey] = useState(initial?.twitterapiIoApiKey ?? "");
  const [intervalMinutes, setIntervalMinutes] = useState(initial?.pollingIntervalMinutes ?? 240);
  const [open, setOpen] = useState(false);

  const changed =
    provider !== (initial?.activeProvider ?? "socialdata") ||
    socialdataKey !== (initial?.socialdataApiKey ?? "") ||
    twitterapiIoKey !== (initial?.twitterapiIoApiKey ?? "") ||
    intervalMinutes !== (initial?.pollingIntervalMinutes ?? 240);

  return (
    <Card
      title="推特 (X) 抓取服务商与轮询通道配置"
      right={
        <Badge tone={provider === "socialdata" ? "accent" : "info"}>
          当前生效：{provider === "socialdata" ? "SocialData" : "TwitterAPI.io"}
        </Badge>
      }
    >
      <div className="space-y-4 text-[13px]">
        <div>
          <label className="block text-[12.5px] font-medium text-ink-2 mb-2">选择活跃抓取渠道（可随时热切换）</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              onClick={() => setProvider("socialdata")}
              className={`cursor-pointer rounded-panel border p-3 transition-all ${
                provider === "socialdata"
                  ? "border-accent bg-accent/5 ring-1 ring-accent"
                  : "border-line-soft bg-surface hover:border-line-strong"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">SocialData (主用 / 默认)</span>
                {provider === "socialdata" && <Badge tone="accent">使用中</Badge>}
              </div>
              <p className="mt-1 text-[12px] text-ink-3">
                $0.20 / 1k 推文。支持按大 V 集合分片复合检索，长期稳定，原厂默认。
              </p>
            </div>

            <div
              onClick={() => setProvider("twitterapi_io")}
              className={`cursor-pointer rounded-panel border p-3 transition-all ${
                provider === "twitterapi_io"
                  ? "border-accent bg-accent/5 ring-1 ring-accent"
                  : "border-line-soft bg-surface hover:border-line-strong"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">TwitterAPI.io (备用方案)</span>
                {provider === "twitterapi_io" && <Badge tone="accent">使用中</Badge>}
              </div>
              <p className="mt-1 text-[12px] text-ink-3">
                $0.15 / 1k 推文。单价更低，具备独立备用 API Key，可作为故障灾备。
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div>
            <label className="block text-[12px] font-medium text-ink-3 mb-1">
              SocialData API Key {provider === "socialdata" && <span className="text-accent">*</span>}
            </label>
            <Input
              type="password"
              placeholder="12813|..."
              value={socialdataKey}
              onChange={(e) => setSocialdataKey(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-ink-3 mb-1">
              TwitterAPI.io API Key {provider === "twitterapi_io" && <span className="text-accent">*</span>}
            </label>
            <Input
              type="password"
              placeholder="输入 TwitterAPI.io 的 API Key"
              value={twitterapiIoKey}
              onChange={(e) => setTwitterapiIoKey(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-line-soft">
          <div>
            <div className="font-medium text-ink">全量推特信源轮询频率</div>
            <div className="text-[12px] text-ink-4">
              当前设置为每 {intervalMinutes} 分钟（约 {Math.round((intervalMinutes / 60) * 10) / 10} 小时）轮询一次。
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={intervalMinutes}
              onChange={(e) => setIntervalMinutes(Number(e.target.value))}
              className="!w-48 !py-1 text-ink"
            >
              <option value={30}>每 30 分钟 (高频)</option>
              <option value={60}>每 1 小时 (中频)</option>
              <option value={120}>每 2 小时 (标准)</option>
              <option value={240}>每 4 小时 (省额度推荐)</option>
              <option value={360}>每 6 小时 (极简)</option>
              <option value={720}>每 12 小时</option>
            </Select>
            <Button
              tone="primary"
              disabled={!changed}
              onClick={() => setOpen(true)}
            >
              保存通道设置
            </Button>
          </div>
        </div>
      </div>

      <ReasonDialog
        open={open}
        title="保存推特 (X) 抓取渠道与轮询设置"
        description="修改将实时热更新到系统运行内存中，无需重启服务。如果切换服务商，后续抓取任务将立刻走新渠道；若修改轮询时长，所有 X 信源的间隔将一并更新。"
        confirmLabel="确认保存"
        busy={pending === "x-provider"}
        onClose={() => setOpen(false)}
        onSubmit={async (reason) => {
          const res = await run(
            "POST",
            "/api/admin/settings/x-provider",
            {
              activeProvider: provider,
              socialdataApiKey: socialdataKey,
              twitterapiIoApiKey: twitterapiIoKey,
              pollingIntervalMinutes: intervalMinutes,
              reason,
            },
            { label: "x-provider", success: "推特抓取渠道设置已保存并实时生效" }
          );
          return res !== null;
        }}
      />
    </Card>
  );
}

export default function SettingsAdmin({ loaderData: s }: Route.ComponentProps) {
  return (
    <AdminPage title="设置" subtitle="不改代码即可替换的运营设置。每次修改都写入审计记录。">
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="关于页二维码">
          <div className="space-y-5">
            <QrSlot slot="wechatQr" label="微信公众号二维码" src={s.contact.wechatQr} />
            <QrSlot slot="feishuQr" label="飞书群二维码" src={s.contact.feishuQr} />
          </div>
        </Card>
        <Card title="通知目的地" pad={false}>
          <DataTable
            rows={s.targets}
            rowKey={(t) => t.key}
            columns={[
              { key: "k", label: "目的地", render: (t) => <div><div className="font-medium text-ink">{t.note ?? t.key}</div><div className="font-mono text-[11.5px] text-ink-4">{t.key} · {t.config_ref}</div></div> },
              { key: "e", label: "状态", render: (t) => (t.enabled ? <Badge tone="ok">启用于 {bj(t.enabled_at)}</Badge> : <Badge>停用</Badge>) },
              { key: "d", label: "7 天投递", align: "right", render: (t) => num(t.deliveries_7d) },
              { key: "a", label: "", align: "right", render: (t) => <TargetToggle t={t} /> },
            ]}
          />
        </Card>
      </div>

      <div className="mt-5">
        <XProviderCard initial={s.xProvider} />
      </div>

      <Card className="mt-5" title="付费请求上限" right={<span>已用：近 1 小时 / 近 24 小时</span>} pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[12px] text-ink-3">
                <th className="px-3 py-2 font-medium">服务</th>
                <th className="px-3 py-2 font-medium">每分钟</th>
                <th className="px-3 py-2 font-medium">每小时</th>
                <th className="px-3 py-2 font-medium">每天</th>
                <th className="px-3 py-2 text-right font-medium">已用</th>
                <th />
              </tr>
            </thead>
            <tbody>{s.budgets.map((b) => <BudgetRow key={`${b.service}-${b.updated_at}`} b={b} />)}</tbody>
          </table>
        </div>
      </Card>
    </AdminPage>
  );
}
