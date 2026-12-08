import { z } from "zod";
import type { InterviewClassification } from "@aihot/contracts/interviews";
import { chatJson } from "../providers/llm.ts";
import { modelFor } from "../editorial/models.ts";
import { promptText, promptVersion } from "../editorial/prompts.ts";

const ClassificationSchema = z.object({
  is_interview: z.boolean().catch(false),
  is_relevant: z.boolean().catch(true),
  category: z.enum(["luminaries", "business", "tech", "product", "embodied"]).catch("tech"),
  confidence: z.enum(["high", "medium", "low"]).catch("low"),
  interviewee: z.string().nullable().catch(null),
  interviewee_title: z.string().nullable().catch(null),
  interviewee_title_zh: z.string().nullable().catch(null),
  interviewee_title_en: z.string().nullable().catch(null),
  topic: z.string().nullable().catch(null),
  topic_zh: z.string().nullable().catch(null),
  topic_en: z.string().nullable().catch(null),
  title_zh: z.string().nullable().catch(null),
  title_en: z.string().nullable().catch(null),
});

export const INTERVIEW_PROMPT_VERSION = promptVersion("interview-classify");

export async function classifyInterview(input: {
  videoId: string;
  title: string;
  description: string;
}): Promise<InterviewClassification> {
  const model = await modelFor("interview");
  const user = promptText("interview-classify", {
    title: input.title,
    description: input.description.slice(0, 1000),
  });

  const res = await chatJson({
    model,
    purpose: "interview_classify",
    subject: `interview:${input.videoId}`,
    promptVersion: INTERVIEW_PROMPT_VERSION,
    system: "You are an expert interview classification and extraction assistant. Follow instructions carefully and output JSON only.",
    user,
    schema: ClassificationSchema,
    temperature: 0,
    maxTokens: 512,
    attemptTag: `c-${Date.now()}`,
  });

  return {
    is_interview: res.data.is_interview,
    is_relevant: res.data.is_relevant ?? true,
    category: res.data.category || "tech",
    confidence: res.data.confidence,
    interviewee: res.data.interviewee ? res.data.interviewee.trim() : null,
    interviewee_title: res.data.interviewee_title ? res.data.interviewee_title.trim() : null,
    interviewee_title_zh: res.data.interviewee_title_zh ? res.data.interviewee_title_zh.trim() : null,
    interviewee_title_en: res.data.interviewee_title_en ? res.data.interviewee_title_en.trim() : null,
    topic: res.data.topic ? res.data.topic.trim() : null,
    topic_zh: res.data.topic_zh ? res.data.topic_zh.trim() : null,
    topic_en: res.data.topic_en ? res.data.topic_en.trim() : null,
    title_zh: res.data.title_zh ? res.data.title_zh.trim() : null,
    title_en: res.data.title_en ? res.data.title_en.trim() : null,
  };
}
