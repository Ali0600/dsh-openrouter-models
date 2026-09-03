# dsh-openrouter-models — add any OpenRouter model to DeepSeek Harness

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)'s web GUI
does not read OpenRouter's live model directory. It ships a **static catalog
snapshot** baked into the installed model library (`@earendil-works/pi-ai`,
file `dist/providers/data/openrouter.json`), so any model added to OpenRouter
after your package build — brand-new releases, and everything under the
unofficial [`stealth/*`](https://openrouter.ai/models?max=100&order=newest)
namespace — never shows up in the picker.

Measured on `@deepseek-ai/dsh@0.1.1-rc.2` / `@earendil-works/pi-ai@0.82.1`:
**276** bundled OpenRouter models vs **421+** live (and climbing).

This repo explains how to add missing models by hand, documents the one
non-obvious trap (`reasoningEfforts`, without which you get no Effort picker),
and ships a zero-dependency script that generates correct YAML for you from
OpenRouter's live API.

## Why "Fetch available models" doesn't help

For known providers (like the built-in OpenRouter route), the harness's model
discovery **short-circuits to the installed catalog** — it returns the same 276
bundled entries and never touches the network. Live fetching only happens for
*custom* providers where you typed a base URL yourself.

## Adding a missing model

Pick either path:

**A. Settings → Models (GUI).** On the **OpenRouter** row, expand
*Customized settings* and add a model entry (id, display name, context window,
max output tokens). Alternatively create a *custom provider* with base URL
`https://openrouter.ai/api/v1`, API `openai-completions`, and the model's exact
id — a custom provider's Fetch button does hit the live endpoint, so you can
pick the model from the real list.

**B. Edit `~/.dsh/settings.yaml`.** Append an entry under
`llm-pi-ai.providers.openrouter.models`. Changes are picked up per request;
no restart needed.

## The trap: hand-added models have no Effort picker

The composer's **Effort** menu only renders when the model entry declares its
reasoning levels via `reasoningEfforts`. Omit it and DSH treats your model as
non-reasoning — silently, even if the model thinks by default (a hand-added
entry has no installed-catalog twin to inherit capability from).

Schema rules (from `dsh-llm-pi-ai`'s profile resolution):

```yaml
reasoningEfforts:
  low: low        # key = selectable level, value = wire spelling
  high: high      # sent as reasoning.effort on OpenRouter-format routes
```

| Rule | Detail |
|---|---|
| Allowed keys | `off minimal low medium high xhigh max` |
| Values | the wire string dispatched to the provider |
| Omitted level | pinned **unsupported** — declare every level the model accepts |
| Empty value | only allowed for `off:` (= supported, send nothing); any other level must be non-empty |
| `reasoningEfforts: false` | force non-reasoning |

So for [stealth/ox-alpha](https://openrouter.ai/stealth/ox-alpha) — which
OpenRouter says supports efforts `max`/`high`/`low` (default `max`):

```yaml
        - id: stealth/ox-alpha
          name: Ox Alpha
          contextWindow: 1048576
          maxTokens: 131072
          reasoningEfforts:
            low: low
            high: high
            max: max
```

## Let the script write it

```console
$ node scripts/openrouter-to-dsh.mjs ox-alpha
# 1 of 1 match(es) for "ox-alpha" — paste under
# llm-pi-ai: providers: openrouter: models:   in ~/.dsh/settings.yaml

        - id: stealth/ox-alpha
          name: "Ox Alpha"
          contextWindow: 1048576
          maxTokens: 131072
          # OpenRouter default effort: max
          reasoningEfforts:
            max: max
            high: high
            low: low
```

The script queries the **live** directory, matches by id substring (exact id ⇒
single result), derives `contextWindow`/`maxTokens` from the endpoint data, and
translates `reasoning.supported_efforts` into schema-valid `reasoningEfforts`.
Non-reasoning models get an explicit "omit" comment. Requires Node 18+.

```console
node scripts/openrouter-to-dsh.mjs <query> [--all]
```

## Notes & caveats

- **Churn is real.** While writing this repo the live count moved 421 → 422 and
  a previously listed free model disappeared. `stealth/*` listings especially
  can vanish overnight; when they do, your entry starts returning
  "model not found". That's the price of day-one access.
- **Other gateways:** if you add models under a *custom* provider whose URL
  isn't recognized, you may also need `compat.thinkingFormat` (e.g. `deepseek`,
  `openrouter`) so efforts dispatch correctly. Catalog routes like `openrouter`
  detect this automatically.
- Tested against DeepSeek Harness `0.1.1-rc.2` (`@earendil-works/pi-ai`
  `0.82.1`) on macOS. Newer releases may bundle a fresher catalog — but the
  snapshot approach guarantees this problem recurs.

## Filed upstream

- [deepseek-harness discussion #4071](https://github.com/deepseek-ai/deepseek-harness/discussions/4071) — feature request: expose `reasoningEfforts` per model in Settings → Models; let discovery fall back to the live listing. (Draft: [`upstream-issues/deepseek-harness-issue.md`](upstream-issues/deepseek-harness-issue.md))
- [earendil-works/pi issue #8497](https://github.com/earendil-works/pi/issues/8497) — catalog drift and the `stealth/*` exclusion. (Draft: [`upstream-issues/earendil-pi-catalog-issue.md`](upstream-issues/earendil-pi-catalog-issue.md))

## Experience Gained

- Diagnosed why a desktop AI harness could not see 145+ live OpenRouter
  models: its provider discovery short-circuits to a static catalog snapshot
  baked into an installed library (276 bundled vs 421+ live), measured on
  exact package versions rather than assumed.
- Reverse-engineered the `reasoningEfforts` schema from the harness's own
  profile-resolution code and documented the silent failure it causes - a
  hand-added model gets no Effort picker and is treated as non-reasoning -
  with the exact rule for every level.
- Shipped a zero-dependency Node script that queries OpenRouter's live
  directory and emits schema-valid YAML for any model, and filed both findings
  upstream with reproducible drafts.
