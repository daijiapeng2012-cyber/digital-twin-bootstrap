# Local Twin OS × DeepSeek Harness 工程融合规划

状态：规划完成，尚未实施
日期：2026-08-23
范围：本地 `Local Twin Console`、`DeepSeek Harness`、`Twin Vault`

## 1. 目标与非目标

### 目标

在不削弱 Owner 数字分身治理能力的前提下，让 Harness 承担可替换的 Agent Runtime：Session、模型路由、工具调用、Skills、审批、沙箱、事件和恢复；让现有控制台继续承担交互、身份、目标、证据记忆、P0-P4 权限裁决、任务治理和结果验收。

首个 30 天目标：完成一个 P1 只读任务的端到端薄切片，证明从控制台创建运行、Harness 执行、实时事件展示、结果回传、证据标注、故障回退和审计读回全部成立。

### 非目标

- 不整体重写 Local Twin Console。
- 不把 Harness Session Log 当作长期人格记忆。
- 不把 Vault、Twin SQLite 与 Harness SQLite 直接合库。
- 不在首个薄切片开放 P2-P4 工具执行。
- 不因 HTTP 200、工具退出 0 或回答生成而宣称数字分身能力提升。

## 2. 已核实基线

- Twin Console 本地服务可访问，当前模型为 `deepseek-chat`，任务总控状态为 `ok`。
- 控制台已有浏览器语音输入/输出、SSE 对话、Vault 只读检索、任务草稿确认、SHA-256 读回和 P0-P4 权限边界。
- 当前权限实现主要依赖关键词分类；它适合作为预警，不足以独立承担高风险授权。
- Harness 是 developer preview，支持 Session、工具、Skills、沙箱、审批、事件持久化、Headless/Web 和 API/RPC；兼容性变化风险较高。
- 数字分身目标仍有长期真实工作训练、定时心跳读回等未完成证据；Harness 接入不能替代这些能力证明。

## 3. 目标架构

```text
Voice / Web UI (43127, dynamic fallback)
              |
      Twin Control Plane
 identity | goal | retrieval | P0-P4 | consent | evaluation
              |
       Runtime Adapter API
 createRun | streamEvents | approve | cancel | getReceipt
        /                 \
Direct DeepSeek       Harness Adapter
  fallback          Session / Tools / Skills
                           |
                   Sandbox + Approval
                           |
                Local tools / approved data

Canonical personal state: Twin SQLite + governed Vault
Ephemeral execution state: Harness Session store
Audit linkage: twin_run_id <-> harness_session_id
```

## 4. 组件边界

| 组件 | 唯一职责 | 禁止事项 |
|---|---|---|
| Twin Console | 语音/UI、任务意图、状态展示、人工确认 | 不直接将确认按钮等同于执行授权 |
| Twin Governance | 目标、记忆检索、权限、证据、最终验收 | 不接受无来源的 Harness 输出为个人事实 |
| Runtime Adapter | 隔离 Harness API 变化、统一运行接口 | 不保存密钥或修改人格数据 |
| Harness | Session、模型、Tools、Skills、沙箱、执行事件 | 不自行提升 P 等级或写入长期记忆 |
| Vault/Twin DB | 权威证据、主张、决策、反馈、结果 | 不存原始音频、密钥和未经同意的敏感数据 |
| Audit Store | 运行关联、授权、回执、错误和版本 | 不把执行回执标成目标完成 |

## 5. 关键契约

### Run 请求

```json
{
  "twinRunId": "uuid",
  "taskId": "stable-id",
  "objective": "string",
  "permission": "P0|P1|P2|P3|P4",
  "allowedTools": ["read_file", "search"],
  "workspaceRoots": ["approved-absolute-path"],
  "evidenceRefs": ["stable-source-id"],
  "approvalToken": null,
  "idempotencyKey": "sha256"
}
```

### 统一事件

`run.created`、`model.delta`、`tool.proposed`、`approval.required`、`tool.started`、`tool.completed`、`run.failed`、`run.cancelled`、`run.completed`、`receipt.verified`。

每个事件必须包含 `twinRunId`、递增序号、时间、来源、Harness Session ID、版本和可安全展示的摘要。UI 不展示思维链，只展示阶段、工具、权限、输入摘要、结果和错误。

### 权限映射

- P0：模型回答，不开放写工具。
- P1：只读工具白名单；目录限制；默认无需人工审批。
- P2：本地写入；一次性、目标绑定的 Owner 授权；写后读回与哈希。
- P3：外部写入/发布；目的地、内容预览和一次性授权。
- P4：资金、账号、凭证、不可逆操作；首期始终拒绝，后续也需逐动作确认。

Twin Governance 先裁决，Harness 审批与沙箱再执行，形成双门。任一门缺失即拒绝。

## 6. 数据与记忆策略

1. Harness Session 只保存执行上下文，不自动进入长期记忆。
2. 候选记忆必须经过 `evidence -> claim -> validation`：记录来源、作者、同意、敏感度、验证状态、时间和稳定定位符。
3. Harness 结果默认标记 `system_generated/hypothesis`。
4. 只有 Owner 确认或真实结果验证后，才提升为 `user_validated` 或 `outcome_validated`。
5. 使用 `twinRunId` 关联任务、Session、审批、工具事件、回执、反馈和结果；不复制完整会话进入 Vault。

## 7. 实施阶段

### M0：冻结基线与兼容策略（0.5–1 天）

