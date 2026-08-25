import React, { useMemo, useState } from "react";
import { Check, FloppyDisk, PencilSimple, Play, Plus, Trash } from "@phosphor-icons/react";

const emptyEditor = { id: null, templateId: null, title: "", goal: "", schedule: "manual", enabled: false, steps: [] };

function StepEditor({ step, index, actions, onChange, onRemove }) {
  const action = actions.find((item) => item.id === step.action);
  return <article className="workflow-step-editor">
    <div className="step-index">{String(index + 1).padStart(2, "0")}</div>
    <div className="step-fields">
      <input value={step.title} onChange={(event) => onChange({ ...step, title: event.target.value })} placeholder="步骤名称"/>
      <div className="step-row">
        <select value={step.action} onChange={(event) => { const next = actions.find((item) => item.id === event.target.value); onChange({ ...step, action: event.target.value, permission: next?.permission || "P1" }); }}>{actions.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
        <select value={step.permission} onChange={(event) => onChange({ ...step, permission: event.target.value })}>{["P0","P1","P2","P3","P4"].map((value) => <option value={value} key={value}>{value}</option>)}</select>
        <input value={step.agent} onChange={(event) => onChange({ ...step, agent: event.target.value })} placeholder="Agent"/>
      </div>
      <input value={step.acceptance} onChange={(event) => onChange({ ...step, acceptance: event.target.value })} placeholder="验收证据"/>
      {action && <small>最低权限 {action.permission} · {Number(step.permission.slice(1)) >= Number(action.permission.slice(1)) ? "边界有效" : "权限不可低于动作最低级别"}</small>}
    </div>
    <button className="icon-action" onClick={onRemove} title="删除步骤"><Trash size={16}/></button>
  </article>;
}

export function WorkflowView({ data, onRefresh, apiOrigin = "" }) {
  const [editor, setEditor] = useState(emptyEditor);
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const actions = data?.actions || [];
  const plans = data?.plans || [];
  const runs = data?.runs || [];
  const recentByPlan = useMemo(() => Object.fromEntries(plans.map((plan) => [plan.id, runs.find((run) => run.planId === plan.id)])), [plans, runs]);

  function fromTemplate(template) { setReceipt(null); setEditor({ id: null, templateId: template.id, title: template.name, goal: `运行“${template.name}”并以每个步骤的验收证据判定结果。`, schedule: template.schedule, enabled: false, steps: template.steps.map((step) => ({ ...step })) }); }
  function editPlan(plan) { setReceipt(null); setEditor(JSON.parse(JSON.stringify(plan))); }
  function updateStep(index, step) { setEditor((value) => ({ ...value, steps: value.steps.map((item, itemIndex) => itemIndex === index ? step : item) })); }
  function addStep() { const action = actions[0] || { id: "status_readback", permission: "P1" }; setEditor((value) => ({ ...value, steps: [...value.steps, { id: `step-${value.steps.length + 1}`, title: "新步骤", action: action.id, permission: action.permission, agent: "digital_twin_controller", acceptance: "完成后提供可读回证据" }] })); }

  async function save() {
    setBusy(true); setReceipt(null);
    try {
      const response = await fetch(`${apiOrigin}/api/plans`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...editor, confirmed: true }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "save_failed");
      setReceipt({ type: "ok", text: `计划已保存并读回：${result.plan.title}` }); setEditor(emptyEditor); await onRefresh();
    } catch (error) { setReceipt({ type: "error", text: `保存失败：${error.message}` }); }
    finally { setBusy(false); }
  }

  async function run(plan) {
    setBusy(true); setReceipt(null);
    try {
      const response = await fetch(`${apiOrigin}/api/plans/${encodeURIComponent(plan.id)}/run`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmed: true }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "run_failed");
      setReceipt({ type: result.status === "completed" ? "ok" : "warning", text: result.status === "completed" ? `运行完成：${plan.title}` : `运行已停在权限门：${plan.title}` }); await onRefresh();
    } catch (error) { setReceipt({ type: "error", text: `运行失败：${error.message}` }); }
    finally { setBusy(false); }
  }

  const scheduleMode = editor.schedule === "manual" ? "manual" : "daily";
  const scheduleTime = editor.schedule.startsWith("daily@") ? editor.schedule.slice(6) : "08:30";
  return <section className="workflow-view">
    <div className="view-heading"><div><span>AGENT WORK SYSTEM</span><h2>计划与执行</h2></div><strong>{plans.length} PLANS · {data?.templates?.length || 0} TEMPLATES</strong></div>
    <div className="workflow-metrics"><article><span>已启用自动计划</span><b>{plans.filter((plan) => plan.enabled).length}</b></article><article><span>最近运行</span><b>{runs.length}</b></article><article><span>自动执行边界</span><b>P0 · P1</b></article><article><span>高权限步骤</span><b>暂停确认</b></article></div>
    {receipt && <div className={`workflow-receipt ${receipt.type}`}>{receipt.type === "ok" && <Check size={16}/>}<span>{receipt.text}</span></div>}

    <div className="workflow-layout">
      <section className="workflow-catalog"><div className="workflow-title"><div><span>WORKFLOW MAP</span><h3>现有日常流程模板</h3></div><b>选择后可自由修改</b></div><div className="template-grid">{data?.templates?.map((template) => <article key={template.id}><span>{template.category} · {template.source}</span><h4>{template.name}</h4><p>{template.steps.length} 个步骤 · {template.schedule === "manual" ? "手动" : template.schedule.replace("daily@", "每日 ")}</p><button onClick={() => fromTemplate(template)}>使用模板 <Plus size={15}/></button></article>)}</div></section>

      <section className="plan-list"><div className="workflow-title"><div><span>MY PLANS</span><h3>我的计划</h3></div><button onClick={() => { const action = actions[0] || { id: "status_readback", permission: "P1" }; setEditor({ ...emptyEditor, title: "新计划", steps: [{ id: "step-1", title: "读取当前状态", action: action.id, permission: action.permission, agent: "digital_twin_controller", acceptance: "完成后提供可读回证据" }] }); }}>新建</button></div>{plans.map((plan) => { const last = recentByPlan[plan.id]; return <article className="plan-card" key={plan.id}><div><span>{plan.enabled ? "AUTO" : "MANUAL"} · {plan.schedule}</span><h4>{plan.title}</h4><p>{plan.goal}</p><small>{plan.steps.length} 步 · 最近：{last ? last.status : "未运行"}</small></div><div><button onClick={() => editPlan(plan)}><PencilSimple size={15}/>编辑</button><button className="run" onClick={() => run(plan)} disabled={busy}><Play size={15} weight="fill"/>执行</button></div></article>; })}</section>
    </div>

    {(editor.title || editor.steps.length > 0) && <section className="plan-editor"><div className="workflow-title"><div><span>PLAN EDITOR</span><h3>{editor.id ? "编辑计划" : "创建计划"}</h3></div><button className="icon-action" onClick={() => setEditor(emptyEditor)}>关闭</button></div><div className="plan-fields"><label><span>计划名称</span><input value={editor.title} onChange={(event) => setEditor({ ...editor, title: event.target.value })} placeholder="例如：今日创作计划"/></label><label className="goal-field"><span>目标结果</span><textarea value={editor.goal} onChange={(event) => setEditor({ ...editor, goal: event.target.value })} placeholder="写明完成后可观察到什么结果"/></label><label><span>运行方式</span><select value={scheduleMode} onChange={(event) => setEditor({ ...editor, schedule: event.target.value === "manual" ? "manual" : `daily@${scheduleTime}`, enabled: event.target.value === "manual" ? false : editor.enabled })}><option value="manual">手动执行</option><option value="daily">每日自动</option></select></label>{scheduleMode === "daily" && <label><span>每日时间</span><input type="time" value={scheduleTime} onChange={(event) => setEditor({ ...editor, schedule: `daily@${event.target.value}` })}/></label>}<label className="toggle-field"><span>启用自动运行</span><input type="checkbox" checked={editor.enabled} disabled={scheduleMode === "manual"} onChange={(event) => setEditor({ ...editor, enabled: event.target.checked })}/></label></div><div className="steps-heading"><span>执行步骤</span><button onClick={addStep}><Plus size={15}/>增加步骤</button></div><div className="workflow-steps">{editor.steps.map((step, index) => <StepEditor key={`${step.id}-${index}`} step={step} index={index} actions={actions} onChange={(next) => updateStep(index, next)} onRemove={() => setEditor((value) => ({ ...value, steps: value.steps.filter((_, itemIndex) => itemIndex !== index) }))}/>)}</div><div className="editor-footer"><p>P0/P1 自动执行；P2–P4 运行时暂停。保存计划只代表配置已写入，不代表步骤已完成。</p><button onClick={save} disabled={busy || !editor.title.trim() || !editor.goal.trim() || editor.steps.length === 0}><FloppyDisk size={17}/>{busy ? "处理中…" : "保存计划"}</button></div></section>}

    <section className="run-ledger"><div className="workflow-title"><div><span>RUN LEDGER</span><h3>运行记录</h3></div><b>只保留最近 30 条视图</b></div>{runs.slice(0, 10).map((run) => <article key={run.id}><span>{run.startedAt?.slice(0,19).replace("T"," ")}</span><b>{run.planTitle}</b><i className={run.status}>{run.status}</i><small>{run.steps.filter((step) => step.status === "completed").length}/{run.steps.length} 步</small></article>)}</section>
  </section>;
}
