import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCES_PATH = path.resolve(__dirname, "../industry/sources.json");

const PAPER_FEED_RULES = {
  allowed_categories: ["paper"],
  exclude_from_timeline: true,
  exclude_from_selected: true,
  force_category: "paper",
  fixed_interval_minutes: 1440,
  paper_only: true,
};

const OPENALEX_DROP_TITLES = [
  "table of contents",
  "editorial board",
  "publication information",
  "society information",
  "special issue",
  "correction:",
  "erratum",
  "preface",
  "front matter",
  "back matter",
  "call for papers",
  "author index",
  "subject index",
  "guest editorial",
  "in memoriam",
];

const LAB_PAPER_NOISE_FILTER = {
  requireMatches: [
    "paper",
    "arxiv",
    "technical report",
    "preprint",
    "research",
    "abstract",
    "benchmark",
    "evaluation",
    "theorem",
    "methodology",
    "experiments",
    "dataset",
    "model",
    "agent",
    "reasoning",
    "robotics",
    "embodied",
    "论文",
    "技术报告",
    "实验",
  ],
  dropMarkersTitleOnly: [
    "hiring",
    "careers",
    "podcast",
    "webinar",
    "pricing",
    "terms of service",
    "privacy policy",
    "partnership",
    "funding",
    "series a",
    "series b",
    "valuation",
    "event",
    "conference recap",
    "model safety",
    "招聘",
    "融资",
    "商业化",
    "降价",
  ],
};

const OPENALEX_COMMON_CONFIG = {
  itemsPath: "results",
  titlePaths: ["title"],
  abstractInvertedIndexPath: "abstract_inverted_index",
  publishedAtPath: "publication_date",
  externalIdPath: "id",
  urlTemplate: "{raw:primary_location.landing_page_url}",
  urlTemplateFallback: "{raw:doi}",
  ingestNoiseFilter: {
    dropMarkersTitleOnly: OPENALEX_DROP_TITLES,
  },
  _aihot: {
    initialBackfillLimit: 15,
  },
};

function makePaperSource(def) {
  return {
    id: def.id,
    name: "quantara",
    kind: def.kind,
    config: def.config,
    tier: def.tier ?? "T1",
    first_party: def.first_party ?? false,
    owner_entity_id: def.owner_entity_id ?? null,
    participation_mode: "editorial",
    interval_minutes: 1440,
    tags: def.tags ?? ["学术", "论文"],
    site_fulltext: false,
    syndicate_fulltext: false,
    enabled: true,
    feed_rules: PAPER_FEED_RULES,
  };
}

// Legacy/broken directory-page or nav-scraping sources to remove
const REMOVE_IDS = new Set([
  "paper-pmlr",
  "paper-acl-anthology",
  "paper-cvf-openaccess",
  "paper-alphasignal",
  "paper-lab-deepseek",
  "paper-lab-meta-fair",
  "paper-cool",
]);

