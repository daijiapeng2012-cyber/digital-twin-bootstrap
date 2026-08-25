# Digital Twin Bootstrap

A local-first Codex Skill for defining, building, and verifying a personal digital-twin Agent with an auditable SQLite memory store.

## What it provides

- Goal and authority-boundary interview
- Privacy-aware source intake
- Evidence-backed claims with provenance and confidence
- Goals, preferences, decisions, feedback, and outcomes
- Agent run logs and golden-task evaluations
- Optional integration readiness checks
- Idempotent local SQLite workspace initialization
- Optional local web console with voice I/O, task dashboard, governed workflows, Harness readback, and one-time P2 sandbox approvals

The Skill does not include personal data, credentials, model keys, or a prebuilt personality profile.

## Workflow

![Digital Twin Bootstrap workflow](assets/workflow.svg)

The seven stages move from a confirmed, bounded goal to a verified Agent and an outcome-driven learning loop. Local initialization alone is not treated as a completed or autonomous digital twin.

## Local data structure

![Digital Twin local data structure](assets/data-structure.svg)

The database keeps raw evidence separate from derived claims, links every personal claim back to evidence, and records decisions, feedback, outcomes, Agent runs, evaluations, and external integration state.

## Install

Copy this repository into your Codex skills directory:

```bash
git clone https://github.com/daijiapeng2012-cyber/digital-twin-bootstrap.git ~/.codex/skills/digital-twin-bootstrap
```

Restart or refresh Codex so the Skill is discovered, then invoke:

```text
Use $digital-twin-bootstrap to help me define, build, and verify my personal digital twin with a local database.
```

## Initialize a workspace directly

Choose a separate directory for personal data. Do not store it inside the cloned Skill repository.

```bash
python3 scripts/twin_db.py init --workspace /path/to/my-twin --name "My Twin"
python3 scripts/twin_db.py validate --workspace /path/to/my-twin
python3 scripts/twin_db.py status --workspace /path/to/my-twin
```

Python 3 and its standard-library SQLite module are the only runtime requirements.

## Optional local console

The sanitized `console/` template contains the current workbench and runtime features without any personal database, task state, logs, credentials, or machine-specific paths.

```bash
cd console
npm install
npm test
npm run build
TWIN_VAULT=/path/to/your/local-vault npm start
```

The console binds to `127.0.0.1`, scans for a free port starting at `43127`, and keeps generated state under ignored `console/data/`. Model, Harness, and Feishu integrations are optional and configured only through local environment variables. See [console/README.md](console/README.md).

## Privacy model

- Explicit source allow-list and consent scope
- Evidence separated from derived claims
- Authorship and verification states retained
- Sensitive external integrations optional
- Advice, drafting, execution, and publishing treated as separate permissions
- Canonical data remains local and portable

See [SKILL.md](SKILL.md) for the operating workflow and [references/data-contract.md](references/data-contract.md) for the schema contract.

## Validation

```bash
python3 -m py_compile scripts/twin_db.py
python3 scripts/twin_db.py init --workspace /tmp/twin-test --name "Test Twin"
python3 scripts/twin_db.py validate --workspace /tmp/twin-test
```

## License

MIT. See [LICENSE](LICENSE).
