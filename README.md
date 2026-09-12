# dsh-openrouter-models — add any OpenRouter model to DeepSeek Harness

The [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) web GUI
does not read OpenRouter's live model list. It ships a **static catalog
snapshot** inside the installed model library (`@earendil-works/pi-ai`,
file `dist/providers/data/openrouter.json`). So any model added to OpenRouter
after your package was built never shows up in the picker. That includes
brand-new releases and everything under the unofficial
[`stealth/*`](https://openrouter.ai/models?max=100&order=newest) namespace.

Measured on `@deepseek-ai/dsh@0.1.1-rc.2` / `@earendil-works/pi-ai@0.82.1`:
**276** bundled OpenRouter models vs **421+** live (and climbing).

This repo shows how to add missing models by hand. It documents the one
non-obvious trap (`reasoningEfforts` — without it you get no Effort picker).
And it ships a zero-dependency script that writes correct YAML for you from
OpenRouter's live API.

## Why "Fetch available models" doesn't help

For known providers (like the built-in OpenRouter route), model discovery
**short-circuits to the installed catalog**. It returns the same 276 bundled
entries and never touches the network. Live fetching only happens for
*custom* providers, where you typed the base URL yourself.

## Adding a missing model

Pick either path:

**A. Settings → Models (GUI).** On the **OpenRouter** row, expand
*Customized settings* and add a model entry (id, display name, context window,
max output tokens). Or create a *custom provider* with base URL
`https://openrouter.ai/api/v1`, API `openai-completions`, and the model's exact
id. A custom provider's Fetch button does hit the live endpoint, so you can
pick the model from the real list.

**B. Edit `~/.dsh/settings.yaml`.** Add an entry under
`llm-pi-ai.providers.openrouter.models`. Changes are picked up on the next
request. No restart needed.

## The trap: hand-added models have no Effort picker

The composer's **Effort** menu only appears when the model entry lists its
reasoning levels under `reasoningEfforts`. Leave it out and DSH treats your
model as non-reasoning. It does this silently, even if the model thinks by
default. A hand-added entry has no twin in the installed catalog to inherit
that capability from.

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

So for [stealth/ox-alpha](https://openrouter.ai/stealth/ox-alpha), which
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

The script queries the **live** directory. It matches by id substring (an exact
id ⇒ a single result). It reads `contextWindow`/`maxTokens` from the endpoint
data. And it turns `reasoning.supported_efforts` into schema-valid
`reasoningEfforts`. Non-reasoning models get an explicit "omit" comment.
Requires Node 18+.

```console
node scripts/openrouter-to-dsh.mjs <query> [--all]
```

## Notes & caveats

- **Churn is real.** While writing this repo the live count moved 421 → 422,
  and a free model that was listed before disappeared. `stealth/*` listings in
  particular can vanish overnight. When they do, your entry starts returning
  "model not found". That's the price of day-one access.
- **Other gateways:** if you add models under a *custom* provider whose URL
  isn't recognized, you may also need `compat.thinkingFormat` (e.g. `deepseek`,
  `openrouter`) so efforts are sent correctly. Catalog routes like `openrouter`
  detect this on their own.
- Tested against DeepSeek Harness `0.1.1-rc.2` (`@earendil-works/pi-ai`
  `0.82.1`) on macOS. Newer releases may bundle a fresher catalog. But the
  snapshot approach guarantees this problem comes back.

## Filed upstream

- [deepseek-harness discussion #4071](https://github.com/deepseek-ai/deepseek-harness/discussions/4071) — feature request: show `reasoningEfforts` per model in Settings → Models, and let discovery fall back to the live listing. (Draft: [`upstream-issues/deepseek-harness-issue.md`](upstream-issues/deepseek-harness-issue.md))
- [earendil-works/pi issue #8497](https://github.com/earendil-works/pi/issues/8497) — catalog drift and the `stealth/*` exclusion. (Draft: [`upstream-issues/earendil-pi-catalog-issue.md`](upstream-issues/earendil-pi-catalog-issue.md))

## Experience Gained

- Found why a desktop AI harness could not see 145+ live OpenRouter models:
  its provider discovery short-circuits to a static catalog snapshot inside an
  installed library (276 bundled vs 421+ live). Measured on exact package
  versions, not assumed.
- Worked out the `reasoningEfforts` schema from the harness's own
  profile-resolution code. Documented the silent failure it causes (a
  hand-added model gets no Effort picker and is treated as non-reasoning),
  with the exact rule for every level.
- Shipped a zero-dependency Node script that queries OpenRouter's live
  directory and writes schema-valid YAML for any model. Filed both findings
  upstream with reproducible drafts.