const PAPER_SOURCES = [
  // 1. Curated & Community High-Signal Paper Sources
  makePaperSource({
    id: "paper-dair-ai",
    kind: "web_list",
    config: {
      url: "https://academy.dair.ai/papers",
      parseMode: "html",
      resolvePapersFromLinks: true,
      _aihot: { initialBackfillLimit: 15 },
    },
    tags: ["学术", "论文", "DAIR.AI"],
  }),
  makePaperSource({
    id: "paper-pwc",
    kind: "web_list",
    config: {
      url: "https://paperswithcode.co/",
      parseMode: "html",
      allowUrlPrefixes: ["https://paperswithcode.co/paper/"],
      _aihot: { initialBackfillLimit: 15 },
    },
    tags: ["学术", "论文", "SOTA"],
  }),
  makePaperSource({
    id: "json-hf-daily-papers",
    kind: "json_list",
    first_party: true,
    owner_entity_id: "huggingface",
    config: {
      url: "https://huggingface.co/api/daily_papers",
      _aihot: { initialBackfillLimit: 15 },
      titlePaths: ["title"],
      authorPaths: ["paper.authors"],
      urlTemplate: "https://huggingface.co/papers/{paper.id}",
      summaryPaths: ["summary"],
      externalIdPath: "paper.id",
      publishedAtPath: "publishedAt",
      urlTemplateFallback: "https://huggingface.co/papers",
    },
    tags: ["学术", "论文"],
  }),
  makePaperSource({
    id: "paper-alphaxiv",
    kind: "web_list",
    config: {
      url: "https://www.alphaxiv.org/",
      parseMode: "html",
      allowUrlPrefixes: ["https://www.alphaxiv.org/abs/", "https://alphaxiv.org/abs/"],
      _aihot: { initialBackfillLimit: 15 },
    },
    tags: ["学术", "论文"],
  }),

  // 1b. Early-Accepted Preprints & Official AOP/Early-Access Journal RSS Feeds
  makePaperSource({
    id: "paper-arxiv-accepted",
    kind: "rss",
    config: {
      feedUrl:
        "https://export.arxiv.org/api/query?search_query=(co:accepted+OR+co:%22to+appear%22)+AND+(cat:cs.AI+OR+cat:cs.LG+OR+cat:cs.CL+OR+cat:cs.CV+OR+cat:cs.RO+OR+cat:cs.MA)&sortBy=submittedDate&sortOrder=descending&max_results=25",
      _aihot: { initialBackfillLimit: 20 },
    },
    tags: ["学术", "论文", "顶会录用"],
  }),
  makePaperSource({
    id: "paper-rss-nature-mi",
    kind: "rss",
    config: {
      feedUrl: "https://www.nature.com/natmachintell.rss",
      ingestNoiseFilter: {
        dropMarkersTitleOnly: OPENALEX_DROP_TITLES,
      },
      _aihot: { initialBackfillLimit: 15 },
    },
    tags: ["学术", "论文", "Nature MI"],
  }),
  makePaperSource({
    id: "paper-rss-science-robotics",
    kind: "rss",
    config: {
      feedUrl: "https://www.science.org/action/showFeed?type=etoc&feed=rss&jc=scirobotics",
      ingestNoiseFilter: {
        dropMarkersTitleOnly: OPENALEX_DROP_TITLES,
      },
      _aihot: { initialBackfillLimit: 15 },
    },
    tags: ["学术", "论文", "Science Robotics"],
  }),

  // 2. First-Party Frontier Labs (Strict Two-Hop Paper Resolution: drops posts without arXiv/DOI/paper links)
  makePaperSource({
    id: "paper-lab-deepmind",
    kind: "rss",
    first_party: true,
    owner_entity_id: "deepmind",
    config: {
      feedUrl: "https://deepmind.google/blog/rss.xml",
      ingestNoiseFilter: LAB_PAPER_NOISE_FILTER,
      resolvePapersFromLinks: true,
      _aihot: { initialBackfillLimit: 10 },
    },
    tags: ["学术", "论文", "DeepMind"],
  }),
  makePaperSource({
    id: "paper-lab-openai",
    kind: "rss",
    first_party: true,
    owner_entity_id: "openai",
    config: {
      feedUrl: "https://openai.com/news/rss.xml",
      ingestNoiseFilter: LAB_PAPER_NOISE_FILTER,
      resolvePapersFromLinks: true,
      _aihot: { initialBackfillLimit: 10 },
    },
    tags: ["学术", "论文", "OpenAI"],
  }),
  makePaperSource({
    id: "paper-lab-anthropic",
    kind: "web_list",
    first_party: true,
    owner_entity_id: "anthropic",
    config: {
      url: "https://www.anthropic.com/research",
      parseMode: "html",
      allowUrlPrefixes: ["https://www.anthropic.com/research/"],
      ingestNoiseFilter: LAB_PAPER_NOISE_FILTER,
      resolvePapersFromLinks: true,
      _aihot: { initialBackfillLimit: 10 },
    },
    tags: ["学术", "论文", "Anthropic"],
  }),
  makePaperSource({
    id: "paper-lab-qwen",
    kind: "web_list",
    first_party: true,
    owner_entity_id: "qwen",
    config: {
      url: "https://qwenlm.github.io/blog/",
      parseMode: "html",
      allowUrlPrefixes: ["https://qwenlm.github.io/blog/"],
      ingestNoiseFilter: LAB_PAPER_NOISE_FILTER,
      resolvePapersFromLinks: true,
      _aihot: { initialBackfillLimit: 10 },
    },
    tags: ["学术", "论文", "Qwen"],
  }),
  makePaperSource({
    id: "paper-lab-msr",
    kind: "rss",
    first_party: true,
    owner_entity_id: "microsoft",
    config: {
      feedUrl: "https://www.microsoft.com/en-us/research/feed/",
      ingestNoiseFilter: LAB_PAPER_NOISE_FILTER,
      resolvePapersFromLinks: true,
      _aihot: { initialBackfillLimit: 10 },
    },
    tags: ["学术", "论文", "Microsoft Research"],
  }),
  makePaperSource({
    id: "paper-lab-nvidia",
    kind: "web_list",
    first_party: true,
    owner_entity_id: "nvidia",
    config: {
      url: "https://research.nvidia.com/publications",
      parseMode: "html",
      allowUrlPrefixes: ["https://research.nvidia.com/publication/"],
      ingestNoiseFilter: LAB_PAPER_NOISE_FILTER,
      _aihot: { initialBackfillLimit: 10 },
    },
    tags: ["学术", "论文", "NVIDIA Research"],
  }),

  // 3. Top Conferences & Journals via OpenAlex (type:article enforced to exclude ToC/Editorial/Erratum)
  makePaperSource({
    id: "paper-conf-ai-ml-core",
    kind: "json_list",
    config: {
      ...OPENALEX_COMMON_CONFIG,
      url: "https://api.openalex.org/works?filter=primary_location.source.id:S4363606243|S4306419637|S4306419644|S4210191458|S4306419999|S4306418075|S4306421103|S4306419146|S4363608767,type:article&sort=publication_date:desc&per-page=25&mailto=research@quantara.cn",
    },
    tags: ["学术", "论文", "AI顶会"],
  }),
  makePaperSource({
    id: "paper-journal-ai-core",
    kind: "json_list",
    config: {
      ...OPENALEX_COMMON_CONFIG,
      url: "https://api.openalex.org/works?filter=primary_location.source.issn:2522-5839|0162-8828|1532-4435|0004-3702|1076-9757|2162-237X|2168-2267|1089-778X|1041-4347|1949-3045|1566-2535|0893-6080|0031-3203|0885-6125|2157-6904|1063-6560|0169-023X,type:article&sort=publication_date:desc&per-page=25&mailto=research@quantara.cn",
    },
    tags: ["学术", "论文", "AI顶刊"],
  }),
  makePaperSource({
    id: "paper-conf-agent-mas",
    kind: "json_list",
    config: {
      ...OPENALEX_COMMON_CONFIG,
      url: "https://api.openalex.org/works?filter=primary_location.source.id:S4306417597|S4387283601|S4363608973|S4306421056|S4393915740|S4363608991|S4363608774,type:article&sort=publication_date:desc&per-page=25&mailto=research@quantara.cn",
    },
    tags: ["学术", "论文", "Agent", "多智能体"],
  }),
  makePaperSource({
    id: "paper-conf-agent-vertical",
    kind: "json_list",
    config: {
      ...OPENALEX_COMMON_CONFIG,
      url: "https://api.openalex.org/works?filter=primary_location.source.id:S4210203175|S7407088480|S4363608773|S4363607743,type:article&sort=publication_date:desc&per-page=25&mailto=research@quantara.cn",
      ingestNoiseFilter: {
        dropMarkersTitleOnly: OPENALEX_DROP_TITLES,
        requireMatches: ["agent", "multi-agent", "multiagent", "llm", "autonomous", "tool use", "planning", "rag", "gui", "swe", "reasoning"],
      },
    },
    tags: ["学术", "论文", "Agent"],
  }),
  makePaperSource({
    id: "paper-journal-agent-mas",
    kind: "json_list",
    config: {
      ...OPENALEX_COMMON_CONFIG,
      url: "https://api.openalex.org/works?filter=primary_location.source.issn:1387-2532|1460-7425|2167-8375|0899-8256|2307-387X|0891-2017|2168-2216|1046-8188|1073-0516,type:article&sort=publication_date:desc&per-page=25&mailto=research@quantara.cn",
    },
    tags: ["学术", "论文", "Agent", "多智能体"],
  }),
  makePaperSource({
    id: "paper-journal-swarm-mas",
    kind: "json_list",
    config: {
      ...OPENALEX_COMMON_CONFIG,
      url: "https://api.openalex.org/works?filter=primary_location.source.id:S120411249,type:article&sort=publication_date:desc&per-page=20&mailto=research@quantara.cn",
    },
    tags: ["学术", "论文", "群体智能", "多智能体"],
  }),
  makePaperSource({
    id: "paper-conf-embodied-robotics",
    kind: "json_list",
    config: {
      ...OPENALEX_COMMON_CONFIG,
      url: "https://api.openalex.org/works?filter=primary_location.source.id:S4306506823|S4306420803|S4210217939|S4393918188|S4306518315|S4306418211,type:article&sort=publication_date:desc&per-page=25&mailto=research@quantara.cn",
    },
    tags: ["学术", "论文", "具身智能", "机器人"],
  }),
  makePaperSource({
    id: "paper-journal-embodied-control",
    kind: "json_list",
    config: {
      ...OPENALEX_COMMON_CONFIG,
      url: "https://api.openalex.org/works?filter=primary_location.source.issn:2470-9476|1552-3098|0278-3649|1083-4435|1545-5955|2377-3766|2169-5172|0018-9286|0005-1098|1556-4959|0929-5593,type:article&sort=publication_date:desc&per-page=25&mailto=research@quantara.cn",
    },
    tags: ["学术", "论文", "具身智能", "机器人"],
  }),
  makePaperSource({
    id: "paper-conf-cv-3d",
    kind: "json_list",
    config: {
      ...OPENALEX_COMMON_CONFIG,
      url: "https://api.openalex.org/works?filter=primary_location.source.id:S4210176548|S4363607764|S185367456,type:article&sort=publication_date:desc&per-page=25&mailto=research@quantara.cn",
      ingestNoiseFilter: {
        dropMarkersTitleOnly: OPENALEX_DROP_TITLES,
        requireMatches: ["embodied", "vla", "vlm", "world model", "3d", "4d", "multimodal", "foundation model", "robot", "navigation", "manipulation", "reasoning", "agent"],
      },
    },
    tags: ["学术", "论文", "视觉", "具身智能"],
  }),
  makePaperSource({
    id: "paper-journal-cv-multimodal",
    kind: "json_list",
    config: {
      ...OPENALEX_COMMON_CONFIG,
      url: "https://api.openalex.org/works?filter=primary_location.source.issn:0920-5691|1057-7149|1520-9210|1051-8215|1077-3142,type:article&sort=publication_date:desc&per-page=25&mailto=research@quantara.cn",
    },
    tags: ["学术", "论文", "视觉", "多模态"],
  }),
  makePaperSource({
    id: "paper-journal-general-science",
    kind: "json_list",
    config: {
      ...OPENALEX_COMMON_CONFIG,
      url: "https://api.openalex.org/works?filter=primary_location.source.issn:0028-0836|0036-8075|0027-8424|2095-5138|1674-733X,type:article&sort=publication_date:desc&per-page=25&mailto=research@quantara.cn",
      ingestNoiseFilter: {
        dropMarkersTitleOnly: OPENALEX_DROP_TITLES,
        requireMatches: ["artificial intelligence", "machine learning", "large language model", "neural network", "autonomous agent", "multi-agent", "robotics", "embodied", "reinforcement learning", "foundation model"],
      },
    },
    tags: ["学术", "论文", "综合顶刊"],
  }),
];

const existing = JSON.parse(readFileSync(SOURCES_PATH, "utf8"));
const byId = new Map(existing.filter((s) => !REMOVE_IDS.has(s.id)).map((s) => [s.id, s]));

let added = 0;
let updated = 0;
for (const src of PAPER_SOURCES) {
  if (byId.has(src.id)) updated += 1;
  else added += 1;
  byId.set(src.id, src);
}

const merged = Array.from(byId.values());
writeFileSync(SOURCES_PATH, JSON.stringify(merged, null, 2) + "\n", "utf8");
console.log(`Updated industry/sources.json: ${added} added, ${updated} updated, removed ${REMOVE_IDS.size} dirty IDs, total sources = ${merged.length}`);
