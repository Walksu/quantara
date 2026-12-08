import { useState, useRef, useEffect, useMemo, type ReactNode } from "react";
import { Link } from "react-router";
import type {
  AgentResearchCitation,
  AgentResearchFocusMode,
  AgentResearchMode,
  AgentResearchProgress,
} from "@aihot/contracts";
import { useMember } from "../../lib/member";
import {
  IconSparkles,
  IconSearch,
  IconFlame,
  IconUsers,
  IconApps,
  IconDoc,
  IconCheck,
  IconExternal,
  IconCopy,
  IconSend,
  IconTrash,
  IconChevronDown,
  IconChevronRight,
  IconMenu,
  IconClose,
  IconArrowUp,
  IconInfo,
  IconClock,
  IconBolt,
  IconHistory,
} from "../icons";

// ─────────────────────────────────────────────────────────────────────────────
// 常量与预设
// ─────────────────────────────────────────────────────────────────────────────

const PROMPT_SUGGESTIONS = [
  {
    tag: "技术选型",
    title: "业内 Agent 评估与 Sandbox 隔离开源方案",
    desc: "业内关于 Agent 评估和 Sandbox 隔离目前有哪些开源落地方案与架构取舍？",
    focusMode: "all" as const,
  },
  {
    tag: "领袖原声",
    title: "各大领袖对具身智能与算力瓶颈判断",
    desc: "Sam Altman 和各大领袖在近期闭门访谈中对具身智能和推理算力瓶颈的最新判断",
    focusMode: "interviews" as const,
  },
  {
    tag: "开源雷达",
    title: "最近发布的高性能端侧语音模型",
    desc: "最近有没有很牛逼的小语音模型（Speech-to-Speech）开源发布了？指标与权重如何？",
    focusMode: "radar" as const,
  },
  {
    tag: "深度横评",
    title: "端到端实时多模态低延迟路线对比",
    desc: "端到端实时多模态语音低延迟技术路线对比、显存占用与工程部署实践",
    focusMode: "products" as const,
  },
];

const FOCUS_MODES: Array<{
  key: AgentResearchFocusMode;
  label: string;
  icon: any;
  desc: string;
  badge: string;
}> = [
  {
    key: "all",
    label: "全域智库",
    icon: IconSparkles,
    desc: "跨资讯、访谈、雷达与专栏全量混合检索",
    badge: "256+ 权威源",
  },
  {
    key: "interviews",
    label: "深度访谈",
    icon: IconUsers,
    desc: "专查 759+ 篇顶尖领袖逐字稿与原声时间戳",
    badge: "759+ 逐字稿",
  },
  {
    key: "radar",
    label: "代码雷达",
    icon: IconFlame,
    desc: "GitHub Trending 实时算法与开源仓库指标",
    badge: "GitHub 实时",
  },
  {
    key: "products",
    label: "专栏拆解",
    icon: IconApps,
    desc: "深度架构剖析、白皮书与商业竞争策略",
    badge: "独家拆解",
  },
];

export interface ChatCitation extends AgentResearchCitation {}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  title?: string;
  citations?: ChatCitation[];
  progressLogs?: AgentResearchProgress[];
  stepMessage?: string;
  isStreaming?: boolean;
  focusMode?: AgentResearchFocusMode;
  mode?: AgentResearchMode;
  createdAt: number;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  focusMode: AgentResearchFocusMode;
  mode: AgentResearchMode;
}

const STORAGE_KEY = "quantara_agent_sessions_v2";