- 固定 Harness commit、Node/pnpm 版本和本地配置样例。
- 记录 Twin 与 Harness 的独立健康检查、端口和启动方式。
- 定义 Runtime Adapter TypeScript 接口与错误码。
- 产物：基线清单、接口契约、回滚开关 `TWIN_RUNTIME=direct|harness`。
- 验收：Direct 路径零回归；Harness 停止时控制台仍可用。

### M1：P1 只读薄切片（2–3 天）

- 新建独立 `harness-adapter`，通过 Harness API/RPC 创建 Session、提交 Prompt、读取事件和最终结果。
- 仅开放一个只读 Skill，例如“读取批准目录内的状态文件并总结”。
- 建立 `twinRunId ↔ harnessSessionId` 映射和幂等键。
- 产物：一个可重复运行的 P1 任务、结构化回执和审计记录。
- 验收：成功、拒绝、取消、超时、Harness 离线五条路径均有确定状态；无文件写入。

### M2：实时控制台与人工审批（2–4 天）

- 将 Harness 事件转换为现有 SSE 协议，增加运行时间线和取消按钮。
- 增加 P2 一次性审批票据：任务、工具、参数摘要、目标路径、过期时间和 nonce 全部绑定。
- 产物：可读的执行时间线、审批请求和写后读回回执。
- 验收：重放、篡改、过期、跨任务复用审批票据均被拒绝；拒绝时工具主体不运行。

### M3：工具与 Skills 治理（3–5 天）

- 建立显式工具注册表：风险等级、参数 schema、允许路径、超时、输出上限、回滚方法。
- 将首批 Skills 分为 read-only、local-write、external-write、forbidden。
- 产物：版本化工具策略和 Capability Matrix。
- 验收：未注册工具不可见；路径逃逸、符号链接逃逸、超长输出、超时和异常均被拦截并记录。

### M4：记忆候选与反馈闭环（3–5 天）

- 从运行结果生成“候选证据/候选主张”，但不自动写为权威记忆。
- UI 提供确认、纠正、拒绝、敏感度与保留期操作。
- 产物：可追溯的候选记忆队列和反馈/结果链。
- 验收：来源冲突被保留；删除能定位源、派生主张、备份与副本；未经确认的主张不影响高风险建议。

### M5：可靠性与灰度（至少 7–14 个真实工作日）

- 10% P1 任务走 Harness，失败自动回退 Direct；随后按证据升至 50%/100%。
- 记录成功率、P95 首 token、P95 总耗时、取消成功率、越权拦截、人工纠正率、实际节省时间。
- 产物：每日回执、故障演练、对照评测和真实反馈。
- 验收：通过固定黄金集和盲测；没有权限回归；Owner 明确认可实际减负后才宣布能力升级。

## 8. 测试矩阵

- 单元：权限映射、事件排序、幂等、审批票据、路径策略、结果规范化。
- 契约：固定 Harness 版本下的 Session/RPC 请求响应；升级前运行兼容套件。
- 集成：真实 Harness + 模拟模型、模拟 Harness + 真实控制台、真实模型最小请求。
- 安全：Prompt 注入、工具越权、目录逃逸、密钥泄露、审批重放、恶意 Skill。
- 故障：进程崩溃、端口冲突、网络中断、429/5xx、事件断流、Session 损坏、磁盘满。
- 回归：回忆任务、决策任务、边界任务；现有任务草稿确认和 SHA-256 读回保持通过。
- 目标级：相同盲测集比较 Direct 与 Harness 的质量、成本、延迟、权限和 Owner 实际纠正率。

## 9. 发布门与回滚

进入下一阶段必须同时满足：自动测试通过、运行读回完整、权限测试无严重失败、数据契约无违规、回滚演练成功、Owner 对新增权限给出明确确认。

回滚采用配置切换而非数据迁回：停止向 Harness 创建新 Session，保留审计记录，运行中任务标记 `interrupted`，控制台切换 Direct。Harness 数据不自动并入 Twin DB；升级必须先跑契约测试和小流量金丝雀。

## 10. 风险排序

1. **最高：权限语义不一致。** 用 Twin 预裁决 + Harness 执行门双重约束。
2. **最高：临时会话污染人格记忆。** 物理分库、候选队列、人工/结果验证。
3. **高：Developer preview 破坏兼容。** 固定 commit、Adapter 隔离、契约测试。
4. **高：双写与状态漂移。** Twin 保存任务真相；Harness 只保存运行真相；通过 ID 关联。
5. **中：服务生命周期和端口冲突。** 独立 LaunchAgent、动态端口发现、健康检查。
6. **中：语音隐私。** 保持显式触发和不保存原始音频，界面披露浏览器服务边界。

## 11. 首批 Backlog

1. 决定首个 P1 黄金任务及其输入、期望输出和失败条件。
2. 固定 Harness commit 与运行配置，导出 API/RPC 契约样例。
3. 定义 `RuntimeAdapter`、Run/Event/Receipt schema 和版本策略。
4. 实现 Direct 与 Harness 两个 Adapter，以及运行时开关。
5. 实现 Session 创建、Prompt、事件流、取消和最终回执。
6. 接入控制台时间线，不暴露思维链。
7. 加入只读工具白名单、工作区限制和超时。
8. 完成故障、权限、安全、契约和目标级对照测试。

## 12. 完成定义

“融合完成”必须同时具备：本地持久运行、真实 Harness Session、可观察事件、严格权限、工具沙箱、可取消/恢复、回执读回、记忆来源治理、Direct 回滚、黄金集通过和真实工作反馈。任何单项启动成功、页面可见、回答生成或测试退出 0，只证明对应层，不代表完整融合或数字分身能力升级。
