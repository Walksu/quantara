import assert from "node:assert/strict";
import { test } from "node:test";
import {
  READ_ONLY_AGENT_TOOL_WHITELIST,
  assertAgentReadOnlySafety,
} from "@aihot/backend/agent/personas/idle-verifier";
import type { AgentTool } from "@aihot/backend/agent/kernel/types";

test("Idle Epistemic Verifier: Strict Read-Only Security Guardrails", async (t) => {
  await t.test("whitelist allows read-only and crawler tools only", () => {
    assert.ok(READ_ONLY_AGENT_TOOL_WHITELIST.has("web_search"));
    assert.ok(READ_ONLY_AGENT_TOOL_WHITELIST.has("web_fetch"));
    assert.ok(READ_ONLY_AGENT_TOOL_WHITELIST.has("db_lookup"));

    // Absolute prohibition: ensure no mutating or code modifying tools are in the whitelist
    assert.equal(READ_ONLY_AGENT_TOOL_WHITELIST.has("file_writer"), false);
    assert.equal(READ_ONLY_AGENT_TOOL_WHITELIST.has("code_editor"), false);
    assert.equal(READ_ONLY_AGENT_TOOL_WHITELIST.has("bash_executor"), false);
    assert.equal(READ_ONLY_AGENT_TOOL_WHITELIST.has("git_commit"), false);
  });

  await t.test("assertAgentReadOnlySafety passes with safe read-only tools", () => {
    const safeTools: AgentTool[] = [
      {
        name: "web_search",
        description: "Search web",
        definition: { type: "function", function: { name: "web_search", description: "Search web", parameters: {} } },
        execute: async () => ({}),
      },
      {
        name: "web_fetch",
        description: "Fetch page",
        definition: { type: "function", function: { name: "web_fetch", description: "Fetch page", parameters: {} } },
        execute: async () => ({}),
      },
      {
        name: "db_lookup",
        description: "Lookup DB",
        definition: { type: "function", function: { name: "db_lookup", description: "Lookup DB", parameters: {} } },
        execute: async () => ({}),
      },
    ];

    assert.doesNotThrow(() => assertAgentReadOnlySafety(safeTools));
  });

  await t.test("assertAgentReadOnlySafety strictly throws on any code-modifying or mutating tool", () => {
    const dangerousTools: AgentTool[] = [
      {
        name: "web_fetch",
        description: "Fetch page",
        definition: { type: "function", function: { name: "web_fetch", description: "Fetch page", parameters: {} } },
        execute: async () => ({}),
      },
      {
        name: "code_editor",
        description: "Edit source code",
        definition: { type: "function", function: { name: "code_editor", description: "Edit source code", parameters: {} } },
        execute: async () => ({}),
      },
    ];

    assert.throws(
      () => assertAgentReadOnlySafety(dangerousTools),
      /\[SECURITY_VIOLATION\] 禁止 Agent 挂载非只读或危险工具: "code_editor"/
    );
  });
});
