export interface TopicI18nEntry {
  nameEn: string;
  defEn: string;
}

export const TOPIC_I18N: Record<string, TopicI18nEntry> = {
  openai: {
    nameEn: "OpenAI / ChatGPT",
    defEn: "All OpenAI developments: GPT model series, ChatGPT, Sora, corporate strategy, and leadership tracking.",
  },
  anthropic: {
    nameEn: "Anthropic / Claude",
    defEn: "All Anthropic updates: Claude model family, Claude Code, AI safety research roadmap, and organizational progress.",
  },
  google: {
    nameEn: "Google / Gemini",
    defEn: "Google & DeepMind AI updates: Gemini family, Veo video models, frontier research papers, and product ecosystem.",
  },
  deepseek: {
    nameEn: "DeepSeek",
    defEn: "DeepSeek model releases, open weights, and technical reports — setting benchmarks for open-source performance and cost efficiency.",
  },
  qwen: {
    nameEn: "Alibaba Qwen",
    defEn: "Alibaba Cloud Qwen releases and iterations: from flagship reasoning models to efficient on-device SLMs.",
  },
  kimi: {
    nameEn: "Kimi / Moonshot AI",
    defEn: "Moonshot AI Kimi model releases and product evolution: K-series models, long-context breakthroughs, and agent capabilities.",
  },
  minimax: {
    nameEn: "MiniMax",
    defEn: "MiniMax models and applications: M-series foundation models, voice synthesis, multimodal capabilities, and global commercialization.",
  },
  zhipu: {
    nameEn: "Zhipu AI (GLM)",
    defEn: "Zhipu AI GLM model updates: flagship open-source weights, code and reasoning iterations, enterprise solutions, and ecosystem growth.",
  },
  xai: {
    nameEn: "xAI / Grok",
    defEn: "Elon Musk's xAI and Grok developments: model architectures, supercomputer cluster expansion, and deep X platform integration.",
  },
  meta: {
    nameEn: "Meta / Llama",
    defEn: "Meta AI updates: Llama open-source model series, FAIR research lab, and open foundation infrastructure.",
  },
  microsoft: {
    nameEn: "Microsoft / Copilot",
    defEn: "Microsoft AI ecosystem: Copilot suite, Azure AI infrastructure, and ongoing partnership dynamics with OpenAI.",
  },
  nvidia: {
    nameEn: "NVIDIA",
    defEn: "NVIDIA AI chipsets and platform dynamics: GPUs, CUDA architecture, robotics foundation platforms, and AI compute market trends.",
  },
  "hugging-face": {
    nameEn: "Hugging Face",
    defEn: "Hugging Face open community highlights: trending models, datasets, open-source leaderboards, and ecosystem barometers.",
  },
  cursor: {
    nameEn: "Cursor",
    defEn: "Cursor AI code editor iterations and ecosystem developments — leading the AI-assisted software development revolution.",
  },
  openrouter: {
    nameEn: "OpenRouter",
    defEn: "OpenRouter model routing platform: new model deployments, usage statistics, and developer inference benchmarks.",
  },
  agent: {
    nameEn: "AI Agents",
    defEn: "Autonomous planning, tool calling, and multi-step task execution — from Claude Code and Manus to modern agent frameworks.",
  },
  coding: {
    nameEn: "AI Coding",
    defEn: "Everything AI programming: coding assistants, vibe coding, code model benchmarks, and developer workflows.",
  },
  reasoning: {
    nameEn: "Reasoning & Logic",
    defEn: "Frontier reasoning capabilities: chain-of-thought, test-time compute, mathematical breakthroughs, and logical evaluations.",
  },
  multimodal: {
    nameEn: "Multimodal AI",
    defEn: "Beyond text: vision understanding, interleaved multimodal reasoning, audio-video comprehension, and unified models.",
  },
  "image-gen": {
    nameEn: "Image Generation",
    defEn: "Frontiers of AI visual generation: text-to-image models, precise image editing, and generative creative workflows.",
  },
  video: {
    nameEn: "AI Video",
    defEn: "AI video synthesis and understanding: text-to-video models, camera control, cinematic rendering, and media production.",
  },
  voice: {
    nameEn: "Voice & Audio",
    defEn: "AI speech and audio progress: neural speech synthesis, real-time voice agents, music generation, and audio understanding.",
  },
  embodied: {
    nameEn: "Embodied AI",
    defEn: "AI in the physical realm: humanoid robotics, visual-motor foundation models, and real-world spatial manipulation.",
  },
  "on-device": {
    nameEn: "On-Device & Edge AI",
    defEn: "Running AI locally on phones, PCs, and edge hardware: small language models, local inference, and NPU acceleration.",
  },
  "open-source": {
    nameEn: "Open Source Ecosystem",
    defEn: "Open-weight models, open-source repos, community breakthroughs, and the evolving balance between open and proprietary AI.",
  },
  engineering: {
    nameEn: "Infra & Engineering",
    defEn: "Real-world production engineering: inference optimization, KV cache reduction, serving architecture, and cost efficiency.",
  },
  "data-training": {
    nameEn: "Data & Training",
    defEn: "Training methodologies: dataset curation, synthetic data generation, pre-training and post-training architectures, and compute efficiency.",
  },
  safety: {
    nameEn: "Safety & Alignment",
    defEn: "AI alignment, robustness, red-teaming, mechanistic interpretability, and AI safety governance frameworks.",
  },
  mcp: {
    nameEn: "MCP & Tool Use",
    defEn: "Model Context Protocol and agent tooling: protocol specifications, tool integration, and external system connectivity.",
  },
  "model-releases": {
    nameEn: "Model Releases",
    defEn: "Breaking model launches, open-weight distributions, pricing shifts, and architecture disclosures.",
  },
  "product-updates": {
    nameEn: "Product Updates",
    defEn: "Feature launches, major redesigns, and commercialization milestones across the AI application landscape.",
  },
  papers: {
    nameEn: "Research Papers",
    defEn: "Notable AI papers and academic breakthroughs: architecture innovations, empirical measurements, and theoretical advances.",
  },
  benchmarks: {
    nameEn: "Benchmarks & Evaluations",
    defEn: "Empirical evaluations, benchmark methodology debates, and competitive model leaderboard tracking.",
  },
  tutorials: {
    nameEn: "Tutorials & Practice",
    defEn: "Actionable hands-on guides: prompt engineering, agent setup, pipeline implementation, and practical tips.",
  },
  opinions: {
    nameEn: "Key Perspectives",
    defEn: "What industry leaders are thinking: founder interviews, researcher debates, and investor theses.",
  },
  trends: {
    nameEn: "Trends & Shifts",
    defEn: "Macro industry shifts: adoption patterns, emerging model capabilities, economic impact, and market transformations.",
  },
  industry: {
    nameEn: "Industry Dynamics",
    defEn: "Business pulse of AI: funding rounds, M&A, leadership changes, partnerships, and market signals.",
  },
  policy: {
    nameEn: "Policy & Regulation",
    defEn: "Global AI policy, legislation, export controls, and regulatory governance frameworks.",
  },
  "finance-ai": {
    nameEn: "AI Finance & Quant",
    defEn: "AI applications in quantitative finance, algorithmic trading, risk management, and intelligent research analysis.",
  },
  "ai-fun": {
    nameEn: "AI Fun & Trivia",
    defEn: "Curious AI experiments, creative hacks, viral demonstrations, and fascinating community oddities.",
  },
};

