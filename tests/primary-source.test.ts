import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractPrimarySourcesLocally } from "../packages/backend/src/publication/primary-sources.ts";

describe("Primary Source Origin & Tracing", () => {
  it("extracts arXiv paper, PDF link, and UCLA/Adobe entities from Tev article content", () => {
    const title = "27B开源模型追平GPT-6 Astra、Claude Opus 5！UCLA×Adobe提出Tev：先造好「答案世界」，再给智能体出长程考题";
    const bodyText = `
      从连续工作数小时到数天，长程智能体（long-horizon agents）正成为大模型竞争的新焦点。
      近日，Adobe Research 与加州大学洛杉矶分校（UCLA）联合提出了名为 Tev 的新型框架与基准。
      论文标题：Tev: World Models Can Benchmark Long-Horizon Agents
      论文链接：https://arxiv.org/abs/2603.08492
      代码仓库：https://github.com/ucla-adobe/tev-agent
      项目演示主页：https://tev-world.github.io/
    `;

    const trace = extractPrimarySourcesLocally(
      "test-item-1",
      title,
      bodyText,
      null,
      "https://www.jiqizhixin.com/articles/a4855462-dfe7-4a57-8dec-e8eaec5cf342"
    );

    assert.ok(trace, "Trace should be successfully extracted");
    assert.equal(trace.archetype, "paper");
    assert.equal(trace.title, "Tev: World Models Can Benchmark Long-Horizon Agents");
    assert.ok(trace.links.some((l) => l.type === "paper_page" && l.url === "https://arxiv.org/abs/2603.08492"));
    assert.ok(trace.links.some((l) => l.type === "paper_pdf" && l.url === "https://arxiv.org/pdf/2603.08492.pdf"));
    assert.ok(trace.links.some((l) => l.type === "code_repo" && l.url === "https://github.com/ucla-adobe/tev-agent"));
    assert.ok(trace.links.some((l) => l.type === "project_page"));
    assert.ok(trace.entities.some((e) => e.name === "UCLA"));
    assert.ok(trace.entities.some((e) => e.name === "Adobe Research"));
    assert.equal(trace.status, "verified");
  });

  it("extracts open source repositories and official releases", () => {
    const title = "DeepSeek开源全新多模态推理模型，已上线GitHub并公开技术报告";
    const bodyText = `
      DeepSeek 团队今日宣布开源多模态大模型代码与权重。
      项目地址：https://github.com/deepseek-ai/DeepSeek-VL2
      官方公告：https://openai.com/index/announcing-something
    `;

    const trace = extractPrimarySourcesLocally("test-item-2", title, bodyText, null, "https://example.com/news");

    assert.ok(trace);
    assert.ok(trace.links.some((l) => l.type === "code_repo"));
    assert.ok(trace.entities.some((e) => e.name === "DeepSeek"));
  });
});
