import fs from "node:fs";
import path from "node:path";

export const VAULT = path.resolve(process.env.TWIN_VAULT || "./data/vault");
const controlPath = `${VAULT}/90 System/twin-task-control.json`;
const learningPath = `${VAULT}/90 System/twin-learning-map.json`;
const calibrationPath = `${VAULT}/90 System/twin-calibration-session.json`;
const holdoutEvalPath = `${VAULT}/90 System/twin-decision-holdout-eval.json`;
const holdoutCasesPath = `${VAULT}/90 System/twin-decision-holdout-cases.json`;
const goalAuditPath = `${VAULT}/90 System/complete-twin-goal-audit.json`;

function readJson(file, fallback = {}) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}

function terms(text) {
  return [...new Set((text.toLowerCase().match(/[\p{Script=Han}]{2,}|[a-z0-9_-]{3,}/gu) || []))];
}

export function retrieveContext(query) {
  const control = readJson(controlPath, { status: "unavailable", task_count: 0, tasks: [], errors: ["task_control_unavailable"] });
  const queryTerms = terms(query);
  const tasks = (control.tasks || []).map((task) => {
    const haystack = JSON.stringify(task).toLowerCase();
    const score = queryTerms.reduce((sum, term) => sum + (haystack.includes(term) ? 2 : 0), 0)
      + (["monitoring", "executing", "awaiting_owner"].includes(task.task_stage) ? 1 : 0);
    return { task, score };
  }).sort((a, b) => b.score - a.score).slice(0, 8).map(({ task }) => ({
    id: task.id, title: task.title, stage: task.task_stage,
    permission: task.permission_level, agent: task.agent_assignment,
    evidence: task.evidence_status, verdict: task.supervisor_verdict,
    next: task.next_action, path: task.path
  }));
  const learning = readJson(learningPath);
  const calibration = readJson(calibrationPath);
  return {
    sourceState: "source_readback",
    control: { status: control.status, taskCount: control.task_count || 0, automaticPermissions: control.automatic_permissions || ["P0", "P1"], errors: control.errors || [] },
    relevantTasks: tasks,
    twinState: { modelState: learning.model_state || "unknown", decisionCards: learning.decision_cards || 0, methodCards: learning.method_cards || 0 },
    calibration: { status: calibration.status || "unknown", updated: calibration.updated || calibration.generated_at || "unknown" },
    sources: [controlPath, learningPath, calibrationPath]
  };
}

export function readControl() {
  return readJson(controlPath, { status: "unavailable", task_count: 0, tasks: [], errors: ["task_control_unavailable"] });
}

export function dashboardSnapshot() {
  const control = readControl();
  const tasks = control.tasks || [];
  const countBy = (field) => tasks.reduce((result, task) => {
    const key = task[field] || "unknown";
    result[key] = (result[key] || 0) + 1;
    return result;
  }, {});
  const agents = Object.entries(countBy("agent_assignment")).map(([name, count]) => ({
    name, count,
    active: tasks.filter((task) => task.agent_assignment === name && ["delegated", "executing", "monitoring"].includes(task.task_stage)).length
  })).sort((a, b) => b.count - a.count);
  const context = retrieveContext("");
  const holdoutEval = readJson(holdoutEvalPath);
  const holdoutCases = readJson(holdoutCasesPath);
  const goalAudit = readJson(goalAuditPath);
  return {
    updatedAt: new Date().toISOString(),
    stages: countBy("task_stage"), permissions: countBy("permission_level"), evidence: countBy("evidence_status"),
    agents,
    awaitingOwner: tasks.filter((task) => task.task_stage === "awaiting_owner" || String(task.owner_gate).includes("awaiting")).length,
    active: tasks.filter((task) => ["delegated", "executing", "monitoring"].includes(task.task_stage)).length,
    tasks: tasks.map((task) => ({ id: task.id, title: task.title, stage: task.task_stage, permission: task.permission_level, agent: task.agent_assignment, evidence: task.evidence_status, verdict: task.supervisor_verdict, next: task.next_action })),
    memory: context.twinState,
    calibration: context.calibration,
    goal: { status: goalAudit.status || "unknown", proven: goalAudit.proven_count || 0, checks: goalAudit.check_count || 0, missing: goalAudit.missing || [] },
    holdout: {
      status: holdoutEval.status || "not_started",
      actualCaseCount: holdoutEval.actual_case_count || 0,
      targetCaseCount: holdoutEval.target_case_count || 5,
      predictionLockVerified: holdoutEval.prediction_lock_verified === true,
      questions: (holdoutCases.cases || []).map((item) => ({ id: item.id, dimension: item.dimension, scenario: item.scenario, options: item.options }))
    }
  };
}
