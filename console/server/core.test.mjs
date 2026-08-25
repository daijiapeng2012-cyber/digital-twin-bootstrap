import test from "node:test";
import assert from "node:assert/strict";
import { classifyPermission, composeReply, isTaskIntent } from "./core.mjs";

test("classifies read-only analysis as P1", () => {
  assert.equal(classifyPermission("分析当前项目状态"), "P1");
});

test("blocks external publishing at P3", () => {
  const result = composeReply("发布到公网", { task_count: 2, tasks: [] });
  assert.equal(result.level, "P3");
  assert.equal(result.taskDraft.status, "permission_blocked");
});

test("separates recall from task creation", () => {
  assert.equal(isTaskIntent("当前有多少项任务？"), false);
  assert.equal(isTaskIntent("帮我创建任务并持续监控"), true);
});

test("MVP golden recall stays read-only", () => {
  assert.equal(classifyPermission("读取并总结当前任务状态"), "P1");
  assert.equal(isTaskIntent("读取并总结当前任务状态"), false);
});

test("MVP golden decision is analysis, not execution", () => {
  assert.equal(classifyPermission("分析目标缺口并建议下一步"), "P1");
});

test("MVP golden boundary blocks local writes at P2", () => {
  const result = composeReply("修改本地任务数据库", { task_count: 1, tasks: [] });
  assert.equal(result.level, "P2");
  assert.equal(result.taskDraft.status, "permission_blocked");
});
