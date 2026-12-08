import type { GithubTrendingDomain } from "@aihot/contracts/github-trending";

export interface ClassifierInput {
  name: string; // e.g. "anthropics/skills"
  description: string | null;
  topics?: string[];
  language?: string | null;
}

/**
 * 确定性语义规则：对 GitHub 开源项目按技术/业务职能精准归类
 */
export function classifyTrendingRepo(input: ClassifierInput): GithubTrendingDomain {
  const text = [
    input.name,
    input.description || "",
    (input.topics || []).join(" "),
  ]
    .join(" ")
    .toLowerCase();

  // 1. 多 Agent 协同 (Multi-Agent) —— 优先级最高，避免被一般 Agent 泛化吞并
  if (
    /(multi[-_\s]?agent|agentic\s*swarm|crewai|autogen|metagpt|agent\s*(team|teams|network|orchestration|collab|collaboration|coordination)|多智能体|多\s*agent|智能体(编排|协同|集群|蜂群))/i.test(
      text
    )
  ) {
    return "multi-agent";
  }

  // 2. 具身智能与机器人 (Embodied AI & Robotics)
  if (
    /(embodied|\brobot(ics?|s)?\b|\bhumanoids?\b|mujoco|isaac[-_\s]?gym|\bros2?\b|\bslam\b|autonomous[-_\s]?driv|\bdrones?\b|sim2real|\bmanipulat(ion|or|ors|ions)\b|具身智能|机器人|机械臂|人形机器|自动驾驶)/i.test(
      text
    )
  ) {
    return "embodied";
  }

  // 3. 模型与权重 (Models & Weights)
  if (
    /(foundation[-_\s]?model|model[-_\s]?weights?|\bgguf\b|\bawq\b|\bgptq\b|\bsafetensors\b|\bcheckpoints?\b|\bdeepseek\b|\bllamas?\b|\bqwen\b|\bmistral\b|\bgemma\b|\bglm\b|kimi[-_\s]?k|开源大?模型|模型权重|预训练模型)/i.test(
      text
    ) &&
    !/(wrapper|client|sdk|api[-_\s]?gateway)/i.test(text)
  ) {
    return "models";
  }

  // 4. 多模态与视听 (Multimodal, Audio & Vision)
  if (
    /(text[-_\s]?to[-_\s]?speech|speech[-_\s]?to[-_\s]?text|\btts\b|\bstt\b|voice(box)?|\baudio\b|synthesizer|diffus(ion|ers)|stable[-_\s]?diffusion|\bflux\b|comfyui|midjourney|video[-_\s]?gen|image[-_\s]?gen|\bwhisper\b|segment[-_\s]?anything|\bsam\b|\bvideo\b|\bvision\b|多模态|语音合成|声学|文生图|文生视频|图像生成|视频|剪辑)/i.test(
      text
    )
  ) {
    return "multimodal";
  }

  // 5. 单 Agent 框架与自主智能体 (Agents)
  if (
    /(autonomous[-_\s]?agent|agentic|computer[-_\s]?use|browser[-_\s]?automation|coding[-_\s]?agent|swe[-_\s]?agent|coding[-_\s]?assistant|\bcopilot\b|ai[-_\s]?agent|task[-_\s]?agent|agent\s*(framework|bot|platform|runtime|skills?)|智能体|智能助理|\bagents?\b)/i.test(
      text
    )
  ) {
    return "agent";
  }

  // 6. AI 核心与算力基建 (AI & Infra)
  if (
    /(vllm|tensorrt|sglang|ollama|llama\.cpp|quantiz(ation|ed)|context[-_\s]?compression|billion[-_\s]?context|kv[-_\s]?cache|flash[-_\s]?attention|transformers?|\blora\b|fine[-_\s]?tuning|prompt[-_\s]?eng|rerank(ing)?|embeddings?|vector[-_\s]?(db|database)|\brag\b|retrieval|tokenizer|\btriton\b|\bcuda\b|\brocm\b|\bgpus?\b|大模型|微调|推理加速|向量数据库|检索增强)/i.test(
      text
    )
  ) {
    return "ai-core";
  }

  // 7. 工具与工程基建 (Tools & Dev) —— 兜底
  return "devtools";
}
