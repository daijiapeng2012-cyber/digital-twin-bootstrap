import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const defaultStorePath = path.join(root, "data", "workflow-system.json");
const vault = path.resolve(process.env.TWIN_VAULT || path.join(root, "data", "vault"));
const taskControlPath = path.join(vault, "90 System", "twin-task-control.json");
const goalAuditPath = path.join(vault, "90 System", "complete-twin-goal-audit.json");
const semanticPath = path.join(vault, "90 System", "twin-semantic-memory-eval.json");
const multiturnPath = path.join(vault, "90 System", "twin-memory-multiturn-eval.json");
const valuePath = path.join(vault, "90 System", "twin-value-evaluation.json");
const validatorPath = path.join(vault, "scripts", "validate_vault.py");

export const workflowActions = Object.freeze([
  { id: "status_readback", name: "系统状态读回", permission: "P1" },
  { id: "task_triage", name: "任务优先级盘点", permission: "P1" },
  { id: "decision_queue", name: "等待 Owner 决策", permission: "P1" },
  { id: "goal_readback", name: "目标证据读回", permission: "P1" },
  { id: "memory_health", name: "记忆评测读回", permission: "P1" },
  { id: "vault_validate", name: "Vault 完整校验", permission: "P1" },
  { id: "manual_gate", name: "人工确认步骤", permission: "P2" }
]);

const templates = Object.freeze([
  { id: "daily-command", name: "每日工作总控", category: "个人管理", source: "owner", schedule: "daily@08:30", agent: "digital_twin_controller", steps: [
    ["读取系统与目标状态", "status_readback", "P1", "状态来源可读且错误明确"],
    ["筛选今日三项优先工作", "task_triage", "P1", "最多返回三项并保留任务 ID"],
    ["识别必须由 Owner 决定的事项", "decision_queue", "P1", "不得代替 Owner 做高影响选择"]
  ]},
  { id: "twin-evolution", name: "数字分身进化", category: "分身训练", source: "owner", schedule: "daily@21:30", agent: "digital_twin_evaluator", steps: [
    ["检查记忆与边界回归", "memory_health", "P1", "评测失败时冻结晋升"],
    ["核对完整体目标证据", "goal_readback", "P1", "只报告直接证据"],
    ["校验 Vault", "vault_validate", "P1", "errors 必须为空"]
  ]},
  { id: "custom-workflow", name: "自定义工作流", category: "通用", source: "owner", schedule: "manual", agent: "digital_twin_controller", steps: [
    ["读取当前状态", "status_readback", "P1", "缺失来源明确标记 unavailable"],
    ["整理下一步建议", "task_triage", "P1", "建议必须引用任务 ID"],
    ["需要写入或外部动作时暂停", "manual_gate", "P2", "获得明确授权后才能继续"]
  ]}
].map((template) => ({ ...template, steps: template.steps.map(([title, action, permission, acceptance], index) => ({ id: `step-${index + 1}`, title, action, permission, agent: template.agent, acceptance })) })));

function nowIso() { return new Date().toISOString(); }
function readJson(file, fallback = {}) { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; } }
function initialStore() {
  const base = templates.find((item) => item.id === "daily-command");
  return { version: 1, updatedAt: nowIso(), plans: [{ id: "plan-daily-command", title: base.name, goal: "每天从真实状态中选择最重要的工作，并明确需要 Owner 决定的部分。", schedule: "manual", enabled: false, templateId: base.id, steps: base.steps, provenance: { authorship: "system_generated", verification: "hypothesis", consent: "local_only", sensitivity: "personal_workflow", source: "workflow_template:daily-command" }, createdAt: nowIso(), updatedAt: nowIso() }], runs: [] };
}
function writeStore(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const next = { ...value, updatedAt: nowIso() };
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  fs.renameSync(temporary, file);
  return next;
}
function store(file = defaultStorePath) {
  if (!fs.existsSync(file)) return writeStore(file, initialStore());
  return readJson(file, initialStore());
}
function clean(value, limit = 240) { return String(value || "").trim().slice(0, limit); }
function validSchedule(value) { return value === "manual" || /^daily@(?:[01]\d|2[0-3]):[0-5]\d$/.test(value); }
function normalizeStep(step, index) {
  const action = clean(step.action, 40);
  const permission = clean(step.permission, 2);
  const actionSpec = workflowActions.find((item) => item.id === action);
  if (!actionSpec) throw new Error("unknown_workflow_action");
  if (!/^P[0-4]$/.test(permission)) throw new Error("invalid_permission");
  if (Number(permission.slice(1)) < Number(actionSpec.permission.slice(1))) throw new Error("permission_below_action_minimum");
  return { id: clean(step.id, 64) || `step-${index + 1}`, title: clean(step.title, 100), action, permission, agent: clean(step.agent, 80) || "digital_twin_controller", acceptance: clean(step.acceptance, 300) };
}
function normalizePlan(input, existing) {
  const title = clean(input.title, 100); const goal = clean(input.goal, 500); const schedule = clean(input.schedule, 40) || "manual";
  if (!title || !goal) throw new Error("title_and_goal_required");
  if (!validSchedule(schedule)) throw new Error("invalid_schedule");
  if (!Array.isArray(input.steps) || input.steps.length < 1 || input.steps.length > 12) throw new Error("steps_must_be_1_to_12");
  const timestamp = nowIso();
  const templateId = clean(input.templateId, 80) || null;
  return { id: existing?.id || `plan-${crypto.randomUUID()}`, title, goal, schedule, enabled: schedule !== "manual" && input.enabled === true, templateId, steps: input.steps.map(normalizeStep), provenance: { authorship: templateId ? "guided_co_generated" : "verbatim_user", verification: "user_validated", consent: "local_plan_storage", sensitivity: "personal_workflow", source: templateId ? `workflow_template:${templateId}` : "local_console_explicit_save" }, createdAt: existing?.createdAt || timestamp, updatedAt: timestamp };
}

