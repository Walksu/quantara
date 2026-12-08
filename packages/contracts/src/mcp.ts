// The MCP tool names, from the site's prefix (industry/site.ts): llms.txt, the agent page and the server
// list the same names.
import { SITE } from "@aihot/industry/site";

const p = SITE.mcpPrefix;

export const MCP_TOOL_NAMES = {
  latest: `${p}_get_latest`,
  search: `${p}_search`,
  hot: `${p}_get_hot_topics`,
  story: `${p}_get_story`,
  daily: `${p}_get_daily`,
  entityDossier: `${p}_query_entity_dossier`,
  // 开源动能与极客架构导读 Tools (Public Free Tier)
  trendingMomentum: `${p}_trending_momentum`,
  geekSummary: `${p}_geek_summary`,
  listSources: `${p}_list_sources`,
  // 商业专属高阶 Tools
  proInsight: `${p}_get_pro_insight`,
  benchmark: `${p}_query_benchmark_matrix`,
  interview: `${p}_get_expert_interview`,
  radar: `${p}_search_radar_signals`,
  agentResearch: `${p}_agent_research`,
  // 商业底层工蜂检索探针 Tools (Commercial Scout Primitive Tools)
  scoutSearch: `${p}_scout_search`,
  scoutInterviews: `${p}_scout_interviews`,
  scoutRadar: `${p}_scout_radar`,
  scoutArticles: `${p}_scout_articles`,
} as const;

export const MCP_TOOLS = Object.values(MCP_TOOL_NAMES).map((name) => ({ name }));

export const COMMERCIAL_MCP_TOOLS = new Set<string>([
  MCP_TOOL_NAMES.proInsight,
  MCP_TOOL_NAMES.benchmark,
  MCP_TOOL_NAMES.interview,
  MCP_TOOL_NAMES.radar,
  MCP_TOOL_NAMES.agentResearch,
  MCP_TOOL_NAMES.scoutSearch,
  MCP_TOOL_NAMES.scoutInterviews,
  MCP_TOOL_NAMES.scoutRadar,
  MCP_TOOL_NAMES.scoutArticles,
]);
