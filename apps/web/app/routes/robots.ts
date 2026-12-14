export async function loader() {
  const robotsTxt = `# ==============================================================================
# Quantara (星河会盟) Official Robots Policy
# https://xinghehuimeng.com.cn
# ==============================================================================

# 1. 允许主流商业及国际搜索引擎索引公开页面与资讯
User-agent: Googlebot
User-agent: Baiduspider
User-agent: Bingbot
User-agent: Sogou web spider
User-agent: 360Spider
User-agent: YandexBot
Allow: /
Allow: /en/
Allow: /watch
Allow: /interviews
Allow: /frontier
Allow: /frontier/collections/
Allow: /items/
Allow: /topics/
Allow: /articles/
Allow: /daily
Allow: /weekly
Allow: /monthly
Allow: /leaderboard
Allow: /llms.txt
Disallow: /admin/
Disallow: /api/
Disallow: /pro/checkout

# 2. 允许 AI 搜索与生成式引用引擎 (GEO - Generative Engine Optimization)
User-agent: PerplexityBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: Claude-Web
User-agent: ClaudeBot
User-agent: Google-Extended
User-agent: Applebot
User-agent: Applebot-Extended
Allow: /
Allow: /en/
Allow: /watch
Allow: /interviews
Allow: /frontier
Allow: /frontier/collections/
Allow: /items/
Allow: /topics/
Allow: /articles/
Allow: /daily
Allow: /weekly
Allow: /monthly
Allow: /leaderboard
Allow: /llms.txt
Disallow: /admin/
Disallow: /api/
Disallow: /pro/checkout

# 3. 严格封禁未经许可的大规模无版权 AI 训练采集器与爬虫
User-agent: CCBot
User-agent: Bytespider
User-agent: cohere-ai
User-agent: Diffbot
User-agent: FacebookBot
User-agent: Scrapy
User-agent: PetalBot
User-agent: Amazonbot
User-agent: Omgilibot
Disallow: /

# 4. 默认通用规则
User-agent: *
Allow: /
Allow: /en/
Allow: /watch
Allow: /interviews
Allow: /frontier
Allow: /frontier/collections/
Allow: /items/
Allow: /llms.txt
Allow: /api/v1/
Allow: /api/mcp
Disallow: /admin/
Disallow: /api/control/
Disallow: /api/admin/
Disallow: /api/
Disallow: /pro/checkout
Disallow: /starred
Disallow: /feedback

# 站点地图与 LLM 索引
Sitemap: https://xinghehuimeng.com.cn/sitemap.xml
`;

  return new Response(robotsTxt, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
