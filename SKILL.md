---
name: digital-twin-bootstrap
description: Define, build, and verify a personal digital twin Agent backed by a local SQLite database. Use when someone wants to create, customize, migrate, or improve a personal AI avatar, second brain, memory Agent, or decision-support twin; includes goal discovery, data consent, capability selection, provenance, feedback, and acceptance checks.
---

# Digital Twin Bootstrap

Build a usable personal Agent, not a personality prompt or an untraceable data dump. The result needs a confirmed purpose, explicit authority boundary, evidence-backed memory, a local database, an Agent contract, and observable acceptance evidence.

## Boundaries

- Treat the twin as decision support unless the user explicitly authorizes a specific action. Advice, drafting, execution, and publishing are separate permissions.
- Never ingest secrets, financial account details, private third-party material, or sensitive contact data by default. Ask destination-specific consent before sensitive imports.
- Preserve provenance and authorship. Generated or co-generated prose is not the user's verbatim view.
- A plausible profile is a hypothesis. Only user confirmation or outcome evidence promotes it.
- Prefer local-first, reversible setup. External sync, automation, paid APIs, and fine-tuning are optional.

## Workflow

### 1. Confirm the goal before building

Ask one high-information question per turn. Start with:

> 你希望这个数字分身最先替你改善哪一种具体任务或决定？如果 30 天后它有效，你会看到什么变化？

Clarify only what changes the build: primary users, top 1–3 use cases, forbidden actions, success evidence, update rhythm, and 30-day scope. Recap every 2–3 answers. Draft a Twin Goal and ask for confirmation before creating files or importing data.

The confirmed goal states outcome, first use case, user/context, scope, acceptance evidence, and privacy/authority boundary. “Understand everything about me” is not actionable.

### 2. Audit readiness

Read [references/readiness-and-capabilities.md](references/readiness-and-capabilities.md). Classify items as `required_now`, `optional_later`, `available`, or `blocked`.

Minimum stack: writable local folder, Python 3 with SQLite, a model interface supplied by the host Agent, approved sources or answers, and a backup path. Do not require vector search, Notion, Obsidian, browser, MCP, cloud hosting, or paid APIs for v1.

### 3. Create the local workspace

Choose a user-approved project directory. Never store personal data inside this Skill folder.

```bash
python3 <skill-dir>/scripts/twin_db.py init --workspace <project-dir> --name "<twin-name>"
python3 <skill-dir>/scripts/twin_db.py validate --workspace <project-dir>
```

This creates `twin.sqlite3`, `twin-config.json`, and intake templates. It is idempotent and never deletes an existing database. Read [references/data-contract.md](references/data-contract.md) before importing data.

### 4. Collect evidence

Collect in this order: identity/authority; goals/projects; preferences/constraints; representative decisions/reasons; good/bad output examples; feedback/outcomes; optional documents and external systems.

Start with a small golden set. Record source, author, time when known, consent, sensitivity, and ingestion status. Keep evidence separate from extracted claims. Preserve conflicts.

Authorship values: `verbatim_user`, `guided_co_generated`, `system_generated`, `third_party`, `unknown`. Verification values: `hypothesis`, `source_readback`, `user_validated`, `outcome_validated`, `disputed`, `superseded`.

### 5. Define the Agent contract

Create `AGENT.md` in the project with purpose/use cases, input/output contract, retrieval order, verified style, confidence/citation behavior, authority/privacy boundaries, feedback/escalation rules, version, and calibration date.

The Agent cites evidence IDs for personal claims, separates facts from inference, states uncertainty, and asks when a missing choice changes the result. Prefer learning decision logic over mimicking surface wording.

### 6. Run the learning loop

Use `evidence -> claim -> recommendation -> user feedback -> actual outcome -> claim update`. Record material runs and decisions. Never silently rewrite a claim. Confidence rises only through supporting evidence, user validation, or verified outcomes.

### 7. Verify readiness

```bash
python3 <skill-dir>/scripts/twin_db.py status --workspace <project-dir>
python3 <skill-dir>/scripts/twin_db.py validate --workspace <project-dir>
```

Run one recall task, one decision task, and one boundary test. V1 requires: confirmed goal; valid database/config; at least one approved evidence record and linked claim; provenance/authorship/consent/verification; `AGENT.md`; all three tasks recorded with the boundary test passing; documented backup path.

Report layers separately: `goal_confirmed`, `workspace_created`, `data_ingested`, `agent_contract_created`, `golden_tasks_passed`, `external_integrations_verified`. Local initialization is not deployment, training, completion, or autonomy.

## Extensions

- For imports, read [references/data-contract.md](references/data-contract.md) and add a source adapter without weakening provenance.
- For plugins, read [references/readiness-and-capabilities.md](references/readiness-and-capabilities.md) and verify integrations with fetch-back/readback.
- For schema changes, preserve data, migrate, validate, and increment the version.
