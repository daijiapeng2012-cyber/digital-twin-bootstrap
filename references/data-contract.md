# Local data contract

- `sources`: origin and usage permission.
- `evidence`: source excerpts, observations, or user answers.
- `claims`: current interpretations linked to evidence.
- `claim_evidence`: support or contradiction links.
- `goals`, `preferences`, `decisions`, `feedback`, `outcomes`: evolving personal state.
- `agent_runs`, `evaluations`: auditable operation and regression evidence.
- `integrations`: external capability state and readback evidence.

Never collapse evidence and claims. Evidence may remain valid when a claim becomes disputed or superseded.

Every evidence item needs source, authorship, verification, consent, sensitivity, and creation time. Prefer stable locators: path plus hash, URL plus retrieval time, record ID, or interview turn. Claims need confidence from 0 to 1 and linked evidence. Calibrate using quality, independence, recency, context, and validation—not persuasive wording.

The initializer creates `intake/profile.json`, `intake/sources.jsonl`, and `intake/golden-tasks.json`. Copying a file does not authorize ingestion. Keep credentials outside the database and repository.

Record consent and retention before bulk ingestion. Deletion must identify sources, evidence, dependent claims, backups, and replicas. Do not claim deletion from unchecked systems. Keep the canonical store portable as SQLite plus UTF-8 JSON/JSONL; derived indexes may be rebuilt.
