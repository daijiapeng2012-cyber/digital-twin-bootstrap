import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { classifyPermission, composeReply, isTaskIntent, systemPrompt } from "./core.mjs";
import { dashboardSnapshot, readControl, retrieveContext, VAULT } from "./retrieval.mjs";
import { appendAudit, auditStatus, executeP2Approval, pluginManifest, requestP2Approval } from "./local-twin-plugin.mjs";
import { runPlan, savePlan, startWorkflowScheduler, workflowSnapshot } from "./workflows.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const preferredPort = Number(process.env.TWIN_PORT || 43127);
const harnessOrigin = process.env.HARNESS_ORIGIN || "http://127.0.0.1:3080";
const dev = process.argv.includes("--dev");

async function harnessRpc(method, payload = {}, timeoutMs = 5000) {
  const response = await fetch(`${harnessOrigin}/api/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({ type: "client-request", rpcId: `twin-${crypto.randomUUID()}`, method, payload })
  });
  if (!response.ok) throw new Error(`harness_http_${response.status}`);
  const body = await response.json();
  if (!body?.result?.ok) throw new Error(body?.result?.error?.code || "harness_rpc_failed");
  return body.result.value;
}

function assistantText(page) {
  for (let index = (page?.events || []).length - 1; index >= 0; index -= 1) {
    const event = page.events[index]?.event;
    if (event?.type !== "assistant/message") continue;
    const blocks = event.data?.message?.content;
    if (Array.isArray(blocks)) {
      const value = blocks.filter((item) => item?.type === "text").map((item) => item.text || "").join("\n").trim();
      if (value) return value;
    }
  }
  return "";
}

async function runHarnessStatusSummary(emit = () => {}) {
  const control = readControl();
  const snapshot = dashboardSnapshot();
  const runId = crypto.randomUUID();
  appendAudit("run.created", { runId, permission: "P1", skill: "twin.status-summary" });
  emit("run.created", { runId, permission: "P1", skill: "twin.status-summary" });
  const created = await harnessRpc("session.create", {}, 10000);
  appendAudit("session.created", { runId, harnessSessionId: created.sessionId });
  emit("session.created", { runId, harnessSessionId: created.sessionId });
  const prompt = `你是 Local Twin Plugin 的 P1 只读分析器。只能根据下方已读回状态生成简洁中文总结，明确区分事实与建议；不得调用写工具，不得声称任务已经完成。\n\n状态：${JSON.stringify({ control: { status: control.status, taskCount: control.task_count, errors: control.errors || [] }, dashboard: { stages: snapshot.stages, evidence: snapshot.evidence, goal: snapshot.goal, holdout: snapshot.holdout?.status } })}`;
  await harnessRpc("session.prompt", { sessionId: created.sessionId, mode: "queue", content: [{ type: "text", text: prompt }] }, 10000);
  emit("model.accepted", { runId, harnessSessionId: created.sessionId });
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const page = await harnessRpc("session.history", { sessionId: created.sessionId, maxMessages: 20 }, 10000);
    const answer = assistantText(page);
    if (answer) {
      const receipt = appendAudit("run.completed", { runId, permission: "P1", harnessSessionId: created.sessionId, answerSha256: crypto.createHash("sha256").update(answer).digest("hex") });
      emit("run.completed", { runId, harnessSessionId: created.sessionId, auditReceiptId: receipt.id });
      return { status: "completed", runId, permission: "P1", twinPlugin: "local-twin", harnessSessionId: created.sessionId, answer, auditReceiptId: receipt.id, executionAuthorized: false, source: "live_task_control_readback" };
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("harness_timeout");
}

function available(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.once("listening", () => probe.close(() => resolve(true)));
    probe.listen(port, "127.0.0.1");
  });
}

async function choosePort(start) {
  for (let port = start; port < start + 40; port += 1) if (await available(port)) return port;
  throw new Error("No free local port found");
}

function json(res, code, data) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; if (body.length > 200_000) reject(new Error("body_too_large")); });
    req.on("end", () => { try { resolve(JSON.parse(body || "{}")); } catch { reject(new Error("invalid_json")); } });
  });
}

function safeTitle(text) {
  return text.replace(/[\\/:*?"<>|\n\r]/g, " ").trim().slice(0, 54) || "未命名任务";
}

function taskMarkdown(draft) {
  const now = new Date();
  const id = `twin-task-${now.toISOString().replace(/[-:.TZ]/g, "").slice(0, 14)}-${crypto.randomBytes(3).toString("hex")}`;
  const title = safeTitle(draft.title || draft.objective);
  return { id, title, content: `---\nid: ${id}\ntype: assistant_task\nstatus: draft\ntask_stage: intake\ncontract_status: draft\npermission_level: ${draft.permissionLevel}\npermission_gate: owner_authorized\nreversible: true\nagent_assignment: ${draft.agentAssignment || "digital_twin_controller"}\nexecution_status: not_started\nevidence_status: missing\nsupervisor_verdict: pending_review\nowner_gate: authorized_for_draft_only\nfeedback_status: not_requested\noutcome_status: not_started\nnext_action: review_contract_before_delegation\nsource: local_twin_console\nupdated: "${now.toISOString().slice(0, 10)}"\n---\n\n# ${title}\n\n## 目标\n\n${draft.objective}\n\n## 权限与边界\n\n- 权限：\`${draft.permissionLevel}\`。\n- 本次确认只授权创建任务草稿，不授权执行、发布或外部写入。\n\n## 验收标准\n\n${draft.acceptance || "- 待 Owner 补充或由数字分身提出候选。"}\n\n## 来源\n\n- Local Twin OS，经 Owner 在本地界面确认创建。\n` };
}

async function streamModel(req, res, input) {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) return json(res, 503, { error: "model_unavailable" });
  const text = input.text?.trim();
  if (!text) return json(res, 400, { error: "text_required" });
  const permission = classifyPermission(text);
  const context = retrieveContext(text);
  const history = (input.history || []).slice(-12).map((item) => ({ role: item.role === "twin" ? "assistant" : "user", content: String(item.text || "").slice(0, 8000) }));
  const upstream = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: process.env.TWIN_MODEL || "deepseek-chat", stream: true, temperature: 0.35, messages: [{ role: "system", content: systemPrompt(context, permission) }, ...history, { role: "user", content: text }] })
  });
  if (!upstream.ok || !upstream.body) return json(res, 502, { error: "model_request_failed", status: upstream.status });
  res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" });
  res.write(`event: meta\ndata: ${JSON.stringify({ permission, taskIntent: isTaskIntent(text), contextSources: context.sources, model: process.env.TWIN_MODEL || "deepseek-chat" })}\n\n`);
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    pending += decoder.decode(value, { stream: true });
    const lines = pending.split("\n"); pending = lines.pop() || "";
    for (const line of lines) {
      if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
      try {
        const delta = JSON.parse(line.slice(6)).choices?.[0]?.delta?.content;
        if (delta) res.write(`event: token\ndata: ${JSON.stringify({ delta })}\n\n`);
      } catch { /* malformed upstream heartbeat */ }
    }
  }
  res.write(`event: done\ndata: ${JSON.stringify({ permission })}\n\n`);
  res.end();
}

