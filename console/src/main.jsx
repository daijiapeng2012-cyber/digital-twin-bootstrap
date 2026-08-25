import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Brain, CalendarCheck, ChartDonut, Check, Chats, Cpu, ListChecks, Microphone, PaperPlaneTilt, SpeakerHigh, SpeakerSlash, ShieldCheck, UsersThree, Waveform, WarningCircle } from "@phosphor-icons/react";
import ReactMarkdown from "react-markdown";
import { WorkflowView } from "./workflows.jsx";
import "./styles.css";
import "./task-confirm.css";
import "./markdown.css";
import "./dashboard.css";
import "./holdout.css";
import "./workflows.css";

const API = import.meta.env.VITE_API_ORIGIN || "";

const navigation = [
  ["overview", "总览", ChartDonut], ["console", "对话", Chats], ["plans", "计划", CalendarCheck], ["tasks", "任务", ListChecks],
  ["agents", "Agent", UsersThree], ["memory", "记忆", Brain], ["system", "系统", Cpu]
];

function DashboardView({ status, harness, harnessRun, harnessBusy, harnessEvents, onRunHarness, approval, p2Receipt, onRequestP2, onExecuteP2, view, onOpenConsole }) {
  const dashboard = status?.dashboard || { stages: {}, permissions: {}, evidence: {}, agents: [], tasks: [], memory: {}, calibration: {} };
  const control = status?.control || {};
  if (view === "tasks") return <section className="data-view"><div className="view-heading"><div><span>TASK CONTROL</span><h2>任务总控</h2></div><strong>{dashboard.tasks.length} TASKS</strong></div><div className="data-table"><div className="data-row table-head"><span>任务</span><span>阶段</span><span>权限</span><span>Agent</span><span>证据</span></div>{dashboard.tasks.map((task) => <div className="data-row" key={task.id}><b>{task.title}</b><span>{task.stage}</span><span className={`level ${task.permission}`}>{task.permission}</span><span>{task.agent}</span><span>{task.evidence}</span></div>)}</div></section>;
  if (view === "agents") return <section className="data-view"><div className="view-heading"><div><span>AGENT NETWORK</span><h2>领域 Agent</h2></div><strong>{dashboard.agents.length} NODES</strong></div><div className="agent-grid">{dashboard.agents.map((agent, index) => <article className="agent-node" key={agent.name}><i style={{"--delay": `${index * .2}s`}}/><span>AGENT {String(index + 1).padStart(2,"0")}</span><h3>{agent.name}</h3><p>{agent.count} 项任务 · {agent.active} 项活跃</p></article>)}</div></section>;
  if (view === "memory") return <section className="data-view"><div className="view-heading"><div><span>GOVERNED MEMORY</span><h2>记忆与校准</h2></div><strong>{dashboard.memory.modelState || "UNKNOWN"}</strong></div><div className="memory-map"><div className="memory-core"><Brain size={44}/><b>LOCAL MEMORY</b></div><div className="memory-stat"><span>决策卡</span><strong>{dashboard.memory.decisionCards || 0}</strong></div><div className="memory-stat"><span>方法卡</span><strong>{dashboard.memory.methodCards || 0}</strong></div><div className="memory-stat"><span>留出集</span><strong>{dashboard.holdout?.actualCaseCount || 0}/{dashboard.holdout?.targetCaseCount || 5}</strong></div></div><div className="holdout-panel"><div><span>BLIND DECISION HOLDOUT</span><h3>决策泛化校准</h3><p>预测已加密锁定，等待 Owner 独立回答；回答前不会展示分身选择。</p></div><strong>{dashboard.holdout?.status || "not_started"}</strong></div><div className="holdout-questions">{dashboard.holdout?.questions?.map((item) => <div key={item.id}><b>{item.id}</b><span>{item.dimension}</span><p>{item.scenario}</p></div>)}</div><p className="boundary-copy">仅展示受治理的结构化记忆。原始会话、音频和未经授权的第三方材料不进入分身记忆。</p></section>;
  if (view === "system") return <section className="data-view"><div className="view-heading"><div><span>SYSTEM READBACK</span><h2>运行状态</h2></div><strong className="good">ONLINE</strong></div><div className="system-lines">{[["本地服务","127.0.0.1:43127","ok"],["模型",status?.model || "未连接",status?.modelConnected ? "ok" : "blocked"],["Harness",harness?.connected ? `${harness.plugin?.name || "local-twin"} · 已连接` : "未连接",harness?.connected ? "ok" : "blocked"],["任务总控",control.status || "unknown",control.errors?.length ? "warning" : "ok"],["审计记录",harness?.audit?.records ?? 0,"readback"],["语音输入",status?.voiceInput || "unknown","available"]].map(([label,value,state]) => <div key={label}><span>{label}</span><b>{value}</b><i>{state}</i></div>)}</div><div className="holdout-panel"><div><span>LOCAL TWIN PLUGIN · P1</span><h3>Harness 实时状态总结</h3><p>创建真实 Harness Session，逐阶段显示运行事件，不授权任何写入。</p></div><button onClick={onRunHarness} disabled={!harness?.connected || harnessBusy}>{harnessBusy ? "运行中…" : "运行 P1"}</button></div>{harnessEvents?.length > 0 && <div className="system-lines">{harnessEvents.map((event) => <div key={`${event.seq}-${event.type}`}><span>{event.seq}. {event.type}</span><b>{event.harnessSessionId || event.runId || "—"}</b><i>{event.at?.slice(11,19)}</i></div>)}</div>}{harnessRun && <div className={`receipt ${harnessRun.error ? "error" : ""}`}>{harnessRun.error ? `Harness 失败：${harnessRun.error}` : <ReactMarkdown>{`${harnessRun.answer}\n\nSession: ${harnessRun.harnessSessionId}\n\nAudit: ${harnessRun.auditReceiptId}`}</ReactMarkdown>}</div>}<div className="holdout-panel"><div><span>P2 · ONE-TIME APPROVAL</span><h3>受限本地写入</h3><p>先申请目标绑定票据，再由 Owner 明确确认。只能写入可逆沙箱目录。</p></div>{!approval ? <button onClick={onRequestP2}>申请 P2 测试</button> : <button onClick={onExecuteP2}>确认一次性写入</button>}</div>{approval && !p2Receipt && <div className="receipt">待确认 · {approval.contentHash.slice(0,16)} · {approval.expiresAt}</div>}{p2Receipt && <div className={`receipt ${p2Receipt.error ? "error" : ""}`}>{p2Receipt.error ? `P2 失败：${p2Receipt.error}` : `写入并读回验证：${p2Receipt.sha256} · ${p2Receipt.target}`}</div>}<div className="view-heading"><div><span>CAPABILITY REGISTRY</span><h2>Skills</h2></div><strong>{harness?.plugin?.skills?.filter((skill)=>skill.enabled).length || 0} ENABLED</strong></div><div className="agent-grid">{harness?.plugin?.skills?.map((skill) => <article className="agent-node" key={skill.id}><i className={skill.enabled ? "active" : ""}/><span>{skill.permission} · {skill.runtime}</span><h3>{skill.name}</h3><p>{skill.enabled ? "enabled" : "disabled"}</p></article>)}</div></section>;
  const goal = dashboard.goal || { proven: 0, checks: 0, missing: [] };
  const humanState = (value) => ({
    collect_real_owner_gene_calibration: "回答校准问题，确认分身是否真正理解你的取舍",
    await_owner_p2_external_write_decision: "决定是否授权一次外部写入",
    await_current_adaptive_question_answer: "回答当前校准问题",
    wait_for_owner_choice_on_plain_language_tradeoff: "在通俗表述的取舍题中作出选择",
    accepted: "当前阶段已通过验收",
    pending_review: "证据已收集，等待复核",
    awaiting_owner_calibration: "系统已有预测，等待你的回答进行校准",
    local_first_bidirectional_pilot_verified: "本地双向同步试点已验证",
    accepted_after_rework: "返工后已通过当前阶段验收",
    accepted_critical_topics_only: "仅关键主题通过验收，未扩展到全部记忆",
    add_paraphrase_and_open_question_semantic_eval: "增加改写表达与开放问题测试",
    collect_blind_real_work_failures_and_user_corrections: "收集真实工作中的盲测失败和你的纠正",
    build_deidentified_multiturn_semantic_benchmark: "建立去标识化的多轮语义基准",
    retain_real_power_loss_and_physical_media_failure_as_unproven_boundary: "保留断电和物理介质故障为未验证边界"
  }[value] || String(value || "当前没有明确下一步").replaceAll("_", " "));
  const goalRate = goal.checks ? Math.round(goal.proven / goal.checks * 100) : 0;
  const decisions = (dashboard.tasks || []).filter((task) => task.stage === "awaiting_owner" || String(task.next).includes("owner")).slice(0, 4);
  const results = (dashboard.tasks || []).filter((task) => task.stage === "completed").slice(-4).reverse();
  const focus = decisions[0];
  return <section className="decision-cockpit">
    <header className="morning-brief">
      <div className="brief-copy"><span className="eyebrow">Owner，当前最需要你关注的事</span><h2>{focus ? focus.title : "今天没有必须由你处理的阻塞"}</h2><p>{focus ? `它正在等待你的判断。下一步：${humanState(focus.next)}` : "数字分身会继续监测现有任务，并在需要你决定时升级提醒。"}</p><div className="brief-actions"><button onClick={() => onOpenConsole(focus ? `请用通俗中文解释“${focus.title}”：为什么现在需要我决定、有哪些选项、各自风险是什么？` : "总结今天最值得我关注的三件事")}>和分身讨论</button><button className="text-action" onClick={() => onOpenConsole("按重要性、紧迫性和证据充分度，重新排序我当前需要决策的事项")}>重新排序优先级</button></div></div>
      <div className="goal-arc"><div className="arc-value"><strong>{goalRate}%</strong><span>目标证据完成度</span></div><div className="arc-track"><i style={{width:`${goalRate}%`}}/></div><p>{goal.proven}/{goal.checks} 项已证明</p></div>
    </header>

    <section className="attention-strip" aria-label="关键指标">
      <article className="attention urgent"><span>需要你决定</span><strong>{dashboard.awaitingOwner || 0}</strong><p>这些事项无法由系统替你选择</p></article>
      <article><span>正在推进</span><strong>{dashboard.active || 0}</strong><p>Agent 正在执行或监测</p></article>
      <article><span>已有结果</span><strong>{dashboard.stages?.completed || 0}</strong><p>完成不等于全部产生真实收益</p></article>
      <article><span>证据不足</span><strong>{(dashboard.evidence?.partial || 0) + (dashboard.evidence?.missing || 0)}</strong><p>结论暂不能升级为事实</p></article>
    </section>

    <div className="cockpit-grid">
      <section className="decision-queue"><div className="human-heading"><div><span>等待你的判断</span><h3>今天要决定什么</h3></div><b>{decisions.length} 项优先显示</b></div>{decisions.length ? decisions.map((task, index) => <article className="decision-item" key={task.id}><div className="decision-rank">{String(index + 1).padStart(2,"0")}</div><div><span>{task.permission} · {task.evidence === "verified" ? "证据已核实" : "证据仍不完整"}</span><h4>{task.title}</h4><p>{humanState(task.next)}</p><small>当前结论：{humanState(task.verdict)}</small></div><button onClick={() => onOpenConsole(`围绕“${task.title}”给我一张决策卡：背景事实、证据缺口、三个选项、风险、你的建议，以及你不能替我决定的部分。`)}>展开决策</button></article>) : <div className="human-empty">当前没有必须由你处理的事项。</div>}</section>

      <aside className="meaning-panel"><div className="human-heading"><div><span>数字背后的意义</span><h3>现在处于什么状态</h3></div></div><div className="meaning-block"><b>目标仍在进行</b><p>15 项检查中已有 13 项证据成立。剩余两项不是技术按钮，而是时间和真实使用反馈。</p></div><div className="missing-list">{(goal.missing || []).map((item) => <div key={item}><i/><span>{item === "scheduled_heartbeat_readback" ? "定时心跳尚缺真实读回" : item === "fourteen_day_real_work_training" ? "尚未完成 14 天真实工作训练" : item}</span></div>)}</div><button className="meaning-ask" onClick={() => onOpenConsole("解释数字分身目标目前13/15的实际含义：剩余两项如何完成、需要多久、我需要做什么？")}>问分身：我该怎么补齐</button></aside>

      <section className="result-ledger"><div className="human-heading"><div><span>最近交付与结果</span><h3>做完了什么，结果如何</h3></div><b>区分回执与结果</b></div><div className="result-list">{results.map((task) => <article key={task.id}><div><i/><span>{task.title}</span></div><p>{humanState(task.verdict)}</p><small>下一步：{humanState(task.next)}</small></article>)}</div></section>

      <section className="conversation-prompts"><div className="human-heading"><div><span>建议沟通方式</span><h3>你可以直接这样问</h3></div></div>{[
        "把我的请求整理成 Codex 可执行任务契约",
        "告诉我今天只做哪三件事，以及为什么",
        "哪些项目看似完成，但还没有真实结果？",
        "哪些决定必须由我做，哪些你可以自动推进？",
        "复盘本周：哪里真正减轻了我的负担？"
      ].map((prompt) => <button key={prompt} onClick={() => onOpenConsole(prompt)}><span>{prompt}</span><b>→</b></button>)}</section>
    </div>
  </section>;
}

