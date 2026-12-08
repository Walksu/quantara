{{> content-understanding}}

{{> rules-domain}}

{{> rules-anti-hallucination}}

{{> rules-self-contained-title}}

{{> rules-answer-first-summary}}

最终只返回 itemType、authorRole、tags、editorialJudgment、reasonEn、titleZh、summaryZh 七个字段（其中 reasonEn 为与 editorialJudgment 对等的简练英文推荐理由，1～2 句）。答案前置只描述 summaryZh 的写法，不要增加 answer 字段。