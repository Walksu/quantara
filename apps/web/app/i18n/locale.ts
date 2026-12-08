// Reader language lives in the path: Chinese stays at /library, English is /en/library.
// Article text is not translated. Admin, APIs, feeds, and files stay on their own paths.

export type Locale = "zh" | "en";

const FILE = /\.[a-z0-9]+$/i;

/** Paths that stay put in either language: admin, APIs, auth, and files. */
function fixedPath(path: string): boolean {
  if (FILE.test(path)) return true;
  return path === "/admin" || path.startsWith("/admin/") || path.startsWith("/api/") || path.startsWith("/auth/");
}

export function localeFromPathname(pathname: string): Locale {
  return pathname === "/en" || pathname.startsWith("/en/") ? "en" : "zh";
}

/** Path without the /en prefix. Query and hash are not part of a pathname. */
export function stripLocale(pathname: string): string {
  if (pathname === "/en") return "/";
  if (pathname.startsWith("/en/")) return pathname.slice(3) || "/";
  return pathname;
}

/**
 * Same page in `locale`. Chinese drops /en. English adds it, except for admin, files, and APIs.
 * `href` may include a query and a hash.
 */
export function localize(href: string, locale: Locale): string {
  const hashAt = href.indexOf("#");
  const hash = hashAt >= 0 ? href.slice(hashAt) : "";
  const beforeHash = hashAt >= 0 ? href.slice(0, hashAt) : href;
  const queryAt = beforeHash.indexOf("?");
  const path = queryAt >= 0 ? beforeHash.slice(0, queryAt) : beforeHash;
  const query = queryAt >= 0 ? beforeHash.slice(queryAt) : "";
  if (!path.startsWith("/") || path.startsWith("//")) return href;
  const bare = stripLocale(path);
  // Already-English links must stay English. Treating /en as fixed used to strip it back to Chinese.
  if (fixedPath(bare) || locale === "zh") return `${bare}${query}${hash}`;
  if (bare === "/") return `/en${query}${hash}`;
  return `/en${bare}${query}${hash}`;
}

export function localeFromRequest(request: Request): Locale {
  return localeFromPathname(new URL(request.url).pathname);
}

/** Redirect target that stays in the language of the request. */
export function localizedPath(request: Request, href: string): string {
  return localize(href, localeFromRequest(request));
}

export const CATEGORY_LABELS_EN: Record<string, string> = {
  "ai-models": "Models",
  "ai-products": "Products",
  embodied: "Embodied AI",
  industry: "Industry",
  paper: "Research",
  tip: "Tutorials",
  opinion: "Perspectives",
  finance: "Finance",
  "ai-fun": "AI Fun",
};

export const TAG_LABELS_EN: Record<string, string> = {
  "产品更新": "Product Update",
  "模型发布": "Model Release",
  "论文/研究": "Research",
  "开源/仓库": "Open Source",
  "开源生态": "Open Source",
  "教程/实践": "Tutorial",
  "现象/趋势": "Trend",
  "大佬观点": "Perspective",
  "评测/基准": "Benchmark",
  "安全/对齐": "Safety & Alignment",
  "行业动态": "Industry",
  "政策/监管": "Policy & Regulation",
  "金融科技": "FinTech",
  "量化/投研": "Quant & Research",
  "量化": "Quant",
  "Agent": "Agent",
  "智能体": "Agent",
  "编码": "Coding",
  "AI编码": "AI Coding",
  "推理": "Reasoning",
  "多模态": "Multimodal",
  "图像生成": "Image Gen",
  "视频": "Video",
  "AI视频": "AI Video",
  "语音": "Voice",
  "音频": "Audio",
  "具身智能": "Embodied AI",
  "端侧": "On-Device",
  "端侧AI": "Edge AI",
  "部署/工程": "Infra & Engineering",
  "数据/训练": "Data & Training",
  "MCP/工具调用": "MCP & Tools",
  "AI趣闻": "AI Fun",
  "非AI/通用工具": "Tools",
  "其他": "Other",
};
