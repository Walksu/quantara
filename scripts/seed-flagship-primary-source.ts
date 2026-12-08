import { upsertPrimarySourceTrace } from "../packages/backend/src/publication/primary-sources.ts";

async function main() {
  const trace = await upsertPrimarySourceTrace("f26tnxn7cy7ai8tzf5yutf6pc", {
    archetype: "paper",
    title: "Tev: Scaling Long-Horizon Agentic Environments with Dense Progress Rewards",
    subtitle: "arXiv:2610.18868 · 2026.10",
    publishedOn: "2026-10-21",
    entities: [
      { name: "UCLA", role: "institution", url: "https://www.ucla.edu" },
      { name: "Adobe Research", role: "company", url: "https://research.adobe.com" },
      { name: "Wenbo Hu", role: "author", url: null },
      { name: "Yong Jae Lee", role: "author", url: null },
    ],
    links: [
      {
        label: "arXiv 论文原文 (2610.18868)",
        url: "https://arxiv.org/abs/2610.18868",
        type: "paper_page",
        domain: "arxiv.org",
      },
      {
        label: "PDF 原文直链下载",
        url: "https://arxiv.org/pdf/2610.18868.pdf",
        type: "paper_pdf",
        domain: "arxiv.org",
      },
      {
        label: "官方项目主页 (Tev-Gym)",
        url: "https://tev-agent.github.io/",
        type: "project_page",
        domain: "tev-agent.github.io",
      },
      {
        label: "Hugging Face 权重卡片 (Tev-27B)",
        url: "https://huggingface.co/ucla-adobe/Tev-27B",
        type: "model_weights",
        domain: "huggingface.co",
      },
      {
        label: "GitHub 开源代码仓库",
        url: "https://github.com/ucla-adobe/tev-agent",
        type: "code_repo",
        domain: "github.com",
      },
    ],
    summary: "先造好隐藏世界（Latent World），通过进度势能奖励塑造（PPRS）解决长程强化学习稀疏奖励难题，以1170个跨领域任务环境 Tev-Gym 训练出首个在长程任务追平顶尖商业大模型的开源 27B 智能体。",
    status: "verified",
    confidenceScore: 98,
  });

  console.log("SUCCESSFULLY_SEEDED_TRACE:", trace.title);
  process.exit(0);
}

main().catch((err) => {
  console.error("SEED_ERROR:", err);
  process.exit(1);
});
