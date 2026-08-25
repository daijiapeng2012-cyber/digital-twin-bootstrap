import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const statePath = path.join(root, "data", "feishu-bridge-state.json");
const twinOrigin = process.env.TWIN_ORIGIN || "http://127.0.0.1:43127";
const allowedSender = process.env.JERRY_FEISHU_OPEN_ID || "ou_4dc4c466d3987999eb1a69a4454b4da1";
const larkCli = process.env.LARK_CLI || "/opt/homebrew/bin/lark-cli";
const maxRemembered = 500;

export function readState(target = statePath) {
  try {
    const value = JSON.parse(fs.readFileSync(target, "utf8"));
    return { processed: Array.isArray(value.processed) ? value.processed.slice(-maxRemembered) : [] };
  } catch {
    return { processed: [] };
  }
}

export function writeState(state, target = statePath) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const next = `${target}.tmp`;
  fs.writeFileSync(next, `${JSON.stringify({ processed: state.processed.slice(-maxRemembered) }, null, 2)}\n`, "utf8");
  fs.renameSync(next, target);
}

export function parseSseAnswer(body) {
  let answer = "";
  for (const line of body.split("\n")) {
    if (!line.startsWith("data: ")) continue;
    try {
      const data = JSON.parse(line.slice(6));
      if (typeof data.delta === "string") answer += data.delta;
    } catch { /* ignore malformed heartbeat */ }
  }
  return answer.trim();
}

async function askTwin(text) {
  const response = await fetch(`${twinOrigin}/api/chat-stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({ text })
  });
  if (!response.ok) throw new Error(`twin_http_${response.status}`);
  const answer = parseSseAnswer(await response.text());
  if (!answer) throw new Error("twin_empty_answer");
  return answer.slice(0, 12_000);
}

function reply(messageId, text) {
  const idempotencyKey = crypto.createHash("sha256").update(`twin:${messageId}`).digest("hex").slice(0, 48);
  return new Promise((resolve, reject) => {
    const child = spawn(larkCli, ["im", "+messages-reply", "--as", "bot", "--message-id", messageId, "--text", text, "--idempotency-key", idempotencyKey, "--json"], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("exit", (code) => code === 0 ? resolve(stdout) : reject(new Error(`lark_reply_${code}:${stderr.slice(-500)}`)));
  });
}

async function handleEvent(event, state) {
  if (event?.type !== "im.message.receive_v1") return;
  if (event.sender_type !== "user" || event.sender_id !== allowedSender) return;
  if (event.chat_type !== "p2p" || event.message_type !== "text") return;
  const messageId = event.message_id;
  const text = String(event.content || "").trim();
  if (!messageId || !text || state.processed.includes(messageId)) return;
  state.processed.push(messageId);
  writeState(state);
  try {
    const answer = await askTwin(text);
    await reply(messageId, answer);
    process.stderr.write(`[bridge] replied message_id=${messageId}\n`);
  } catch (error) {
    process.stderr.write(`[bridge] failed message_id=${messageId} error=${error.message}\n`);
  }
}

export function startBridge() {
  const state = readState();
  const child = spawn(larkCli, ["event", "consume", "im.message.receive_v1", "--as", "bot"], { cwd: root, stdio: ["pipe", "pipe", "pipe"] });
  child.stdin.on("error", () => {});
  const lines = readline.createInterface({ input: child.stdout });
  let queue = Promise.resolve();
  lines.on("line", (line) => {
    try {
      const event = JSON.parse(line);
      queue = queue.then(() => handleEvent(event, state));
    } catch {
      process.stderr.write("[bridge] ignored malformed event\n");
    }
  });
  child.stderr.pipe(process.stderr);
  child.on("exit", (code, signal) => {
    process.stderr.write(`[bridge] event consumer exited code=${code} signal=${signal || "none"}\n`);
    process.exit(code || 1);
  });
  const stop = () => { child.kill("SIGTERM"); };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  process.stderr.write(`[bridge] started twin=${twinOrigin} sender_allowlist=1\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) startBridge();