function apiServer(port) {
  return http.createServer((req, res) => {
    if (req.url === "/api/status" && req.method === "GET") {
      const control = readControl();
      return json(res, 200, {
        localOnly: true, modelConnected: Boolean(process.env.DEEPSEEK_API_KEY),
        model: process.env.DEEPSEEK_API_KEY ? (process.env.TWIN_MODEL || "deepseek-chat") : null,
        voiceInput: "browser_speech_recognition", voiceOutput: "browser_speech_synthesis",
        control: { status: control.status, taskCount: control.task_count || 0, automaticPermissions: control.automatic_permissions || ["P0", "P1"], errors: control.errors || [], activeTasks: (control.tasks || []).filter((task) => ["executing", "monitoring", "delegated"].includes(task.task_stage)).slice(0, 6) },
        dashboard: dashboardSnapshot()
      });
    }
    if (req.url === "/api/harness/status" && req.method === "GET") {
      harnessRpc("session.list", {}, 2500).then(() => json(res, 200, { connected: true, origin: harnessOrigin, plugin: pluginManifest, audit: auditStatus() })).catch((error) => json(res, 200, { connected: false, origin: harnessOrigin, plugin: pluginManifest, audit: auditStatus(), error: error.message }));
      return;
    }
    if (req.url === "/api/plugin" && req.method === "GET") return json(res, 200, { ...pluginManifest, audit: auditStatus() });
    if (req.url === "/api/workflows" && req.method === "GET") return json(res, 200, workflowSnapshot());
    if (req.url === "/api/plans" && req.method === "POST") {
      readBody(req).then((input) => json(res, 201, savePlan(input))).catch((error) => json(res, error.message === "explicit_confirmation_required" ? 403 : 400, { error: error.message }));
      return;
    }
    const planRun = req.url?.match(/^\/api\/plans\/([^/]+)\/run$/);
    if (planRun && req.method === "POST") {
      readBody(req).then((input) => runPlan(decodeURIComponent(planRun[1]), { trigger: "manual", confirmed: input.confirmed === true })).then((result) => json(res, 200, result)).catch((error) => json(res, error.message === "explicit_confirmation_required" ? 403 : error.message === "plan_not_found" ? 404 : 400, { error: error.message }));
      return;
    }
    if (req.url === "/api/approvals/request" && req.method === "POST") {
      readBody(req).then((input) => json(res, 201, requestP2Approval(input))).catch((error) => json(res, 400, { error: error.message }));
      return;
    }
    if (req.url === "/api/approvals/execute" && req.method === "POST") {
      readBody(req).then((input) => json(res, 200, executeP2Approval(input))).catch((error) => json(res, error.message === "explicit_confirmation_required" ? 403 : 409, { error: error.message }));
      return;
    }
    if (req.url === "/api/harness/run" && req.method === "POST") {
      runHarnessStatusSummary().then((result) => json(res, 200, result)).catch((error) => json(res, 503, { error: error.message, directFallbackAvailable: Boolean(process.env.DEEPSEEK_API_KEY), executionAuthorized: false }));
      return;
    }
    if (req.url === "/api/harness/run-stream" && req.method === "POST") {
      res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" });
      let seq = 0;
      const emit = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ seq: seq += 1, at: new Date().toISOString(), ...data })}\n\n`);
      runHarnessStatusSummary(emit).then((result) => { res.write(`event: result\ndata: ${JSON.stringify({ seq: seq += 1, at: new Date().toISOString(), ...result })}\n\n`); res.end(); }).catch((error) => { appendAudit("run.failed", { error: error.message }); emit("run.failed", { error: error.message, directFallbackAvailable: Boolean(process.env.DEEPSEEK_API_KEY) }); res.end(); });
      return;
    }
    if (req.url === "/api/chat-stream" && req.method === "POST") {
      readBody(req).then((input) => streamModel(req, res, input)).catch((error) => json(res, 400, { error: error.message }));
      return;
    }
    if (req.url === "/api/chat" && req.method === "POST") {
      readBody(req).then((input) => input.text?.trim() ? json(res, 200, composeReply(input.text.trim(), readControl())) : json(res, 400, { error: "text_required" })).catch((error) => json(res, 400, { error: error.message }));
      return;
    }
    if (req.url === "/api/tasks" && req.method === "POST") {
      readBody(req).then((draft) => {
        if (draft.confirmed !== true) return json(res, 403, { error: "explicit_confirmation_required" });
        if (!draft.objective?.trim() || !/^P[0-4]$/.test(draft.permissionLevel || "")) return json(res, 400, { error: "invalid_task_contract" });
        const task = taskMarkdown(draft);
        const target = path.join(VAULT, "45 Assistant Tasks", "Inbox", `${new Date().toISOString().slice(0, 10)} ${task.title}.md`);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        if (fs.existsSync(target)) return json(res, 409, { error: "task_already_exists" });
        fs.writeFileSync(target, task.content, { encoding: "utf8", flag: "wx" });
        const readback = fs.readFileSync(target, "utf8");
        return json(res, 201, { status: "draft_created_readback_verified", id: task.id, path: target, sha256: crypto.createHash("sha256").update(readback).digest("hex"), executionAuthorized: false });
      }).catch((error) => json(res, 400, { error: error.message }));
      return;
    }
    if (dev) return json(res, 404, { error: "not_found" });
    const dist = path.join(root, "dist");
    const requestPath = req.url === "/" ? "index.html" : req.url.split("?")[0].replace(/^\//, "");
    let file = path.resolve(dist, requestPath);
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, "index.html");
    const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
    res.writeHead(200, { "Content-Type": `${types[path.extname(file)] || "application/octet-stream"}; charset=utf-8` });
    fs.createReadStream(file).pipe(res);
  }).listen(port, "127.0.0.1");
}

const apiPort = await choosePort(preferredPort);
apiServer(apiPort);
startWorkflowScheduler();
if (dev) {
  const uiPort = await choosePort(apiPort + 1);
  const child = spawn("npx", ["vite", "--host", "127.0.0.1", "--port", String(uiPort), "--strictPort"], { cwd: root, stdio: "inherit", env: { ...process.env, VITE_API_ORIGIN: `http://127.0.0.1:${apiPort}` } });
  console.log(`\nLocal Twin OS: http://127.0.0.1:${uiPort}`);
  console.log(`Local API:     http://127.0.0.1:${apiPort}\n`);
  process.on("SIGINT", () => { child.kill("SIGINT"); process.exit(0); });
} else console.log(`\nLocal Twin OS: http://127.0.0.1:${apiPort}\n`);
