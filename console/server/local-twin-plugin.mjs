import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const auditDir = path.join(root, "data", "audit");
const sandboxDir = path.join(root, "data", "runtime-sandbox", "notes");
const auditFile = path.join(auditDir, "harness-runs.jsonl");
const approvals = new Map();

export const pluginManifest = Object.freeze({
  id: "local-twin",
  name: "Local Twin Governance Plugin",
  version: "0.2.0-mvp",
  authority: { automatic: ["P0", "P1"], approvalRequired: ["P2"], disabled: ["P3", "P4"] },
  memoryPolicy: "session_is_ephemeral_evidence_promotion_requires_validation",
  skills: [
    { id: "twin.status-summary", name: "状态总结", permission: "P1", runtime: "harness", enabled: true },
    { id: "twin.goal-gap", name: "目标缺口分析", permission: "P1", runtime: "harness", enabled: true },
    { id: "twin.sandbox-note", name: "受限本地笔记", permission: "P2", runtime: "twin-governance", enabled: true },
    { id: "twin.publish", name: "外部发布", permission: "P3", runtime: "disabled", enabled: false },
    { id: "twin.high-risk", name: "高风险动作", permission: "P4", runtime: "disabled", enabled: false }
  ]
});

export function appendAudit(type, data) {
  fs.mkdirSync(auditDir, { recursive: true });
  const record = { id: crypto.randomUUID(), type, at: new Date().toISOString(), plugin: pluginManifest.id, pluginVersion: pluginManifest.version, ...data };
  fs.appendFileSync(auditFile, `${JSON.stringify(record)}\n`, "utf8");
  return record;
}

export function requestP2Approval({ title, content }) {
  const normalized = { title: String(title || "").trim().slice(0, 80), content: String(content || "").trim().slice(0, 10000) };
  if (!normalized.title || !normalized.content) throw new Error("title_and_content_required");
  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = Date.now() + 5 * 60 * 1000;
  const contentHash = crypto.createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
  approvals.set(token, { ...normalized, contentHash, expiresAt, used: false });
  appendAudit("approval.requested", { permission: "P2", contentHash, expiresAt: new Date(expiresAt).toISOString() });
  return { token, permission: "P2", action: "sandbox_note_write", targetRoot: sandboxDir, contentHash, expiresAt: new Date(expiresAt).toISOString(), executionAuthorized: false };
}

export function executeP2Approval({ token, contentHash, confirmed }) {
  if (confirmed !== true) throw new Error("explicit_confirmation_required");
  const approval = approvals.get(String(token || ""));
  if (!approval) throw new Error("approval_not_found");
  if (approval.used) throw new Error("approval_already_used");
  if (Date.now() > approval.expiresAt) throw new Error("approval_expired");
  if (approval.contentHash !== contentHash) throw new Error("approval_content_mismatch");
  approval.used = true;
  fs.mkdirSync(sandboxDir, { recursive: true });
  const safe = approval.title.replace(/[\\/:*?"<>|\n\r]/g, " ").trim().slice(0, 64) || "untitled";
  const target = path.join(sandboxDir, `${Date.now()}-${safe}.md`);
  const body = `# ${approval.title}\n\n${approval.content}\n`;
  fs.writeFileSync(target, body, { encoding: "utf8", flag: "wx" });
  const readback = fs.readFileSync(target, "utf8");
  const sha256 = crypto.createHash("sha256").update(readback).digest("hex");
  appendAudit("tool.completed", { permission: "P2", tool: "twin.sandbox-note", target, sha256, approvalContentHash: contentHash });
  return { status: "completed_readback_verified", permission: "P2", tool: "twin.sandbox-note", target, sha256, approvalUsed: true, reversible: true, executionAuthorized: true };
}

export function auditStatus() {
  const count = fs.existsSync(auditFile) ? fs.readFileSync(auditFile, "utf8").trim().split("\n").filter(Boolean).length : 0;
  return { file: auditFile, records: count };
}
