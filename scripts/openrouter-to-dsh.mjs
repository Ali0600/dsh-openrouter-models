#!/usr/bin/env node
/**
 * openrouter-to-dsh — generate a ready-to-paste DeepSeek Harness settings.yaml
 * model entry (including `reasoningEfforts`) for any model on OpenRouter's
 * LIVE model directory.
 *
 * Why: the DeepSeek Harness web GUI ships a static OpenRouter catalog snapshot
 * (inside @earendil-works/pi-ai), so models added to OpenRouter after your
 * package build never appear in the picker. You can add them by hand, but a
 * hand-added entry shows NO Effort control unless it declares
 * `reasoningEfforts` — which this script derives for you from OpenRouter's own
 * `reasoning.supported_efforts` metadata.
 *
 * Usage:
 *   node scripts/openrouter-to-dsh.mjs ox-alpha        # search by id substring
 *   node scripts/openrouter-to-dsh.mjs stealth/ox-alpha  # exact id -> single result
 *   node scripts/openrouter-to-dsh.mjs glm --all       # print every match
 *
 * Paste the emitted block under `llm-pi-ai.providers.openrouter.models:` in
 * ~/.dsh/settings.yaml (or add it via Settings -> Models on the OpenRouter
 * row's "Customized settings" area). Adjust indentation if you paste it into a
 * custom provider block instead.
 *
 * Zero dependencies; Node 18+ (uses global fetch).
 */

const OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models";

/** Canonical thinking levels DSH's `reasoningEfforts` schema accepts. */
const LEVELS = new Set(["off", "minimal", "low", "medium", "high", "xhigh", "max"]);

function usage(code = 0) {
	console.log(`usage: node ${process.argv[1].split("/").pop()} <query> [--all]
  <query>   case-insensitive substring (or exact id) of an OpenRouter model id
  --all     print every match instead of the best ones`);
	process.exit(code);
}

/** YAML-safe double-quoted scalar. */
const yq = (s) => JSON.stringify(String(s));

/** One model -> array of YAML lines at the standard provider-models indent. */
function emit(model) {
	const lines = [];
	const contextWindow = model.context_length;
	const maxTokens = model.top_provider?.max_completion_tokens ?? model.context_length;

	lines.push(`        - id: ${model.id}`);
	if (model.name) lines.push(`          name: ${yq(model.name)}`);
	if (Number.isFinite(contextWindow)) lines.push(`          contextWindow: ${contextWindow}`);
	if (Number.isFinite(maxTokens)) lines.push(`          maxTokens: ${maxTokens}`);

	const efforts = (model.reasoning?.supported_efforts ?? []).filter((e) => typeof e === "string");
	if (efforts.length > 0) {
		const unknown = efforts.filter((e) => !LEVELS.has(e));
		if (unknown.length > 0) {
			console.error(
				`# note: ${model.id} advertises effort(s) ${unknown.join(", ")} that are not canonical` +
					` DSH levels (${[...LEVELS].join("/")}); skipped them`,
			);
		}
		const supported = efforts.filter((e) => LEVELS.has(e) && e !== "off");
		if (supported.length > 0) {
			lines.push(`          # OpenRouter default effort: ${model.reasoning?.default_effort ?? "n/a"}`);
			lines.push(`          reasoningEfforts:`);
			for (const level of supported) lines.push(`            ${level}: ${level}`);
		}
	} else {
		lines.push(`          # no declared efforts on OpenRouter; omit reasoningEfforts`);
	}
	return lines;
}

async function main() {
	const argv = process.argv.slice(2);
	const wantAll = argv.includes("--all");
	const query = argv.filter((a) => !a.startsWith("--"))[0];
	if (!query || argv.includes("-h") || argv.includes("--help")) usage(query ? 0 : 1);

	let data;
	try {
		const res = await fetch(OPENROUTER_MODELS_URL, { headers: { accept: "application/json" } });
		if (!res.ok) throw new Error(`OpenRouter answered ${res.status}`);
		({ data } = await res.json());
	} catch (err) {
		console.error(`could not fetch ${OPENROUTER_MODELS_URL}: ${err.message}`);
		process.exit(2);
	}

	const q = query.toLowerCase();
	const rank = (m) => (m.id.toLowerCase() === q ? 0 : m.id.toLowerCase().startsWith(q) ? 1 : 2);
	const matches = data
		.filter((m) => m.id.toLowerCase().includes(q))
		.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
	if (matches.length === 0) {
		console.error(`no live OpenRouter model matches "${query}" (${data.length} models scanned)`);
		process.exit(1);
	}
	const shown = wantAll ? matches : matches.slice(0, matches.some((m) => rank(m) === 0) ? 1 : 5);

	console.log(`# ${shown.length} of ${matches.length} match(es) for "${query}" — paste under`);
	console.log(`# llm-pi-ai: providers: openrouter: models:   in ~/.dsh/settings.yaml`);
	for (const m of shown) {
		console.log("");
		for (const line of emit(m)) console.log(line);
	}
}

await main();