function createNewSession(initialTitle = "新探索对话"): ChatSession {
  return {
    id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: initialTitle,
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    focusMode: "all",
    mode: "deep",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Markdown 渲染组件 (支持代码块、表格、引用、列表、加粗与引用锚点)
// ─────────────────────────────────────────────────────────────────────────────

function renderInlineText(text: string, onCitationClick?: (index: number) => void): ReactNode[] {
  // 匹配 [[1]], [[2]], [1], [2], `code`, **bold**, [link](url)
  const regex = /(\[\[\d+\]\]|\[\d+\]|`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(regex);

  return parts.map((part, idx) => {
    if (!part) return null;

    // 1. 引用锚点 [[X]] 或 [X]
    const citationMatch = /^\[\[?(\d+)\]?\]$/.exec(part);
    if (citationMatch) {
      const num = parseInt(citationMatch[1]!, 10);
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onCitationClick?.(num - 1)}
          className="mx-0.5 inline-flex items-center rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300 cursor-pointer transition-colors"
          title={`查看引证 [[${num}]]`}
        >
          [[{num}]]
        </button>
      );
    }

    // 2. 行内代码 `code`
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          className="mx-0.5 rounded-md border border-line bg-bg-sunk px-1.5 py-0.5 font-mono text-[12px] text-ink"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    // 3. 加粗 **bold**
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }

    // 4. 超链接 [text](url)
    const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (linkMatch) {
      const [, label, href] = linkMatch;
      return (
        <a
          key={idx}
          href={href}
          target="_blank"
          rel="noreferrer"
          className="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
        >
          {label}
        </a>
      );
    }

    return <span key={idx}>{part}</span>;
  });
}

function MessageMarkdown({
  content,
  onCitationClick,
}: {
  content: string;
  onCitationClick?: (index: number) => void;
}) {
  const elements = useMemo(() => {
    if (!content) return [];
    const lines = content.replace(/\r\n/g, "\n").split("\n");
    const nodes: ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i]!;

      // 1. 空行
      if (!line.trim()) {
        i++;
        continue;
      }

      // 2. 代码块 ```lang ... ```
      if (line.trim().startsWith("```")) {
        const lang = line.trim().slice(3).trim();
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i]!.trim().startsWith("```")) {
          codeLines.push(lines[i]!);
          i++;
        }
        if (i < lines.length) i++; // 跳过结束 ```
        const codeText = codeLines.join("\n");
        nodes.push(
          <div
            key={`code_${i}`}
            className="group relative my-3 overflow-hidden rounded-xl border border-line bg-bg-sunk text-[13px] font-mono dark:bg-[#14161a]"
          >
            <div className="flex items-center justify-between border-b border-line px-3.5 py-1.5 text-[11px] text-ink-4">
              <span>{lang || "code"}</span>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(codeText)}
                className="opacity-0 group-hover:opacity-100 hover:text-ink cursor-pointer transition-opacity"
              >
                复制代码
              </button>
            </div>
            <pre className="overflow-x-auto p-3.5 leading-relaxed text-ink">
              <code>{codeText}</code>
            </pre>
          </div>
        );
        continue;
      }

      // 3. 表格 | col1 | col2 |
      if (line.trim().startsWith("|")) {
        const tableLines: string[] = [];
        while (i < lines.length && lines[i]!.trim().startsWith("|")) {
          tableLines.push(lines[i]!.trim());
          i++;
        }
        const rows = tableLines.map((l) =>
          l
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((c) => c.trim())
        );
        // 过滤分隔线 |---|---|
        const validRows = rows.filter((r) => !r.every((c) => /^:?-+:?$/.test(c)));
        if (validRows.length > 0) {
          const [headerRow, ...bodyRows] = validRows;
          nodes.push(
            <div key={`table_${i}`} className="my-3 overflow-x-auto rounded-xl border border-line">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line bg-bg-sunk text-ink font-semibold">
                    {headerRow?.map((h, hIdx) => (
                      <th key={hIdx} className="px-3.5 py-2.5">
                        {renderInlineText(h, onCitationClick)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {bodyRows.map((r, rIdx) => (
                    <tr key={rIdx} className="hover:bg-bg-sunk/40 transition-colors">
                      {r.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3.5 py-2 text-ink-2">
                          {renderInlineText(cell, onCitationClick)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        continue;
      }

      // 4. 标题 (##, ###, ####)
      const hMatch = /^(#{1,4})\s+(.+)$/.exec(line);
      if (hMatch) {
        const level = hMatch[1]!.length;
        const text = hMatch[2]!.trim();
        if (level === 1 || level === 2) {
          nodes.push(
            <h2
              key={`h_${i}`}
              className="mt-6 mb-2.5 text-[17px] font-bold tracking-tight text-ink first:mt-0 font-serif"
            >
              {renderInlineText(text, onCitationClick)}
            </h2>
          );
        } else if (level === 3) {
          nodes.push(
            <h3 key={`h_${i}`} className="mt-4 mb-2 text-[15px] font-bold text-ink">
              {renderInlineText(text, onCitationClick)}
            </h3>
          );
        } else {
          nodes.push(
            <h4 key={`h_${i}`} className="mt-3 mb-1.5 text-[14px] font-semibold text-ink-2">
              {renderInlineText(text, onCitationClick)}
            </h4>
          );
        }
        i++;
        continue;
      }

      // 5. 引用块 (> text)
      if (line.trim().startsWith(">")) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i]!.trim().startsWith(">")) {
          quoteLines.push(lines[i]!.replace(/^>\s?/, ""));
          i++;
        }
        nodes.push(
          <blockquote
            key={`quote_${i}`}
            className="my-3 border-l-3 border-amber-500/60 bg-amber-500/5 px-4 py-2.5 text-[13.5px] italic text-ink-2 rounded-r-xl"
          >
            {renderInlineText(quoteLines.join(" "), onCitationClick)}
          </blockquote>
        );
        continue;
      }

      // 6. 列表项 (- 或 * 或 1.)
      if (/^\s*[-*]\s+/.test(line) || /^\s*\d+[.．]\s+/.test(line)) {
        const isOrdered = /^\s*\d+[.．]\s+/.test(line);
        const listItems: string[] = [];
        while (
          i < lines.length &&
          (/^\s*[-*]\s+/.test(lines[i]!) ||
            /^\s*\d+[.．]\s+/.test(lines[i]!) ||
            (/^\s{2,}\S/.test(lines[i]!) && listItems.length))
        ) {
          const l = lines[i]!;
          if (/^\s{2,}\S/.test(l) && !/^\s*[-*]\s+/.test(l) && !/^\s*\d+[.．]\s+/.test(l)) {
            listItems[listItems.length - 1] += ` ${l.trim()}`;
          } else {
            listItems.push(l.replace(/^\s*(?:[-*]|\d+[.．])\s+/, ""));
          }
          i++;
        }
        if (isOrdered) {
          nodes.push(
            <ol key={`ol_${i}`} className="my-2.5 ml-5 list-decimal space-y-1 text-[13.5px] text-ink-2">
              {listItems.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {renderInlineText(item, onCitationClick)}
                </li>
              ))}
            </ol>
          );
        } else {
          nodes.push(
            <ul key={`ul_${i}`} className="my-2.5 ml-5 list-disc space-y-1 text-[13.5px] text-ink-2">
              {listItems.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {renderInlineText(item, onCitationClick)}
                </li>
              ))}
            </ul>
          );
        }
        continue;
      }

      // 7. 普通段落
      const paraLines: string[] = [];
      while (
        i < lines.length &&
        lines[i]!.trim() &&
        !lines[i]!.trim().startsWith("#") &&
        !lines[i]!.trim().startsWith("```") &&
        !lines[i]!.trim().startsWith("|") &&
        !lines[i]!.trim().startsWith(">") &&
        !/^\s*[-*]\s+/.test(lines[i]!) &&
        !/^\s*\d+[.．]\s+/.test(lines[i]!)
      ) {
        paraLines.push(lines[i]!.trim());
        i++;
      }
      nodes.push(
        <p key={`p_${i}`} className="my-2 text-[14px] leading-relaxed text-ink-2">
          {renderInlineText(paraLines.join(" "), onCitationClick)}
        </p>
      );
    }

    return nodes;
  }, [content, onCitationClick]);

  return <div className="space-y-1">{elements}</div>;
}

// ─────────────────────────────────────────────────────────────────────────────
// 主组件：ResearchCanvas (AI 对话界面)
// ─────────────────────────────────────────────────────────────────────────────

export function ResearchCanvas() {
  const { member, isPro, loading: memberLoading, openModal } = useMember();

  // 会话状态管理
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch {}
    }
    return [createNewSession()];
  });

  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    return sessions[0]?.id || "default";
  });

  // 输入控制
  const [inputQuery, setInputQuery] = useState("");
  const [focusMode, setFocusMode] = useState<AgentResearchFocusMode>("all");
  const [researchMode, setResearchMode] = useState<AgentResearchMode>("deep");
  const [isStreaming, setIsStreaming] = useState(false);
  const [showPaywallModal, setShowPaywallModal] = useState(false);
  const [activeCitationIndex, setActiveCitationIndex] = useState<number | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // 获取当前活跃会话
  const currentSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) || sessions[0] || createNewSession();
  }, [sessions, activeSessionId]);

  // 自动持久化存储会话到 LocalStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
      } catch {}
    }
  }, [sessions]);

  // 仅在有对话消息或流式输出时平滑滚动消息容器（避免在首屏空状态下滚动整个页面）
  const scrollToBottom = () => {
    if (currentSession.messages.length > 0 && messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  };

  useEffect(() => {
    if (currentSession.messages.length > 0 || isStreaming) {
      scrollToBottom();
    }
  }, [currentSession.messages, isStreaming]);

  // 动态调整 Textarea 高度
  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputQuery(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  };

  // 创建新会话
  const handleCreateNewSession = () => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    const newSess = createNewSession();
    setSessions((prev) => [newSess, ...prev]);
    setActiveSessionId(newSess.id);
    setInputQuery("");
    setIsMobileDrawerOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 50);
  };

  // 删除会话
  const handleDeleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (sessions.length <= 1) {
      // 最后一个会话则重置为空会话
      const fresh = createNewSession();
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
      return;
    }
    const remaining = sessions.filter((s) => s.id !== id);
    setSessions(remaining);
    if (activeSessionId === id) {
      setActiveSessionId(remaining[0]!.id);
    }
  };

  // 清空当前会话消息
  const handleClearCurrentSession = () => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSessionId
          ? { ...s, messages: [], title: "新探索对话", updatedAt: Date.now() }
          : s
      )
    );
  };

  // 终止生成
  const handleStopStreaming = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setIsStreaming(false);
  };

  // 发起提问与多智能体探索
  const handleSendMessage = async (targetQuery?: string) => {
    const q = (targetQuery || inputQuery).trim();
    if (!q || isStreaming) return;

    // 会员权限鉴权与拦截
    if (!member) {
      openModal("google");
      return;
    }

    if (!isPro) {
      setShowPaywallModal(true);
      return;
    }

    // 重置输入框
    setInputQuery("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    // 中断上一次可能未结束的流
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const userMessageId = `usr_${Date.now()}`;
    const assistantMessageId = `asst_${Date.now() + 1}`;

    const userMsg: ChatMessage = {
      id: userMessageId,
      role: "user",
      content: q,
      focusMode,
      mode: researchMode,
      createdAt: Date.now(),
    };

    const assistantMsg: ChatMessage = {
      id: assistantMessageId,
      role: "assistant",
      content: "",
      stepMessage: "正在解析课题意图与解构客观参数指标...",
      progressLogs: [],
      citations: [],
      isStreaming: true,
      focusMode,
      mode: researchMode,
      createdAt: Date.now(),
    };

    // 更新当前会话
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id === activeSessionId) {
          const isFirstMessage = s.messages.length === 0;
          return {
            ...s,
            title: isFirstMessage ? q.slice(0, 36) : s.title,
            messages: [...s.messages, userMsg, assistantMsg],
            updatedAt: Date.now(),
          };
        }
        return s;
      })
    );

    setIsStreaming(true);

    try {
      // 提取本会话历史上下文
      const history = currentSession.messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch("/api/site/agent/research/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          focusMode,
          mode: researchMode,
          history,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        if (res.status === 401) {
          openModal("google");
          throw new Error("请先登录账号以使用多智能体调研");
        }
        if (res.status === 403) {
          setShowPaywallModal(true);
          throw new Error("普通免费用户不可使用，请升级 PRO 会员解锁");
        }
        throw new Error(`服务器返回异常 (${res.status})`);
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) return;

      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() || "";

        for (const block of blocks) {
          const lines = block.split("\n");
          let eventType = "";
          let dataStr = "";

          for (const line of lines) {
            if (line.startsWith("event: ")) {
              eventType = line.replace("event: ", "").trim();
            } else if (line.startsWith("data: ")) {
              dataStr = line.replace("data: ", "").trim();
            }
          }

          if (!eventType || !dataStr) continue;

          try {
            const parsed = JSON.parse(dataStr);

            setSessions((prev) =>
              prev.map((s) => {
                if (s.id === activeSessionId) {
                  const updatedMessages = s.messages.map((m) => {
                    if (m.id === assistantMessageId) {
                      if (eventType === "step") {
                        return {
                          ...m,
                          stepMessage: parsed.message || m.stepMessage,
                          progressLogs: [
                            ...(m.progressLogs || []),
                            {
                              step: "planning",
                              totalTasks: 1,
                              completedTasks: 0,
                              message: parsed.message,
                            },
                          ],
                        };
                      } else if (eventType === "progress") {
                        return {
                          ...m,
                          stepMessage: parsed.message || m.stepMessage,
                          progressLogs: [...(m.progressLogs || []), parsed],
                        };
                      } else if (eventType === "report") {
                        return {
                          ...m,
                          title: parsed.title || m.title,
                          content: parsed.markdown || m.content,
                          citations: parsed.citations || m.citations,
                        };
                      } else if (eventType === "finish") {
                        return {
                          ...m,
                          isStreaming: false,
                        };
                      } else if (eventType === "error") {
                        return {
                          ...m,
                          isStreaming: false,
                          content: m.content || `⚠️ 探索生成遇到问题: ${parsed.message || "未知错误"}`,
                        };
                      }
                    }
                    return m;
                  });
                  return { ...s, messages: updatedMessages, updatedAt: Date.now() };
                }
                return s;
              })
            );
          } catch {}
        }
      }
    } catch (err: any) {
      if (err.name !== "AbortError") {
        setSessions((prev) =>
          prev.map((s) => {
            if (s.id === activeSessionId) {
              const updatedMessages = s.messages.map((m) => {
                if (m.id === assistantMessageId) {
                  return {
                    ...m,
                    isStreaming: false,
                    content: m.content || `⚠️ 探索中断: ${err.message}`,
                  };
                }
                return m;
              });
              return { ...s, messages: updatedMessages };
            }
            return s;
          })
        );
      }
    } finally {
      setIsStreaming(false);
      // 结束时确保 assistant 消息的 streaming 状态复位
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id === activeSessionId) {
            return {
              ...s,
              messages: s.messages.map((m) =>
                m.id === assistantMessageId ? { ...m, isStreaming: false } : m
              ),
            };
          }
          return s;
        })
      );
    }
  };

  // 复制研报内容
  const handleCopyReport = (msgId: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMessageId(msgId);
    setTimeout(() => setCopiedMessageId(null), 2000);
  };

  return (
    <div className="relative flex h-[calc(100dvh-100px)] min-h-[620px] max-h-[900px] w-full overflow-hidden rounded-2xl border border-line bg-surface shadow-xs">
      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 左侧：历史会话与导航侧边栏 (Desktop + Mobile Drawer)                */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div
        className={`${
          isSidebarOpen ? "w-[280px]" : "w-0"
        } hidden shrink-0 flex-col border-r border-line bg-surface-2 transition-all duration-200 md:flex overflow-hidden`}
      >
        {/* 新建对话按钮 */}
        <div className="p-3.5 border-b border-line">
          <button
            type="button"
            onClick={handleCreateNewSession}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-xs font-semibold text-surface shadow-xs transition hover:opacity-90 cursor-pointer"
          >
            <IconSparkles size={14} className="text-amber-400" />
            <span>新建探索会话</span>
          </button>
        </div>

        {/* 历史会话列表 */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
          <div className="px-2 py-1 text-[11px] font-semibold tracking-wider text-ink-4 uppercase">
            探索历史 ({sessions.length})
          </div>

          {sessions.map((sess) => {
            const isActive = sess.id === activeSessionId;
            return (
              <div
                key={sess.id}
                onClick={() => setActiveSessionId(sess.id)}
                className={`group flex items-center justify-between rounded-xl px-3 py-2 text-xs transition cursor-pointer ${
                  isActive
                    ? "bg-accent/10 border border-accent/25 text-ink font-medium shadow-2xs"
                    : "text-ink-3 hover:bg-bg-sunk hover:text-ink"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <IconDoc
                    size={13}
                    className={isActive ? "text-accent shrink-0" : "text-ink-4 shrink-0"}
                  />
                  <span className="truncate">{sess.title}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteSession(sess.id, e)}
                  title="删除此会话"
                  className="opacity-0 group-hover:opacity-100 p-1 text-ink-4 hover:text-hot cursor-pointer transition-opacity"
                >
                  <IconTrash size={12} />
                </button>
              </div>
            );
          })}
        </div>

        {/* 底部 PRO 权益与护城河指标卡片 */}
        <div className="p-3 border-t border-line bg-bg-sunk/40 text-xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-semibold text-ink flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              {isPro ? "PRO 尊享专线" : "未解锁 PRO"}
            </span>
            {isPro && (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                无限次
              </span>
            )}
          </div>
          <p className="text-[11px] text-ink-4 leading-normal">
            基于 256+ 官方信源、759+ 访谈原声与 GitHub Trending 实时雷达
          </p>
          {!isPro && (
            <Link
              to="/pro?tab=membership#pricing"
              className="mt-2.5 block text-center rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-2xs hover:bg-amber-700"
            >
              升级 PRO (¥229/年) →
            </Link>
          )}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 移动端侧边抽屉 (Drawer)                                            */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-xs"
            onClick={() => setIsMobileDrawerOpen(false)}
          />
          <div className="relative z-10 flex w-72 flex-col bg-surface p-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <span className="text-sm font-bold text-ink">探索会话历史</span>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="p-1 text-ink-4 hover:text-ink cursor-pointer"
              >
                <IconClose size={16} />
              </button>
            </div>
            <button
              type="button"
              onClick={handleCreateNewSession}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2 text-xs font-semibold text-surface"
            >
              <IconSparkles size={14} className="text-amber-400" />
              <span>新建会话</span>
            </button>
            <div className="flex-1 overflow-y-auto py-3 space-y-1">
              {sessions.map((sess) => (
                <div
                  key={sess.id}
                  onClick={() => {
                    setActiveSessionId(sess.id);
                    setIsMobileDrawerOpen(false);
                  }}
                  className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs ${
                    sess.id === activeSessionId
                      ? "bg-accent/10 text-accent font-medium"
                      : "text-ink-3 hover:bg-bg-sunk"
                  }`}
                >
                  <span className="truncate">{sess.title}</span>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteSession(sess.id, e)}
                    className="p-1 text-ink-4 hover:text-hot"
                  >
                    <IconTrash size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 右侧：主对话互动区域 (Chat Area)                                    */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="flex flex-1 flex-col min-w-0 bg-surface">
        {/* 顶部交互 Bar */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            {/* 侧边栏折叠按钮 (Desktop) */}
            <button
              type="button"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="hidden md:flex p-1.5 rounded-lg text-ink-3 hover:bg-bg-sunk hover:text-ink cursor-pointer transition-colors"
              title={isSidebarOpen ? "收起侧边栏" : "展开侧边栏"}
            >
              <IconMenu size={16} />
            </button>
            {/* 移动端菜单按钮 */}
            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              className="md:hidden p-1.5 rounded-lg text-ink-3 hover:bg-bg-sunk hover:text-ink cursor-pointer"
            >
              <IconMenu size={16} />
            </button>

            {/* Agent 标题与标签 */}
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600">
                <IconSparkles size={15} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-xs sm:text-sm font-bold text-ink truncate">
                    基态探索 · 垂直行业知识 Agent
                  </h1>
                  <span className="hidden sm:inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                    Radar Engine 2.0
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 模式选择与会话重置 */}
          <div className="flex items-center gap-2">
            {/* 模式切换 (深度研报 vs 快速秒答) */}
            <button
              type="button"
              onClick={() => setResearchMode(researchMode === "deep" ? "fast" : "deep")}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-3 hover:border-ink-4 hover:text-ink cursor-pointer transition-colors"
              title="切换探索模式"
            >
              {researchMode === "deep" ? (
                <>
                  <span className="text-amber-500">🔬</span>
                  <span>深度多探针研报</span>
                </>
              ) : (
                <>
                  <IconBolt size={12} className="text-accent" />
                  <span>快轨秒答模式</span>
                </>
              )}
            </button>

            {/* 清空本会话 */}
            {currentSession.messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearCurrentSession}
                className="rounded-lg p-1.5 text-ink-4 hover:bg-bg-sunk hover:text-ink cursor-pointer transition-colors"
                title="清空当前会话消息"
              >
                <IconTrash size={15} />
              </button>
            )}
          </div>
        </div>

        {/* 中间对话消息流容器 (Messages Viewport) */}
        <div ref={messagesContainerRef} className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-4xl space-y-6">
            {/* ───────────────────────────────────────────────────────────── */}
            {/* 空会话欢迎界面 (Welcome Empty State)                          */}
            {/* ───────────────────────────────────────────────────────────── */}
            {currentSession.messages.length === 0 && (
              <div className="py-6 sm:py-10">
                {/* 居中 Hero 介绍 */}
                <div className="text-center max-w-xl mx-auto">
                  <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-gradient-to-tr from-amber-500/20 via-amber-500/10 to-transparent text-amber-600 shadow-sm">
                    <IconSparkles size={28} />
                  </div>
                  <h2 className="mt-4 text-xl sm:text-2xl font-bold tracking-tight text-ink font-serif">
                    你好！我是 Quantara 垂直领域知识 Agent
                  </h2>
                  <p className="mt-2 text-xs sm:text-sm leading-relaxed text-ink-3">
                    由全网 256+ 权威技术信源、759+ 顶尖创始人访谈逐字稿与实时 GitHub 雷达驱动。
                    输入任意 AI、模型工程或行业架构课题，智能体将自动规划探针、解构客观参数并生成带严密溯源的研报。
                  </p>
                </div>

                {/* 聚焦领域选择 (4 个大卡片) */}
                <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {FOCUS_MODES.map((mode) => {
                    const Icon = mode.icon;
                    const isActive = focusMode === mode.key;
                    return (
                      <button
                        key={mode.key}
                        type="button"
                        onClick={() => setFocusMode(mode.key)}
                        className={`flex flex-col items-start rounded-xl p-3.5 text-left transition cursor-pointer ${
                          isActive
                            ? "border-2 border-amber-500 bg-amber-500/5 shadow-xs"
                            : "border border-line bg-surface-2 hover:border-ink-4 hover:bg-bg-sunk"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between mb-2">
                          <div
                            className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                              isActive
                                ? "bg-amber-500 text-white"
                                : "bg-bg-sunk text-ink-3"
                            }`}
                          >
                            <Icon size={14} />
                          </div>
                          <span className="text-[10px] font-semibold text-ink-4 uppercase">
                            {mode.badge}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-ink">{mode.label}</span>
                        <p className="mt-1 text-[11px] text-ink-3 line-clamp-2 leading-tight">
                          {mode.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* 推荐探索问题 (2x2 Grid) */}
                <div className="mt-8">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-3 mb-3">
                    <IconFlame size={14} className="text-amber-500" />
                    <span>猜你想问 · 启发式探索课题</span>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {PROMPT_SUGGESTIONS.map((sug, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setFocusMode(sug.focusMode);
                          setInputQuery(sug.desc);
                          handleSendMessage(sug.desc);
                        }}
                        className="group flex flex-col justify-between rounded-xl border border-line bg-surface-2 p-3.5 text-left transition hover:border-amber-500/50 hover:bg-amber-500/5 cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="rounded bg-bg-sunk px-1.5 py-0.5 text-[10px] font-semibold text-ink-4 group-hover:text-amber-600 transition-colors">
                              {sug.tag}
                            </span>
                            <span className="text-[11px] text-amber-600 opacity-0 group-hover:opacity-100 transition-opacity">
                              立即探索 ↗
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-ink">{sug.title}</div>
                          <p className="mt-1 text-[11.5px] text-ink-3 leading-snug line-clamp-2">
                            {sug.desc}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ───────────────────────────────────────────────────────────── */}
            {/* 消息对话气泡流 (Active Chat Stream)                          */}
            {/* ───────────────────────────────────────────────────────────── */}
            {currentSession.messages.map((msg) => {
              const isUser = msg.role === "user";

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl border border-line bg-bg-sunk p-4 text-xs sm:text-sm text-ink shadow-2xs">
                      <div className="mb-1 flex items-center justify-end gap-2 text-[11px] text-ink-4">
                        <span>提问</span>
                        {msg.focusMode && (
                          <span className="rounded bg-surface px-1.5 py-0.2 font-mono">
                            {FOCUS_MODES.find((f) => f.key === msg.focusMode)?.label || "全域"}
                          </span>
                        )}
                        <span>·</span>
                        <span>{new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                      <div className="font-medium leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </div>
                    </div>
                  </div>
                );
              }

              // Assistant 消息渲染
              return (
                <div key={msg.id} className="flex gap-3 sm:gap-4 items-start">
                  {/* Agent 头像 */}
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-600 mt-0.5 shadow-2xs">
                    <IconSparkles size={16} />
                  </div>

                  {/* 研报卡片主体 */}
                  <div className="flex-1 min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-6 shadow-2xs space-y-4">
                    {/* 标题 */}
                    {msg.title && (
                      <h2 className="text-base sm:text-lg font-bold tracking-tight text-ink font-serif border-b border-line pb-3">
                        {msg.title}
                      </h2>
                    )}

                    {/* Agent 探针检索轨迹折叠栏 (Thinking Accordion) */}
                    {(msg.isStreaming || (msg.progressLogs && msg.progressLogs.length > 0)) && (
                      <details
                        open={msg.isStreaming}
                        className="group rounded-xl border border-line bg-surface-2 p-3 text-xs transition"
                      >
                        <summary className="flex items-center justify-between font-semibold text-ink-2 cursor-pointer list-none">
                          <div className="flex items-center gap-2">
                            {msg.isStreaming ? (
                              <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                              </span>
                            ) : (
                              <IconCheck size={13} className="text-ok" />
                            )}
                            <span>
                              {msg.isStreaming
                                ? msg.stepMessage || "Agent 探针多源下潜中..."
                                : `Agent 协作轨迹 (${msg.progressLogs?.length || 0} 个探针动作已核验)`}
                            </span>
                          </div>
                          <IconChevronDown
                            size={14}
                            className="text-ink-4 transition-transform group-open:rotate-180"
                          />
                        </summary>

                        <div className="mt-3 border-t border-line/60 pt-2.5 space-y-1.5 max-h-48 overflow-y-auto text-[11.5px] text-ink-3">
                          {msg.progressLogs?.map((log, i) => (
                            <div key={i} className="flex items-start gap-2">
                              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                              <span className="leading-tight">{log.message}</span>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}

                    {/* 权威引证抽屉 (Citations Strip) */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="rounded-xl border border-line bg-bg-sunk/50 p-3 text-xs">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-bold text-ink-2 uppercase tracking-wider text-[11px]">
                            权威引证溯源 ({msg.citations.length})
                          </span>
                          <span className="text-[10px] text-ink-4">已完成交叉对齐</span>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                          {msg.citations.map((c, idx) => (
                            <div
                              key={idx}
                              id={`citation-${msg.id}-${idx}`}
                              className={`rounded-lg border p-2.5 transition ${
                                activeCitationIndex === idx
                                  ? "border-amber-500 bg-amber-500/10 shadow-xs"
                                  : "border-line bg-surface hover:border-ink-4"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="font-semibold text-ink line-clamp-1">
                                  [[{idx + 1}]] {c.title}
                                </span>
                                <span className="rounded bg-bg-sunk px-1 py-0.2 text-[9.5px] font-mono text-ink-4 uppercase">
                                  {c.sourceType}
                                </span>
                              </div>
                              <p className="text-[11px] text-ink-3 line-clamp-2 leading-snug">
                                {c.learning}
                              </p>
                              {c.url && (
                                <a
                                  href={c.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-amber-600 hover:underline"
                                >
                                  <span>查看出处详情</span>
                                  <IconExternal size={10} />
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 正文 Markdown 渲染 */}
                    {msg.content ? (
                      <div className="prose max-w-none text-ink">
                        <MessageMarkdown
                          content={msg.content}
                          onCitationClick={(idx) => {
                            setActiveCitationIndex(idx);
                            const el = document.getElementById(`citation-${msg.id}-${idx}`);
                            el?.scrollIntoView({ behavior: "smooth", block: "center" });
                          }}
                        />
                      </div>
                    ) : (
                      msg.isStreaming && (
                        <div className="flex items-center gap-2 py-3 text-xs text-ink-4">
                          <span className="h-2 w-2 animate-ping rounded-full bg-amber-500" />
                          <span>正在根据多源证据撰写严密结构化研报...</span>
                        </div>
                      )
                    )}

                    {/* 消息底部操作栏 */}
                    <div className="flex items-center justify-between border-t border-line/60 pt-3 text-[11px] text-ink-4">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleCopyReport(msg.id, msg.content)}
                          className="flex items-center gap-1 hover:text-ink cursor-pointer transition-colors"
                        >
                          {copiedMessageId === msg.id ? (
                            <>
                              <IconCheck size={12} className="text-ok" />
                              <span className="text-ok">已复制研报</span>
                            </>
                          ) : (
                            <>
                              <IconCopy size={12} />
                              <span>一键复制</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const prevUserMsg = currentSession.messages
                              .slice(0, currentSession.messages.indexOf(msg))
                              .filter((m) => m.role === "user")
                              .pop();
                            if (prevUserMsg) {
                              handleSendMessage(prevUserMsg.content);
                            }
                          }}
                          className="flex items-center gap-1 hover:text-ink cursor-pointer transition-colors"
                        >
                          <IconHistory size={12} />
                          <span>重新深入调研</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 text-[10.5px]">
                        <span>{msg.content ? `${msg.content.length} 字符` : ""}</span>
                        {msg.citations && msg.citations.length > 0 && (
                          <span>· {msg.citations.length} 条权威引证</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* ───────────────────────────────────────────────────────────── */}
        {/* 底部输入控制台 (Command Dock / Input Bar)                     */}
        {/* ───────────────────────────────────────────────────────────── */}
        <div className="shrink-0 border-t border-line bg-surface p-3 sm:p-4">
          <div className="mx-auto max-w-4xl">
            {/* 输入框主卡片 */}
            <div className="relative rounded-2xl border border-line-strong bg-surface-2 p-2.5 sm:p-3 shadow-xs transition-focus-within focus-within:border-ink-4">
              {/* 多行输入文本域 */}
              <textarea
                ref={textareaRef}
                rows={1}
                value={inputQuery}
                onChange={handleTextareaInput}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={
                  !isPro
                    ? "【PRO 会员专享】向 Quantara 垂直知识库提问（回车发送，Shift + Enter 换行）"
                    : "向 Quantara 垂直智库提问，智能体将自动规划探针并严密溯源..."
                }
                className="w-full resize-none bg-transparent px-2 text-xs sm:text-sm text-ink outline-none placeholder:text-ink-4"
                style={{ maxHeight: "160px" }}
              />

              {/* 输入框底部功能条 */}
              <div className="mt-2 flex items-center justify-between pt-2 border-t border-line/60">
                {/* 左侧：聚焦源选择与模式微调 */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {/* Focus Mode Pill */}
                  <div className="relative">
                    <select
                      value={focusMode}
                      onChange={(e) => setFocusMode(e.target.value as AgentResearchFocusMode)}
                      className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-3 hover:text-ink outline-none cursor-pointer"
                    >
                      {FOCUS_MODES.map((f) => (
                        <option key={f.key} value={f.key}>
                          {f.label} ({f.badge})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 模式切换 (深度 / 快速) */}
                  <button
                    type="button"
                    onClick={() => setResearchMode(researchMode === "deep" ? "fast" : "deep")}
                    className="rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink-3 hover:text-ink cursor-pointer"
                  >
                    {researchMode === "deep" ? "🔬 深度研报" : "⚡ 秒答快轨"}
                  </button>
                </div>

                {/* 右侧：发送 / 终止按钮 */}
                <div className="flex items-center gap-2">
                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={handleStopStreaming}
                      className="flex items-center gap-1 rounded-xl bg-hot px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:opacity-90 cursor-pointer"
                      title="停止生成"
                    >
                      <span className="h-2 w-2 rounded-xs bg-white" />
                      <span>停止</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendMessage()}
                      disabled={!inputQuery.trim()}
                      className="flex items-center justify-center rounded-xl bg-ink p-2 text-surface shadow-xs transition hover:opacity-90 disabled:opacity-30 cursor-pointer"
                      title="发送 (Enter)"
                    >
                      <IconSend size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 底部免责声明与快捷键提示 */}
            <div className="mt-2 text-center text-[11px] text-ink-4">
              <span>✦ 内容由 Quantara 垂直知识库多智能体协同生成 · 严密溯源至站内真实数据资产</span>
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* PRO 会员权益升级弹窗 (Modal)                                       */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {showPaywallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 backdrop-blur-xs">
          <div className="relative w-full max-w-lg rounded-3xl border border-amber-500/40 bg-surface p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setShowPaywallModal(false)}
              className="absolute right-4 top-4 text-ink-4 hover:text-ink cursor-pointer p-1"
            >
              <IconClose size={18} />
            </button>

            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <IconSparkles size={12} />
              <span>PRO 会员独家专属</span>
            </div>

            <h3 className="mt-3 text-xl font-bold tracking-tight text-ink font-serif">
              多智能体知识探索仅对 PRO 会员开放
            </h3>

            <p className="mt-2 text-xs leading-relaxed text-ink-3">
              为了保障深度调研的计算资源与分析深度，知识库多智能体探索引擎专为量化基态 PRO
              会员与企业团队版提供。
            </p>

            <div className="mt-4 space-y-2 text-xs text-ink-2">
              <div className="flex items-center gap-2">
                <IconCheck size={14} className="text-ok shrink-0" />
                <span>独家穿透 759+ 顶尖创始人访谈逐字稿与原声时间戳</span>
              </div>
              <div className="flex items-center gap-2">
                <IconCheck size={14} className="text-ok shrink-0" />
                <span>实时 GitHub Trending 算法雷达与开源权重指标</span>
              </div>
              <div className="flex items-center gap-2">
                <IconCheck size={14} className="text-ok shrink-0" />
                <span>无限次生成客观解构、带 [[编号]] 权威引证的行业横评研报</span>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <Link
                to="/pro?tab=membership#pricing"
                className="flex-1 text-center rounded-xl bg-ink py-2.5 text-xs font-semibold text-surface shadow-xs hover:opacity-90"
              >
                开通 PRO 会员 (¥229/年) →
              </Link>
              <button
                type="button"
                onClick={() => {
                  setShowPaywallModal(false);
                  openModal("key");
                }}
                className="rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-xs font-medium text-ink hover:border-ink-4 cursor-pointer"
              >
                授权码激活
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
