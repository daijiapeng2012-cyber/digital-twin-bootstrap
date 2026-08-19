# Readiness and capability map

| Area | Required decision | Default |
|---|---|---|
| Purpose | first task and 30-day outcome | one narrow use case |
| User | self, team, audience, or clients | self only |
| Authority | advise, draft, execute, publish | advise and draft |
| Data | approved sources and exclusions | explicit allow-list |
| Privacy | sensitivity, retention, deletion | local and private |
| Model | host Agent or API | host Agent |
| Memory | structured facts and evidence | SQLite |
| Cadence | manual, daily, weekly | manual |
| Evaluation | three golden tasks | required |
| Portability | backup/export destination | local export folder |

## Capabilities

Core v1: goal/authority charter; SQLite memory; evidence and claim provenance; goals, preferences, decisions, feedback, outcomes; Agent contract; golden-task evaluation; run audit; portable export.

Optional: full-text search; Markdown/JSON/CSV/chat importers; Obsidian view; Notion collaboration; vector search; speech, image, calendar, mail, browser, messaging; scheduled reflection; local or hosted model routing.

Add an option only when the goal needs it. For each integration record purpose, data accessed/written, authentication method, cost, failure mode, revocation path, and readback test.

States: `required_now` is necessary for v1; `optional_later` is deferrable; `available` means observably verified; `blocked` names a missing required condition. Configuration or a creation receipt is not verification. A write integration needs create/update, record fetch-back, and a final query or public readback as appropriate.