/** Quick lookup for Section names by Chinese label */
export const TOPIC_NAME_EN: Record<string, string> = Object.fromEntries(
  Object.values(TOPIC_I18N).map((t) => [t.nameEn, t.nameEn])
);

// Map common Chinese section names to English
Object.assign(TOPIC_NAME_EN, {
  "公司与模型": "Companies & Models",
  "技术方向": "Technology Focus",
  "内容形态": "Content Formats",
  "头条": "Top Headline",
  "今日看点": "Today's Highlights",
  "本期版面": "Sections",
  "快讯": "Flashes",
  "本版导读": "Section Overview",
  "Agent 智能体": "AI Agents",
  "AI 编码": "AI Coding",
  "推理能力": "Reasoning & Logic",
  "多模态": "Multimodal AI",
  "图像生成": "Image Generation",
  "AI 视频": "AI Video",
  "语音与音频": "Voice & Audio",
  "具身智能": "Embodied AI",
  "端侧 AI": "On-Device & Edge AI",
  "开源生态": "Open Source Ecosystem",
  "部署工程": "Infra & Engineering",
  "数据与训练": "Data & Training",
  "安全对齐": "Safety & Alignment",
  "MCP 与工具调用": "MCP & Tool Use",
  "模型发布": "Model Releases",
  "产品更新": "Product Updates",
  "论文研究": "Research Papers",
  "评测基准": "Benchmarks & Evaluations",
  "教程实践": "Tutorials & Practice",
  "大佬观点": "Key Perspectives",
  "现象与趋势": "Trends & Shifts",
  "行业动态": "Industry Dynamics",
  "政策监管": "Policy & Regulation",
  "AI 金融与量化": "AI Finance & Quant",
  "AI 趣闻": "AI Fun & Trivia",
});