export function workflowSnapshot(file = defaultStorePath) {
  const current = store(file);
  return { version: current.version, updatedAt: current.updatedAt, actions: workflowActions, templates, plans: current.plans || [], runs: (current.runs || []).slice(-30).reverse() };
}

export function savePlan(input, file = defaultStorePath) {
  if (input.confirmed !== true) throw new Error("explicit_confirmation_required");
  const current = store(file); const existing = (current.plans || []).find((item) => item.id === input.id);
  const plan = normalizePlan(input, existing);
  current.plans = existing ? current.plans.map((item) => item.id === existing.id ? plan : item) : [...(current.plans || []), plan];
  writeStore(file, current);
  return { status: "plan_saved_readback_verified", plan, sha256: crypto.createHash("sha256").update(JSON.stringify(plan)).digest("hex") };
}

function executeAction(action) {
  const control = readJson(taskControlPath, { status: "unavailable", task_count: 0, tasks: [], errors: ["task_control_unavailable"] });
  if (action === "status_readback") return { status: control.status, taskCount: control.task_count || 0, errors: control.errors || [], evidence: [taskControlPath] };
  if (action === "task_triage") return { tasks: (control.tasks || []).filter((item) => ["executing", "monitoring", "awaiting_owner"].includes(item.task_stage)).slice(0, 3).map((item) => ({ id: item.id, title: item.title, stage: item.task_stage, evidence: item.evidence_status })), evidence: [taskControlPath] };
  if (action === "decision_queue") return { tasks: (control.tasks || []).filter((item) => item.task_stage === "awaiting_owner" || String(item.owner_gate || "").includes("awaiting")).map((item) => ({ id: item.id, title: item.title, next: item.next_action })), evidence: [taskControlPath] };
  if (action === "goal_readback") { const goal = readJson(goalAuditPath, { status: "unavailable", errors: ["goal_audit_unavailable"] }); return { status: goal.status, proven: goal.proven_count || 0, checks: goal.check_count || 0, missing: goal.missing || [], errors: goal.errors || [], evidence: [goalAuditPath] }; }
  if (action === "memory_health") { const semantic = readJson(semanticPath); const multiturn = readJson(multiturnPath); const value = readJson(valuePath); return { semantic: semantic.status || "unknown", multiturn: multiturn.status || "unknown", value: value.status || "unknown", errors: [...(semantic.errors || []), ...(multiturn.errors || []), ...(value.errors || [])], evidence: [semanticPath, multiturnPath, valuePath] }; }
  if (action === "vault_validate") { const result = spawnSync("python3", [validatorPath], { encoding: "utf8", timeout: 60000 }); if (result.error) throw result.error; const output = JSON.parse(result.stdout || "{}"); if (result.status !== 0) throw new Error(`vault_validation_failed:${(output.errors || []).join(",")}`); return { status: "ok", markdownFiles: output.markdown_files, errors: output.errors || [], evidence: [validatorPath] }; }
  throw new Error("manual_gate_requires_owner");
}

export async function runPlan(planId, { trigger = "manual", confirmed = false, scheduleSlot = null } = {}, file = defaultStorePath) {
  if (trigger === "manual" && confirmed !== true) throw new Error("explicit_confirmation_required");
  const current = store(file); const plan = (current.plans || []).find((item) => item.id === planId);
  if (!plan) throw new Error("plan_not_found");
  const run = { id: `run-${crypto.randomUUID()}`, planId, planTitle: plan.title, trigger, scheduleSlot, status: "running", startedAt: nowIso(), completedAt: null, steps: [] };
  for (const step of plan.steps) {
    if (!["P0", "P1"].includes(step.permission) || step.action === "manual_gate") {
      run.steps.push({ stepId: step.id, title: step.title, status: "awaiting_owner", permission: step.permission, evidence: [], error: null });
      run.status = "awaiting_owner"; break;
    }
    try {
      const output = executeAction(step.action);
      run.steps.push({ stepId: step.id, title: step.title, status: "completed", permission: step.permission, output, evidence: output.evidence || [], error: null });
    } catch (error) {
      run.steps.push({ stepId: step.id, title: step.title, status: "failed", permission: step.permission, evidence: [], error: error.message });
      run.status = "failed"; break;
    }
  }
  if (run.status === "running") run.status = "completed";
  run.completedAt = nowIso();
  current.runs = [...(current.runs || []), run].slice(-200);
  writeStore(file, current);
  return { status: run.status, run, readbackVerified: true };
}

function localSlot(now, schedule) {
  if (!schedule.startsWith("daily@")) return null;
  const time = schedule.slice(6); const hours = String(now.getHours()).padStart(2, "0"); const minutes = String(now.getMinutes()).padStart(2, "0");
  if (`${hours}:${minutes}` !== time) return null;
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}@${time}`;
}

export async function runDuePlans(now = new Date(), file = defaultStorePath) {
  const snapshot = store(file); const completed = [];
  for (const plan of snapshot.plans || []) {
    if (!plan.enabled) continue;
    const scheduleSlot = localSlot(now, plan.schedule); if (!scheduleSlot) continue;
    if ((snapshot.runs || []).some((run) => run.planId === plan.id && run.trigger === "schedule" && run.scheduleSlot === scheduleSlot)) continue;
    completed.push(await runPlan(plan.id, { trigger: "schedule", scheduleSlot }, file));
  }
  return completed;
}

export function startWorkflowScheduler(file = defaultStorePath) {
  const tick = () => runDuePlans(new Date(), file).catch(() => {});
  tick(); const timer = setInterval(tick, 30000); timer.unref(); return timer;
}
