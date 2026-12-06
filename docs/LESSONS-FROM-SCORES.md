# Lessons from scor.es (Oct–Dec 2026)

scor.es aggregates ~110 public benchmark series into one score per model. Two problems cost us the most time. Both will come back here: in the contender schema now (phase 1), and in the aggregator later.

## 1. Model identity: one name per model

Every source names models differently: `gpt-6-astra-high`, `GPT-6 Astra (Codex)`, `Claude Haiku 4.5 (latest)`, `nova-pro-v1:0`, `qwen4-35b-a3b`. Without a single identity table, results get split across duplicates and models silently lose evidence. Our first engine (built by another agent) had no such table. It dropped models and put a Flash model on top.

Rules we ended up with (the owner decided each one):

- **Models.dev is the base.** The identity and its display name are the maker's own Models.dev entry, not OpenRouter's or the source's label. If Models.dev has no base model, nothing is merged or renamed automatically; it goes to review.
- **Models.dev is not a deletion filter.** It misses many models, especially open-weight ones, and lists others under another name. Never mass-delete what is not there.
- **Effort is configuration, not identity.** Words like low/high/max/ultra/thinking or a budget, within one maker, map to the base model. Record them as `settings` in the contender.
- **Numbers and dates make a different model.** "DeepSeek V4.1 Flash 1017" ≠ "DeepSeek V4.1 Flash". "Gemma 4 31B IT" (instruction-tuned) ≠ "Gemma 4 31B" (base). This is the `snapshot` field.
- **Keep product-name words when the maker lists them.** Pro, Max and Ultra stay in the name (GPT-5 Pro, Qwen3 Max).
- **Pointers are not models.** Undated "latest" pointers, routers, "auto" and fallback selectors never get a result: you cannot know what answered. Reject them in `validate`. Our regex was `\blatest\b` (unless followed by a date), plus `router`, `auto`, `pareto` and `fallback`.
- **A harness is an interface, not a model.** "(Codex)" or "Claude Code (Opus 5.5)" is `interface: agent:…`, never part of the model ID.
- **Use an alias table with reversible redirects.** Technical ids and lowercase spellings point to one identity. Back up before merging.
- **The owner's corrected display name wins over the source's label,** and a rename must reach the generated site.
- **Unknown names in imported leaderboards are skipped, not auto-created.** Auto-creating flooded us with junk identities. For this project, `validate` should say "unknown model id; did you mean …" (fuzzy match against Models.dev) and fail.
- **Merges move the scale.** Merging duplicates gives a model more results and can shift everyone's score. Simulate before and after every merge.

## 2. Normalising values so they can be compared

- **Never add or average raw numbers.** Sources mix % correct, 0–1 fractions, 0–100 scores, Elo, dollars and seconds. Detect the kind of value per series (for example, a value above 1 in a bounded 0–1 series means it was a percentage).
- **Indices get rescaled.** Artificial Analysis once changed its index: a top model went from 40 to 30, while models not re-evaluated kept the old, higher value. Store the source's version with each value, and never compare values across versions.
- **Min-max and z-scores break** when one benchmark is saturated (everyone near 100%) and another only tests frontier models. We switched to a 2-parameter item-response model, the method behind Epoch's ECI. It estimates each benchmark's difficulty and slope from the models it shares with other benchmarks, so everything lands on one latent scale.
  - **What this means for the aggregator:** Bradley–Terry plus anchors is the pairwise version of the same idea. The models two rankings share are the bridge between them. With too few shared anchors, two rankings cannot be compared; say so instead of producing a number.
- **Thin evidence must not reach the top.** We shrink a model with few results toward a general factor, so 1–2 results cannot put it first. For a new model with fewer than 5 results we use a "peer anchor": the same maker's nearest well-measured model, plus the gap on the tests both took.
  - **What this means here:** show intervals, and rank on the lower bound or mark the model as provisional.
- **Stale series:** a benchmark that has not tested a new model for 90 days is dropped, because otherwise it freezes old models in place. A value that a source temporarily removes is carried forward for at most 7 days, then expires.
- **Validate against an external reference.** We check our order against Epoch's ECI (Spearman 0.987). The aggregator should have a similar sanity check, so that a change of method that reorders the top is visible before it ships.
- **Simulate before the top changes.** Any change that would move the top 3 is shown to the owner with the before and after first. Users notice when the top changes overnight with no visible reason.

## What to do with this now (phase 1)

- `contender` = Models.dev id + snapshot + interface + provider + settings already follows these rules. Make `validate` enforce them: reject pointers and routers, reject unknown ids with a suggestion, and require effort in `settings`, not in the id.
- Each result records the unit and the source version.
- Keep an `aliases.yaml` (or similar) in the registry from the start.
