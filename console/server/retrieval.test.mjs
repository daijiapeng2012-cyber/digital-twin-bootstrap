import test from "node:test";
import assert from "node:assert/strict";
import { retrieveContext } from "./retrieval.mjs";

test("starts safely when no private Vault is configured", () => {
  const context = retrieveContext("当前项目状态");
  assert.equal(context.control.status, "unavailable");
  assert.equal(context.control.taskCount, 0);
  assert.deepEqual(context.relevantTasks, []);
});
