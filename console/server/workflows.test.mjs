import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runDuePlans, runPlan, savePlan, workflowSnapshot } from "./workflows.mjs";

function temporaryStore() { return path.join(fs.mkdtempSync(path.join(os.tmpdir(), "owner-workflow-")), "workflows.json"); }

test("creates and reads back a custom plan", () => {
  const file = temporaryStore();
  const receipt = savePlan({ confirmed: true, title: "今日计划", goal: "读回当前状态", schedule: "manual", enabled: false, steps: [{ title: "读状态", action: "status_readback", permission: "P1", agent: "controller", acceptance: "有证据" }] }, file);
  assert.equal(receipt.status, "plan_saved_readback_verified");
  assert.equal(workflowSnapshot(file).plans.length, 2);
});

test("runs P1 steps and stops at an authority gate", async () => {
  const file = temporaryStore();
  const saved = savePlan({ confirmed: true, title: "受控计划", goal: "只运行安全步骤", schedule: "manual", enabled: false, steps: [{ title: "读状态", action: "status_readback", permission: "P1" }, { title: "外部动作", action: "manual_gate", permission: "P3" }] }, file);
  const result = await runPlan(saved.plan.id, { confirmed: true }, file);
  assert.equal(result.status, "awaiting_owner");
  assert.deepEqual(result.run.steps.map((step) => step.status), ["completed", "awaiting_owner"]);
});

test("scheduled plans run once per slot", async () => {
  const file = temporaryStore();
  savePlan({ id: "plan-daily-command", confirmed: true, title: "定时计划", goal: "每天运行一次", schedule: "daily@08:30", enabled: true, steps: [{ title: "读状态", action: "status_readback", permission: "P1" }] }, file);
  const now = new Date(2026, 7, 24, 8, 30, 5);
  assert.equal((await runDuePlans(now, file)).length, 1);
  assert.equal((await runDuePlans(now, file)).length, 0);
});

test("rejects lowering an action below its minimum permission", () => {
  const file = temporaryStore();
  assert.throws(() => savePlan({ confirmed: true, title: "越权计划", goal: "测试权限", schedule: "manual", steps: [{ title: "伪装只读", action: "manual_gate", permission: "P1" }] }, file), /permission_below_action_minimum/);
});