function App() {
  const [activeView, setActiveView] = useState("overview");
  const [status, setStatus] = useState(null);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([{ role: "twin", text: "我已在线。你可以用文字或语音分派任务；我会先判断权限，再决定是否继续。", level: "P0" }]);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [busy, setBusy] = useState(false);
  const [taskDraft, setTaskDraft] = useState(null);
  const [taskReceipt, setTaskReceipt] = useState(null);
  const [harness, setHarness] = useState(null);
  const [harnessRun, setHarnessRun] = useState(null);
  const [harnessBusy, setHarnessBusy] = useState(false);
  const [harnessEvents, setHarnessEvents] = useState([]);
  const [approval, setApproval] = useState(null);
  const [p2Receipt, setP2Receipt] = useState(null);
  const [workflows, setWorkflows] = useState(null);
  const transcript = useRef("");
  const recognition = useMemo(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return null;
    const value = new SpeechRecognition();
    value.lang = "zh-CN";
    value.continuous = true;
    value.interimResults = true;
    return value;
  }, []);

  useEffect(() => { fetch(`${API}/api/status`).then((r) => r.json()).then(setStatus).catch(() => setStatus({ control: { status: "offline", taskCount: 0, activeTasks: [], errors: ["api_offline"] } })); }, []);
  useEffect(() => { fetch(`${API}/api/harness/status`).then((r) => r.json()).then(setHarness).catch(() => setHarness({ connected: false })); }, []);
  async function refreshWorkflows() { const response = await fetch(`${API}/api/workflows`); setWorkflows(await response.json()); }
  useEffect(() => { refreshWorkflows().catch(() => setWorkflows({ templates: [], plans: [], runs: [], actions: [] })); }, []);
  useEffect(() => {
    if (!recognition) return;
    recognition.onresult = (event) => {
      let finalText = transcript.current;
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) finalText += event.results[i][0].transcript;
        else interim += event.results[i][0].transcript;
      }
      transcript.current = finalText;
      setInput(finalText + interim);
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
  }, [recognition]);

  function toggleListen() {
    if (!recognition) return;
    if (listening) recognition.stop();
    else { transcript.current = input; recognition.start(); setListening(true); }
  }

  function speak(text) {
    window.speechSynthesis.cancel();
    if (speaking) { setSpeaking(false); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "zh-CN";
    utterance.rate = 1.03;
    utterance.onend = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setMessages((items) => [...items, { role: "user", text }]);
    setInput(""); transcript.current = ""; setBusy(true);
    try {
      const history = messages.slice(-10);
      const response = await fetch(`${API}/api/chat-stream`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, history }) });
      if (!response.ok || !response.body) throw new Error("model_unavailable");
      setMessages((items) => [...items, { role: "twin", text: "", level: "…" }]);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let pending = ""; let answer = ""; let permission = "P0"; let taskIntent = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        pending += decoder.decode(value, { stream: true });
        const events = pending.split("\n\n"); pending = events.pop() || "";
        for (const event of events) {
          const type = event.match(/^event: (.+)$/m)?.[1];
          const payload = event.match(/^data: (.+)$/m)?.[1];
          if (!payload) continue;
          const data = JSON.parse(payload);
          if (type === "meta") { permission = data.permission; taskIntent = data.taskIntent; }
          if (type === "token") answer += data.delta;
          setMessages((items) => items.map((item, index) => index === items.length - 1 ? { ...item, text: answer, level: permission } : item));
        }
      }
      if (taskIntent) setTaskDraft({ title: text.slice(0, 42), objective: text, permissionLevel: permission, acceptance: "- 数字分身引用当前证据并交付可验证结果。\n- 执行结果须经过读回，不以回执代替完成。" });
      if (autoSpeak && answer) speak(answer);
    } catch {
      setMessages((items) => [...items, { role: "twin", text: "真实模型当前不可用。没有退回伪造回复，也没有执行或写入任务。", level: "P0" }]);
    } finally { setBusy(false); }
  }

  async function confirmTask() {
    if (!taskDraft) return;
    const response = await fetch(`${API}/api/tasks`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...taskDraft, confirmed: true }) });
    const data = await response.json();
    if (!response.ok) return setTaskReceipt({ error: data.error || "创建失败" });
    setTaskReceipt(data); setTaskDraft(null);
  }

  async function runHarnessMvp() {
    setHarnessBusy(true); setHarnessRun(null); setHarnessEvents([]);
    try { const response = await fetch(`${API}/api/harness/run-stream`, { method: "POST" }); if (!response.ok || !response.body) throw new Error("stream_unavailable"); const reader = response.body.getReader(); const decoder = new TextDecoder(); let pending = ""; while (true) { const { value, done } = await reader.read(); if (done) break; pending += decoder.decode(value, { stream: true }); const chunks = pending.split("\n\n"); pending = chunks.pop() || ""; for (const chunk of chunks) { const type = chunk.match(/^event: (.+)$/m)?.[1]; const raw = chunk.match(/^data: (.+)$/m)?.[1]; if (!type || !raw) continue; const data = JSON.parse(raw); if (type === "result") setHarnessRun(data); else { setHarnessEvents((items) => [...items, { type, ...data }]); if (type === "run.failed") setHarnessRun({ error: data.error }); } } } }
    catch { setHarnessRun({ error: "harness_unreachable" }); }
    finally { setHarnessBusy(false); }
  }

  async function requestP2() { setP2Receipt(null); const response = await fetch(`${API}/api/approvals/request`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "Local Twin P2 验证", content: `由 Local Twin Console 于 ${new Date().toISOString()} 请求的可逆沙箱写入。` }) }); const data = await response.json(); setApproval(response.ok ? data : null); if (!response.ok) setP2Receipt({ error: data.error }); }
  async function executeP2() { if (!approval) return; const response = await fetch(`${API}/api/approvals/execute`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: approval.token, contentHash: approval.contentHash, confirmed: true }) }); const data = await response.json(); setP2Receipt(response.ok ? data : { error: data.error }); if (response.ok) setApproval(null); }

  const control = status?.control || { status: "loading", taskCount: "—", activeTasks: [], errors: [] };
  return <main className="shell">
    <header className="topbar">
      <div><span className="kicker">LOCAL INTELLIGENCE SYSTEM</span><h1>Local Twin <b>OS</b></h1></div>
      <div className="privacy"><ShieldCheck size={18}/><span>{status?.modelConnected ? `${status.model} · 本机控制台` : "模型未连接"}</span><i className={status?.modelConnected ? "" : "offline"}/></div>
    </header>

    <nav className="console-nav" aria-label="控制台导航">{navigation.map(([id,label,Icon]) => <button className={activeView === id ? "active" : ""} onClick={() => setActiveView(id)} key={id}><Icon size={17}/><span>{label}</span></button>)}</nav>

    {activeView === "console" ? <section className="workspace">
      <aside className="rail">
        <div className="metric"><span>系统状态</span><strong className={control.status === "ok" ? "good" : "warn"}>{control.status}</strong></div>
        <div className="metric"><span>任务总控</span><strong>{control.taskCount}</strong></div>
        <div className="metric"><span>自动权限</span><strong>P0 · P1</strong></div>
        <div className="divider"/>
        <p className="rail-title">活跃链路</p>
        <div className="task-list">{control.activeTasks.length ? control.activeTasks.map((task) => <div className="task" key={task.id}><i/><div><b>{task.title}</b><span>{task.agent_assignment} · {task.task_stage}</span></div></div>) : <p className="empty">暂未读取到活跃任务</p>}</div>
      </aside>

      <section className="core-panel">
        <div className={`orb ${listening ? "listening" : ""} ${busy ? "thinking" : ""}`} aria-label="数字分身状态">
          <div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="orb-center"><Waveform size={42} weight="thin"/><span>{listening ? "正在聆听" : busy ? "正在判断" : "TWIN ONLINE"}</span></div>
        </div>
        <div className="conversation" aria-live="polite">
          {messages.map((message, index) => <article className={`message ${message.role}`} key={index}>
            <div className="message-meta"><span>{message.role === "twin" ? "DIGITAL TWIN" : "JERRY"}</span>{message.level && <b className={`level ${message.level}`}>{message.level}</b>}</div>
            <div className="message-body"><ReactMarkdown>{message.text}</ReactMarkdown></div>
            {message.role === "twin" && <button className="speak" onClick={() => speak(message.text)} aria-label="朗读或停止"><SpeakerHigh size={16}/>朗读</button>}
          </article>)}
          {busy && <article className="message twin loading"><div/><div/><div/></article>}
        </div>
        <div className="composer">
          <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); } }} placeholder="向数字分身分派任务，或按下麦克风开始说话…" aria-label="任务内容"/>
          <div className="composer-actions">
            <button className={`mic ${listening ? "active" : ""}`} onClick={toggleListen} disabled={!recognition} title={recognition ? "语音输入" : "当前浏览器不支持语音识别"}><Microphone size={20} weight={listening ? "fill" : "regular"}/><span>{listening ? "停止" : "语音"}</span></button>
            <button className={`mic ${autoSpeak ? "active" : ""}`} onClick={() => setAutoSpeak((value) => !value)} title="自动朗读数字分身回复">{autoSpeak ? <SpeakerHigh size={20}/> : <SpeakerSlash size={20}/>}<span>自动朗读</span></button>
            <button className="send" onClick={send} disabled={!input.trim() || busy}><PaperPlaneTilt size={20} weight="fill"/><span>分派</span></button>
          </div>
        </div>
        {!recognition && <div className="notice"><WarningCircle size={16}/>当前浏览器不支持 Web Speech Recognition；文字与语音朗读仍可使用，建议通过 Chrome 打开。</div>}
        {taskDraft && <div className="task-confirm"><div><span>任务草稿 · {taskDraft.permissionLevel}</span><strong>{taskDraft.title}</strong><p>仅创建草稿，不授权执行。</p></div><div className="task-confirm-actions"><button onClick={() => setTaskDraft(null)}>暂不保存</button><button className="confirm" onClick={confirmTask}><Check size={17}/>确认创建</button></div></div>}
        {taskReceipt && <div className={`receipt ${taskReceipt.error ? "error" : ""}`}>{taskReceipt.error ? `创建失败：${taskReceipt.error}` : `任务草稿已写入并读回验证：${taskReceipt.id}`}</div>}
      </section>

      <aside className="permission-panel">
        <span className="panel-label">AUTHORITY GATES</span>
        <h2>权限边界</h2>
        {[['P0','召回','自动'],['P1','分析','自动'],['P2','本地写入','需确认'],['P3','外部动作','需确认'],['P4','高风险','逐次确认']].map(([level,label,state]) => <div className="gate" key={level}><b>{level}</b><div><strong>{label}</strong><span>{state}</span></div><i className={state === '自动' ? 'open' : ''}/></div>)}
        <div className="privacy-note"><SpeakerSlash size={20}/><p>原始录音不由本应用保存。浏览器或操作系统的语音服务可能参与识别。</p></div>
      </aside>
    </section> : activeView === "plans" ? <WorkflowView data={workflows} onRefresh={refreshWorkflows} apiOrigin={API}/> : <DashboardView status={status} harness={harness} harnessRun={harnessRun} harnessBusy={harnessBusy} harnessEvents={harnessEvents} onRunHarness={runHarnessMvp} approval={approval} p2Receipt={p2Receipt} onRequestP2={requestP2} onExecuteP2={executeP2} view={activeView} onOpenConsole={(prompt) => { if (prompt) setInput(prompt); setActiveView("console"); }}/>}
  </main>;
}

createRoot(document.getElementById("root")).render(<React.StrictMode><App/></React.StrictMode>);
