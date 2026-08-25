# Local Twin Console

A privacy-safe, local-first digital-twin workbench template.

## Included

- Overview, task, Agent, memory, system, and workflow views
- Browser speech input and synthesis; raw audio is not stored by this application
- P0-P4 permission classification and explicit task-draft confirmation
- Evidence-aware local Vault readback through `TWIN_VAULT`
- Editable workflow plans with manual and daily schedules
- Optional DeepSeek streaming chat through `DEEPSEEK_API_KEY`
- Optional DeepSeek Harness P1 summaries through `HARNESS_ORIGIN`
- Target-bound, expiring, single-use P2 approval with SHA-256 readback
- Optional allowlisted Feishu text bridge

## Run

```bash
npm install
npm test
npm run build
TWIN_VAULT=/path/to/your/local-vault npm start
```

The server binds only to `127.0.0.1`. `TWIN_PORT` changes the preferred starting port. If occupied, the launcher scans the next 39 ports.

## Data boundary

No runtime data is committed. The repository ignores `data/`, SQLite files, JSONL logs, bridge state, sandbox output, `.env`, build output, and dependencies. Keep canonical evidence and credentials outside this repository. The sample starts in an `unavailable` state until the owner supplies a compatible local Vault.

The model provider and browser speech service may process text or audio under their own policies when enabled. External writes and messages remain separate permissions and require explicit authorization.
