# ADR 0001: Skills and the harness: boundaries

- Status: accepted (v0.59.0, 2026-12-08)
- Context: the AI Engineering Blueprint review of v0.58.0 (commit 366490709f), stages 0–3.

## Problem

AssetForge already has an MCP server and client, the Producer assistant, the **Agent Task** node, a node runner,
quality feedback and approval-gated mutation tools. Two gaps:

1. Inside a pipeline, an Agent Task used the external MCP tools it was given, and the terminal when enabled,
   **without any approval**. A node set to "all enabled servers" also gained every server enabled later. A
   project received from someone else could carry such a node with any task text.
2. AI steps were prompts with no versioned contract: nothing checked their output before it was used and
   nothing recorded why a run was accepted or refused.

## Decision

**Skill = a versioned instruction with a contract.** A skill is `resources/skills/<id>/` with `skill.json`
(id, semver version, title, summary, risk class, capabilities, input, output kind, policy), `prompt.md` and
`fixtures/`. Schemas live in `src/shared/skillContracts.ts` (Zod).

**Harness = the code that runs a skill the same way every time** (`src/main/engine/skillHarness.ts`):

| Gate | Rule |
| --- | --- |
| Registry | Only skills shipped with the app (`resources/skills`), only ids on `SKILL_ALLOWLIST`. Bad schema, id ≠ folder name, duplicate id, symbolic link, a path outside the skill folder or an oversized file → not loaded. No download, no loading from a project. |
| Decision | R0 (read-only) runs. R1 write, R2 paid/external, R3 terminal / Unreal / external MCP writes, R4 delete / publish need an approval for every run; this version has no approval flow for skills, so they do not run (fail closed). A capability outside the risk class's set is refused. |
| Context | Read-only project data only: Project Bible, the asset, pipelines, which services are connected. No tools, files, network or terminal. |
| Limits | `timeoutSec`, `maxTokens`, `maxUsd` from the manifest. Over budget → result refused. |
| Validation | Output schema + semantic validator (`src/main/engine/skillValidators.ts`): ids must exist in the project, values in range, consistent fields. Facts the code can compute (a pipeline's services) are computed, not taken from the model. |
| Record | Every run, accepted or refused, appends a `SkillRunRecord` (skill id + version, decision, reason, input hash, time, cost, validation) to `<project>/jobs/skill-runs.jsonl`. |

**Agent Task permission** (`src/main/agent/trust.ts`): a node that would use external MCP tools or the
terminal needs a permission bound to sha256(project folder, engine, task text, pre-check skill, terminal flag,
the resolved servers with their command/url). Permissions live in the user's app data, never in the project.
The desktop asks once when a run or a batch starts there (`run:start`, `batch:start`); runs started from the
web, the cloud or by the assistant are never asked and fail before the agent starts. Granting
and removing are owner-only (`src/main/web/policy.ts`).

**Agent Task harness** (in the executor): permission gate → optional pre-check skill (`asset-intake`; a
blocking gap stops the step before the paid agent runs) → quality feedback sanitized and size-limited →
output files accepted only inside the step folder, with known types and size limits; a link out of the folder
stops the step. The node's `HarnessRecord` (policy, skill record, output check) is saved in the job.

## Shipped skills

`asset-intake` and `pipeline-selection`, both R0 with `read_project` (+ `propose_pipeline`). They are used by
the Producer and MCP clients (`list_skills`, `run_skill`, additive to the frozen MCP API) and, for
`asset-intake`, as the Agent Task pre-check.

## Not done (yet)

- No approval flow for R1+ skills, so none ships. `unreal-delivery-review` and `agent-output-contract` wait for
  the pilot.
- No paid pilot runs were made: they need the owner's OK and credits. Metrics to collect then: first-pass
  rate, human fix minutes, retries, spend, wrong tool calls, validator rejections.
- No second scheduler, no general multi-agent framework, no dynamic skill download.

## Consequences

- Existing Agent Task nodes that use external tools or the terminal ask once on the desktop (or stop with a
  clear message elsewhere) after updating.
- New skills need: the folder, an allowlist entry, fixtures with a good and a bad output, and tests.
