import postgres from "postgres";

const DATABASE_URL = process.env.DATABASE_URL;
const API_KEY = process.env.LLM_API_KEY;
if (!DATABASE_URL || !API_KEY) {
  throw new Error("Missing DATABASE_URL or LLM_API_KEY environment variable");
}
const BASE_URL = process.env.LLM_BASE_URL
  ? `${process.env.LLM_BASE_URL}/chat/completions`
  : "https://open.bigmodel.cn/api/paas/v4/chat/completions";
const MODEL = process.env.LLM_MODEL || "glm-4-flash";

const sql = postgres(DATABASE_URL, { max: 5 });

function cleanJson(raw) {
  let text = raw.trim();
  if (text.startsWith("```json")) {
    text = text.slice(7);
  } else if (text.startsWith("```")) {
    text = text.slice(3);
  }
  if (text.endsWith("```")) {
    text = text.slice(0, -3);
  }
  return text.trim();
}

async function translateBatch(items) {
  const prompt = `你是一个资深科技与AI领域主编及专业翻译。请将以下访谈视频信息批量翻译为专业的中英双语数据，输出 JSON 数组。

输入列表：
${JSON.stringify(items.map((it) => ({
  id: it.id,
  title: it.title,
  channel: it.channel_name,
  interviewee: it.interviewee,
  interviewee_title: it.interviewee_title,
  topic: it.topic,
})), null, 2)}

输出要求：
只输出一个合法的 JSON 数组，每个元素包含：
- "id": 对应的输入 id
- "title_zh": 信达雅的中文标题（务必地道自然、专业、符合深度技术社区阅读习惯，去掉无用后缀如无必要）
- "title_en": 规范且干净的英文标题
- "topic_zh": 核心话题中文标签（15字以内）
- "topic_en": 核心话题英文标签（6词以内）
- "interviewee_title_zh": 嘉宾身份/头衔中文（如 "CEO"、"物理学家"、"流体力学专家"，若原为空或无明确头衔可填null）
- "interviewee_title_en": 嘉宾身份/头衔英文（如 "CEO"、"Physicist"，若原为空或无明确头衔可填null）

只输出合法 JSON 数组，严禁包含任何其他文字或注释。`;

  const res = await fetch(BASE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.1,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`LLM API error ${res.status}: ${errText}`);
  }

  const json = await res.json();
  const rawContent = json.choices?.[0]?.message?.content || "[]";
  const parsed = JSON.parse(cleanJson(rawContent));
  return Array.isArray(parsed) ? parsed : [];
}

async function run() {
  console.log("Fetching approved interviews needing translation...");
  const rows = await sql`
    SELECT id, title, channel_name, interviewee, interviewee_title, topic
    FROM interviews
    WHERE status = 'approved' AND (title_zh IS NULL OR title_zh = '')
    ORDER BY published_at DESC
  `;

  console.log(`Found ${rows.length} interviews to translate.`);
  if (rows.length === 0) {
    console.log("All interviews are already translated.");
    await sql.end();
    return;
  }

  const BATCH_SIZE = 8;
  let successCount = 0;

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    console.log(`Translating batch ${Math.floor(i / BATCH_SIZE) + 1} / ${Math.ceil(rows.length / BATCH_SIZE)} (${batch.length} items)...`);

    try {
      const results = await translateBatch(batch);
      for (const res of results) {
        if (!res.id) continue;
        await sql`
          UPDATE interviews SET
            title_zh = ${res.title_zh || null},
            title_en = ${res.title_en || null},
            topic_zh = ${res.topic_zh || null},
            topic_en = ${res.topic_en || null},
            interviewee_title_zh = ${res.interviewee_title_zh || null},
            interviewee_title_en = ${res.interviewee_title_en || null}
          WHERE id = ${res.id}
        `;
        successCount++;
      }
      console.log(`Batch updated. Total updated so far: ${successCount}`);
    } catch (err) {
      console.error(`Error on batch starting at index ${i}:`, err);
    }

    // Gentle pacing delay between batches
    await new Promise((r) => setTimeout(r, 800));
  }

  console.log(`Finished! Successfully updated ${successCount} interviews.`);
  await sql.end();
}

run().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
