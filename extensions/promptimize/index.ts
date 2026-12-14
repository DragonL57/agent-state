/**
 * Promptimize for omp: /promptimize or alt+u opens the pi-style popup where you
 * type a rough prompt, pick a size (small / medium / large) and include the
 * recent session context (on by default). The model interviews you when the
 * prompt leaves real gaps, then shows the optimized prompt for review: use it,
 * regenerate it, or switch size. "Use" puts it in the main editor.
 *
 * Port of @scriptdude/pi-promptimize 1.2.0 (MIT). The popup is a rows object
 * because omp replaced pi-tui's imperative Editor/SelectList with reactive nodes,
 * and overlay positioning options with the overlay flag.
 */
import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { convertToLlm, serializeConversation } from "@oh-my-pi/pi-coding-agent";
import { streamSimple } from "@oh-my-pi/pi-ai";
import { truncate, visibleWidth, wrap } from "@oh-my-pi/pi-tui/text/width";
import {
	askQuestions,
	type Llm,
	type QA,
	type Question,
	type Request,
	resolveAnswer,
	rewrite,
	SIZE_SPEC,
	SIZES,
	type Size,
} from "./core.ts";

// omp binds alt+p to its temporary-model selector, and alt+o, alt+r, alt+shift+p are taken too.
// alt+u is free; it only works when the terminal sends Option as Alt (Ghostty: macos-option-as-alt).
const SHORTCUTS = ["alt+u"] as const;
const CONTEXT_MESSAGES = 10;
const CONTEXT_CHARS = 16_000;

type Model = { provider: string; id: string; name?: string };
type Stage = "compose" | "pick" | "interview" | "result";
// Fields of the compose stage, in Tab order.
const Z = { model: 0, prompt: 1, size: 2, context: 3, generate: 4 } as const;
const ZONES = Object.keys(Z).length;

// What the popup remembers between openings in this omp process. The context
// toggle starts on: the interviewer and the rewrite see the recent conversation.
const last = {
	prompt: "",
	sizeIdx: 1,
	includeContext: true,
	model: undefined as string | undefined,
};

interface PopupUi {
	requestRender(): void;
	size(): { columns: number; rows: number };
}

interface PopupTheme {
	fg(key: string, text: string): string;
	bg(key: string, text: string): string;
	bgSgr(key: string): string;
	style(tokens: string, text: string): string;
	has(key: string): boolean;
	symbols: {
		box: {
			topLeft: string;
			topRight: string;
			bottomLeft: string;
			bottomRight: string;
			horizontal: string;
			vertical: string;
		};
		spinnerFrames: string[];
	};
}

const K = {
	esc: "\x1b",
	enter: "\r",
	tab: "\t",
	shiftTab: "\x1b[Z",
	backspace: ["\x7f", "\b"],
	up: "\x1b[A",
	down: "\x1b[B",
	right: "\x1b[C",
	left: "\x1b[D",
	home: ["\x1b[H", "\x1b[1~", "\x1bOH"],
	end: ["\x1b[F", "\x1b[4~", "\x1bOF"],
	del: "\x1b[3~",
	shiftEnter: ["\x1b[13;2u", "\x1b[27;2;13~", "\x1b\r"],
} as const;

function oneOf(data: string, keys: string | readonly string[]): boolean {
	return typeof keys === "string" ? data === keys : keys.includes(data);
}

/** Strip escape sequences and control characters from model text and pastes. */
function plain(text: string): string {
	return text
		.replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, "")
		.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "")
		.replace(/\x1b[@-_]/g, "")
		.replace(/[\u0000-\u0008\u0009\u000b-\u001f\u007f-\u009f]/g, "");
}

function isPrintable(data: string): boolean {
	if (!data || data.includes(K.esc)) return false;
	for (const ch of data) {
		const code = ch.codePointAt(0) ?? 0;
		if (code < 0x20 || code === 0x7f) return false;
	}
	return true;
}

function idOf(model: unknown): string {
	if (!model || typeof model !== "object") return "?/?";
	const provider = "provider" in model && typeof model.provider === "string" ? model.provider : "?";
	const id = "id" in model && typeof model.id === "string" ? model.id : "?";
	return `${provider}/${id}`;
}

/** The recent conversation on the current branch, serialized and capped; undefined when there is none. */
function sessionContext(ctx: ExtensionContext): string | undefined {
	const messages = ctx.sessionManager
		.getBranch()
		.flatMap((entry) => (entry.type === "message" ? [entry.message] : []))
		.slice(-CONTEXT_MESSAGES);
	if (!messages.length) return;
	const text = serializeConversation(convertToLlm(messages));
	return text.length > CONTEXT_CHARS ? `…${text.slice(-(CONTEXT_CHARS - 1))}` : text;
}

interface ModelAuth {
	ok?: boolean;
	apiKey?: string;
	headers?: Record<string, string>;
	error?: string;
}

/** Read the credential reply without trusting an unchecked shape. */
function parseAuth(raw: unknown): ModelAuth {
	if (!raw || typeof raw !== "object") return {};
	const auth: ModelAuth = {};
	if ("ok" in raw && typeof raw.ok === "boolean") auth.ok = raw.ok;
	if ("apiKey" in raw && typeof raw.apiKey === "string") auth.apiKey = raw.apiKey;
	if ("error" in raw && typeof raw.error === "string") auth.error = raw.error;
	if ("headers" in raw && raw.headers && typeof raw.headers === "object") {
		const headers: Record<string, string> = {};
		for (const [key, value] of Object.entries(raw.headers)) if (typeof value === "string") headers[key] = value;
		auth.headers = headers;
	}
	return auth;
}

async function readAuth(registry: unknown, model: unknown): Promise<ModelAuth> {
	if (!registry || typeof registry !== "object") throw new Error("this omp build exposes no model registry");
	if (!("getApiKeyAndHeaders" in registry) || typeof registry.getApiKeyAndHeaders !== "function") {
		throw new Error("this omp build cannot read model credentials");
	}
	const raw: unknown = await registry.getApiKeyAndHeaders(model);
	return parseAuth(raw);
}

/** The slice of omp's model registry the core needs, with the key resolved per call. */
function makeLlm(ctx: ExtensionContext, pi: ExtensionAPI, model: Model): Llm {
	return {
		streamSimple: (chosen, context, options) => ({
			result: async () => {
				const auth = await readAuth(ctx.modelRegistry, chosen);
				if (auth.ok === false) {
					return { stopReason: "error", errorMessage: auth.error ?? "the model has no usable credentials", content: [] };
				}
				const stream = streamSimple(
					chosen as Parameters<typeof streamSimple>[0],
					context as Parameters<typeof streamSimple>[1],
					{ ...options, apiKey: auth.apiKey, headers: auth.headers } as Parameters<typeof streamSimple>[2],
				);
				return stream.result();
			},
		}),
		model,
		thinkingLevel: pi.getThinkingLevel(),
		cwd: ctx.cwd,
	};
}

/** A small multi-line editor: printable input, paste, arrows, home/end, delete. */
class TextArea {
	text = "";
	cursor = 0;

	setText(text: string) {
		this.text = plain(text);
		this.cursor = this.text.length;
	}

	private insert(chunk: string) {
		const clean = plain(chunk);
		this.text = this.text.slice(0, this.cursor) + clean + this.text.slice(this.cursor);
		this.cursor += clean.length;
	}

	private lineStart(): number {
		return this.cursor > 0 ? this.text.lastIndexOf("\n", this.cursor - 1) + 1 : 0;
	}

	private lineEnd(): number {
		const i = this.text.indexOf("\n", this.cursor);
		return i < 0 ? this.text.length : i;
	}

	private prevIndex(index: number): number {
		if (index <= 0) return 0;
		const low = this.text.charCodeAt(index - 1);
		if (low >= 0xdc00 && low <= 0xdfff) {
			const high = this.text.charCodeAt(index - 2);
			if (high >= 0xd800 && high <= 0xdbff) return index - 2;
		}
		return index - 1;
	}

	private nextIndex(index: number): number {
		if (index >= this.text.length) return this.text.length;
		const high = this.text.charCodeAt(index);
		if (high >= 0xd800 && high <= 0xdbff && index + 1 < this.text.length) {
			const low = this.text.charCodeAt(index + 1);
			if (low >= 0xdc00 && low <= 0xdfff) return index + 2;
		}
		return index + 1;
	}

	/** Keep a vertical move from landing between a surrogate pair. */
	private snapIndex(index: number): number {
		if (index <= 0 || index >= this.text.length) return index;
		const before = this.text.charCodeAt(index - 1);
		const at = this.text.charCodeAt(index);
		return before >= 0xd800 && before <= 0xdbff && at >= 0xdc00 && at <= 0xdfff ? index - 1 : index;
	}

	private moveVertical(dir: -1 | 1) {
		const start = this.lineStart();
		const col = this.cursor - start;
		if (dir < 0) {
			if (start === 0) {
				this.cursor = 0;
				return;
			}
			const prevEnd = start - 1;
			const prevStart = this.text.lastIndexOf("\n", prevEnd - 1) + 1;
			this.cursor = this.snapIndex(Math.min(prevStart + col, prevEnd));
			return;
		}
		const end = this.lineEnd();
		if (end >= this.text.length) {
			this.cursor = this.text.length;
			return;
		}
		const nextStart = end + 1;
		const nextEnd = this.text.indexOf("\n", nextStart);
		this.cursor = this.snapIndex(Math.min(nextStart + col, nextEnd < 0 ? this.text.length : nextEnd));
	}

	/** Returns "submit" on Enter, "edited" for a change, "ignored" for a key the editor does not take. */
	handle(data: string): "submit" | "edited" | "ignored" {
		if (data === K.enter) return "submit";
		if (oneOf(data, K.shiftEnter)) {
			this.insert("\n");
			return "edited";
		}
		if (oneOf(data, K.backspace)) {
			if (this.cursor > 0) {
				const prev = this.prevIndex(this.cursor);
				this.text = this.text.slice(0, prev) + this.text.slice(this.cursor);
				this.cursor = prev;
			}
			return "edited";
		}
		if (data === K.del) {
			if (this.cursor < this.text.length) {
				const next = this.nextIndex(this.cursor);
				this.text = this.text.slice(0, this.cursor) + this.text.slice(next);
			}
			return "edited";
		}
		if (data === K.left) {
			this.cursor = this.prevIndex(this.cursor);
			return "edited";
		}
		if (data === K.right) {
			this.cursor = this.nextIndex(this.cursor);
			return "edited";
		}
		if (data === K.up) {
			this.moveVertical(-1);
			return "edited";
		}
		if (data === K.down) {
			this.moveVertical(1);
			return "edited";
		}
		if (oneOf(data, K.home)) {
			this.cursor = this.lineStart();
			return "edited";
		}
		if (oneOf(data, K.end)) {
			this.cursor = this.lineEnd();
			return "edited";
		}
		if (data.startsWith("\x1b[200~")) {
			const chunk = data.replace(/\x1b\[200~/g, "").replace(/\x1b\[201~$/g, "").replace(/\r\n?/g, "\n");
			if (chunk) this.insert(chunk);
			return "edited";
		}
		if (data.includes(K.esc)) return "ignored";
		if (!data) return "ignored";
		this.insert(data.replace(/\r\n?/g, "\n").replace(/\t/g, "  "));
		return "edited";
	}

	/** Lines for the frame, width-safe, scrolling around the caret when maxRows is set. */
	lines(width: number, maxRows: number = Number.POSITIVE_INFINITY): string[] {
		const lines = this.text.split("\n");
		let cursorLine = 0;
		for (let i = 0; i < this.cursor; i++) if (this.text[i] === "\n") cursorLine++;
		const lineStart = this.cursor > 0 ? this.text.lastIndexOf("\n", this.cursor - 1) + 1 : 0;
		const out: string[] = [];
		let caretAt = 0;
		for (let li = 0; li < lines.length; li++) {
			const segments = layoutLine(lines[li], width);
			const col = li === cursorLine ? this.cursor - lineStart : -1;
			for (const segment of segments) {
				let body = segment.text;
				if (col >= 0) caretAt = out.length;
				if (col >= segment.start && col <= segment.end) {
					caretAt = out.length;
					const pos = Math.max(0, Math.min(col - segment.start, body.length));
					const ch = body[pos] ?? " ";
					body = body.slice(0, pos) + "\x1b[7m" + ch + "\x1b[27m" + body.slice(pos + 1);
				}
				out.push(body);
			}
		}
		if (out.length <= maxRows) return out;
		const keep = Math.max(1, Math.floor(maxRows));
		const start = Math.min(Math.max(0, caretAt - Math.floor(keep / 2)), out.length - keep);
		return out.slice(start, start + keep);
	}
}

/** Word-wrap one logical line by display columns, keeping source offsets for the caret. */
function layoutLine(line: string, width: number): { start: number; end: number; text: string }[] {
	if (!line) return [{ start: 0, end: 0, text: "" }];
	const out: { start: number; end: number; text: string }[] = [];
	let start = 0;
	while (start < line.length) {
		let end = start;
		let columns = 0;
		while (end < line.length) {
			const ch = String.fromCodePoint(line.codePointAt(end) ?? 0);
			const cells = visibleWidth(ch);
			if (columns + cells > width) break;
			columns += cells;
			end += ch.length;
		}
		if (end < line.length) {
			const space = line.lastIndexOf(" ", end);
			if (space > start) end = space;
		}
		if (end === start) end = start + 1;
		out.push({ start, end, text: line.slice(start, end) });
		start = end;
		if (line[start] === " ") start++;
	}
	return out;
}

function subsequence(text: string, query: string): boolean {
	let i = 0;
	for (const ch of text) if (ch === query[i]) i++;
	return i === query.length;
}

class PromptimizePopup {
	private stage: Stage = "compose";
	private zone: number = Z.prompt;
	private sizeIdx = last.sizeIdx;
	private includeContext: boolean;
	private promptEditor = new TextArea();
	private answerEditor = new TextArea();
	private prompt = "";
	private qa: QA[] = [];
	private questions: Question[] = [];
	private qIdx = 0;
	private round = 0;
	private result = "";
	private scroll = 0;
	private status: string | undefined;
	private abort: AbortController | undefined;
	private timer: NodeJS.Timeout | undefined;
	private frameIdx = 0;
	private filter = "";
	private pickIdx = 0;

	constructor(
		private ui: PopupUi,
		private theme: PopupTheme,
		private ctx: ExtensionContext,
		private llm: Llm,
		private models: Model[],
		private done: (result: string | null) => void,
		initial: string,
	) {
		this.includeContext = last.includeContext;
		this.promptEditor.setText(initial || last.prompt);
	}

	private get size(): Size {
		return SIZES[this.sizeIdx];
	}

	private get modelIdx(): number {
		const id = idOf(this.llm.model);
		const index = this.models.findIndex((m) => idOf(m) === id);
		return index < 0 ? 0 : index;
	}

	private request(): Request {
		return {
			prompt: this.prompt,
			size: this.size,
			qa: this.qa,
			context: this.includeContext ? sessionContext(this.ctx) : undefined,
		};
	}

	private setStage(stage: Stage) {
		this.stage = stage;
		this.ui.requestRender();
	}

	private setZone(zone: number) {
		this.zone = (zone + ZONES) % ZONES;
		this.ui.requestRender();
	}

	private setModel(index: number) {
		const model = this.models[index];
		if (!model) return;
		this.llm.model = model;
		this.ui.requestRender();
	}

	private cycleSize(step: number) {
		this.sizeIdx = (this.sizeIdx + step + SIZES.length) % SIZES.length;
	}

	private setSizeFromKey(data: string): boolean {
		const index = Number(data) - 1;
		if (!Number.isInteger(index) || index < 0 || index >= SIZES.length) return false;
		this.sizeIdx = index;
		return true;
	}

	private filtered(): Model[] {
		const query = this.filter.toLowerCase();
		if (!query) return this.models;
		return this.models.filter((m) => subsequence(`${idOf(m)} ${m.name ?? ""}`.toLowerCase(), query));
	}

	private openPicker() {
		this.filter = "";
		this.pickIdx = Math.max(0, this.modelIdx);
		this.setStage("pick");
	}

	private close(result: string | null) {
		last.prompt = result === null ? this.promptEditor.text : ""; // a used prompt starts fresh next time
		last.sizeIdx = this.sizeIdx;
		last.includeContext = this.includeContext;
		last.model = idOf(this.llm.model);
		this.cleanup();
		this.done(result);
	}

	private cleanup() {
		clearInterval(this.timer);
		this.timer = undefined;
		this.abort?.abort();
		this.abort = undefined;
	}

	dispose() {
		this.cleanup();
	}

	private spinner(index: number): string {
		const frames = this.theme.symbols.spinnerFrames;
		return frames.length ? frames[index % frames.length] : "|";
	}

	/** Runs one model step with a status line; undefined when cancelled or failed (status says which). */
	private async run<T>(label: string, fn: (signal: AbortSignal) => Promise<T | null>): Promise<T | undefined> {
		this.abort = new AbortController();
		const started = Date.now();
		const tick = () => {
			try {
				const secs = Math.floor((Date.now() - started) / 1000);
				this.status = this.theme.fg("accent", `${this.spinner(this.frameIdx++)} ${label}… ${secs}s  (Esc cancels)`);
				this.ui.requestRender();
			} catch {
				// A repaint cannot be reported to anyone; the next tick retries.
			}
		};
		tick();
		this.timer = setInterval(tick, 80);
		try {
			const out = await fn(this.abort.signal);
			this.status = out === null ? this.theme.fg("muted", "Cancelled.") : undefined;
			return out ?? undefined;
		} catch (err) {
			this.status = this.theme.fg("error", `Failed: ${err instanceof Error ? err.message : String(err)}`);
			return undefined;
		} finally {
			clearInterval(this.timer);
			this.timer = undefined;
			this.abort = undefined;
			this.ui.requestRender();
		}
	}

	private async start() {
		if (this.abort) return;
		this.prompt = this.promptEditor.text.trim();
		if (!this.prompt) {
			this.status = this.theme.fg("warning", "Type a prompt first.");
			this.zone = Z.prompt;
			this.ui.requestRender();
			return;
		}
		this.qa = [];
		this.round = 0;
		await this.nextRound();
	}

	private async nextRound() {
		if (this.round >= SIZE_SPEC[this.size].rounds) return this.finish();
		const res = await this.run("Checking what to ask", (signal) => askQuestions(this.llm, this.request(), this.round + 1, signal));
		if (!res) return; // cancelled or failed: stay where we are, Enter retries
		if (res.unreadable) this.ctx.ui.notify("promptimize: the interview reply was unreadable, so it was skipped.", "warning");
		if (!res.questions.length) return this.finish();
		this.questions = res.questions.map((question) => ({
			question: plain(question.question),
			default: question.default ? plain(question.default) : undefined,
		}));
		this.qIdx = 0;
		this.round++;
		this.answerEditor.setText("");
		this.setStage("interview");
	}

	private async finish() {
		// Questions left open in this round (Tab) take their default.
		if (this.stage === "interview") {
			for (; this.qIdx < this.questions.length; this.qIdx++) this.qa.push(resolveAnswer(this.questions[this.qIdx], ""));
		}
		const out = await this.run(`Writing the ${this.size} prompt`, (signal) => rewrite(this.llm, this.request(), signal));
		if (out === undefined) return;
		this.result = plain(out);
		this.scroll = 0;
		this.setStage("result");
	}

	handleInput(data: string): void {
		if (this.stage === "pick") return this.pickInput(data);
		if (data === K.esc) {
			if (this.abort) this.abort.abort();
			else this.close(null);
			return;
		}
		if (this.abort) return; // ignore input while the model works

		if (this.stage === "result") return this.resultInput(data);
		if (this.stage === "interview") {
			if (data === K.tab) void this.finish();
			else if (this.qIdx >= this.questions.length) {
				if (data === K.enter) void this.nextRound(); // retry after a cancel or error
			} else {
				const action = this.answerEditor.handle(data);
				if (action === "submit") {
					this.qa.push(resolveAnswer(this.questions[this.qIdx], this.answerEditor.text));
					this.qIdx++;
					if (this.qIdx < this.questions.length) this.answerEditor.setText("");
					else void this.nextRound();
				}
			}
			this.ui.requestRender();
			return;
		}

		if (data === K.tab) return this.setZone(this.zone + 1);
		if (data === K.shiftTab) return this.setZone(this.zone - 1);
		if (this.zone === Z.prompt) {
			if (this.promptEditor.handle(data) === "submit") void this.start();
			this.ui.requestRender();
			return;
		}
		if (this.zone === Z.model) {
			if (data === K.left) return this.setModel((this.modelIdx + this.models.length - 1) % this.models.length);
			if (data === K.right) return this.setModel((this.modelIdx + 1) % this.models.length);
			if (data === K.enter || data === " ") return this.openPicker();
		} else if (this.zone === Z.size) {
			if (data === K.left) this.cycleSize(-1);
			else if (data === K.right) this.cycleSize(1);
		} else if (this.zone === Z.context) {
			if (data === " " || data === K.enter) this.includeContext = !this.includeContext;
		}
		if (this.setSizeFromKey(data)) {
			this.ui.requestRender();
			return;
		}
		if (this.zone === Z.generate && (data === " " || data === K.enter)) void this.start();
		else if (this.zone === Z.size && data === K.enter) void this.start();
		this.ui.requestRender();
	}

	private pickInput(data: string) {
		if (data === K.esc) return this.setStage("compose");
		const items = this.filtered();
		if (data === K.enter) {
			const model = items[this.pickIdx];
			if (model) this.llm.model = model;
			return this.setStage("compose");
		}
		if (data === K.up) this.pickIdx = Math.max(0, this.pickIdx - 1);
		else if (data === K.down) this.pickIdx = Math.min(Math.max(0, items.length - 1), this.pickIdx + 1);
		else if (oneOf(data, K.backspace)) {
			this.filter = this.filter.slice(0, -1);
			this.pickIdx = 0;
		} else if (isPrintable(data)) {
			this.filter += data;
			this.pickIdx = 0;
		}
		this.ui.requestRender();
	}

	private resultInput(data: string) {
		if (data === K.enter) return this.close(this.result);
		if (data === K.up) this.scroll = Math.max(0, this.scroll - 1);
		else if (data === K.down) this.scroll++;
		else if (data === "r") void this.finish();
		else if (data === "e") {
			this.status = undefined;
			this.zone = Z.prompt;
			return this.setStage("compose");
		} else if (data === K.left || data === K.right) {
			// Another size keeps the interview answers; only the rewrite runs again.
			this.cycleSize(data === K.left ? -1 : 1);
			void this.finish();
		} else if (this.setSizeFromKey(data)) {
			void this.finish();
		}
		this.ui.requestRender();
	}

	private radios(active: boolean): string {
		const t = this.theme;
		return SIZES.map((size, index) => {
			const label = `${index === this.sizeIdx ? "(•)" : "( )"} ${size[0].toUpperCase()}${size.slice(1)}`;
			return index === this.sizeIdx ? t.fg(active ? "accent" : "text", label) : t.fg("muted", label);
		}).join("   ");
	}

	render(width: number): string[] {
		const t = this.theme;
		const inner = Math.max(16, width - 4);
		const lines: string[] = [""];
		const wrapLine = (s: string) => wrap(s, inner);
		const status = () => (this.status ? wrapLine(this.status) : []);

		if (this.stage === "pick") {
			const items = this.filtered();
			lines.push(t.fg("text", "Choose the model that writes the prompt"));
			lines.push(`${t.fg("muted", "Filter:")} ${this.filter}${t.fg("accent", "▏")}`);
			lines.push("");
			if (!items.length) lines.push(t.fg("warning", "No matching models"));
			else {
				const room = 10;
				const start = Math.max(0, Math.min(this.pickIdx - Math.floor(room / 2), items.length - room));
				for (let i = start; i < Math.min(items.length, start + room); i++) {
					const model = items[i];
					const label = plain(idOf(model));
					const name = model.name && model.name !== model.id ? `  ${t.fg("muted", plain(model.name))}` : "";
					lines.push(i === this.pickIdx ? t.fg("accent", `> ${label}`) + name : `  ${label}${name}`);
				}
			}
			lines.push("");
			lines.push(...wrapLine(t.fg("dim", "Type to filter • ↑/↓ move • Enter choose • Esc back")));
		} else if (this.stage === "result") {
			lines.push(`${t.fg("muted", "Size:")}  ${this.radios(true)}`);
			lines.push("");
			const body = this.result.split("\n").flatMap((line) => (line ? wrap(t.fg("text", line), inner) : [""]));
			const room = Math.max(6, this.ui.size().rows - 14);
			this.scroll = Math.min(this.scroll, Math.max(0, body.length - room));
			lines.push(...body.slice(this.scroll, this.scroll + room));
			if (body.length > room) {
				const last = Math.min(body.length, this.scroll + room);
				lines.push(t.fg("dim", `↑/↓ scroll · lines ${this.scroll + 1}–${last} of ${body.length}`));
			}
			lines.push("");
			lines.push(...status());
			lines.push(...wrapLine(t.fg("dim", "Enter use • r regenerate • ←/→ or 1-3 other size • e edit prompt • Esc close")));
		} else if (this.stage === "interview") {
			lines.push(`${t.fg("muted", "Prompt:")} ${t.fg("dim", this.prompt.split("\n")[0] ?? "")}`);
			lines.push(`${t.fg("muted", "Size:")} ${t.fg("dim", this.size)}`);
			lines.push("");
			for (const answer of this.qa.slice(-3)) {
				lines.push(...wrapLine(t.fg("dim", `Q: ${answer.q}`)));
				lines.push(...wrapLine(t.fg("dim", `A: ${answer.source === "skipped" ? "(skipped)" : answer.a}${answer.source === "default" ? " (default)" : ""}`)));
			}
			const question = this.questions[this.qIdx];
			if (question) {
				lines.push(t.fg("accent", `Round ${this.round}/${SIZE_SPEC[this.size].rounds} · question ${this.qIdx + 1}/${this.questions.length}`));
				lines.push(...wrapLine(t.fg("text", t.style("strong", question.question))));
				if (question.default) lines.push(...wrapLine(t.fg("muted", `Default: ${question.default}`)));
				lines.push(...this.answerEditor.lines(inner, Math.max(2, this.ui.size().rows - 24)));
			}
			lines.push("");
			lines.push(...status());
			lines.push(...wrapLine(t.fg("dim", "Enter answer (empty takes the default, - skips) • Shift+Enter newline • Tab use defaults and generate • Esc close")));
		} else {
			const position = this.models.length ? ` (${this.modelIdx + 1}/${this.models.length})` : "";
			const activeModel = this.zone === Z.model;
			const modelName = t.fg(activeModel ? "accent" : "text", idOf(this.llm.model));
			lines.push(
				`${t.fg(activeModel ? "text" : "muted", "Model:")}    ${modelName}${t.fg("dim", `${position}${activeModel ? "  ←/→ switch · Enter list" : ""}`)}`,
			);
			lines.push("");
			lines.push(t.fg(this.zone === Z.prompt ? "text" : "muted", "Your rough prompt:"));
			lines.push(...this.promptEditor.lines(inner, Math.max(2, this.ui.size().rows - 18)));
			lines.push("");
			lines.push(`${t.fg(this.zone === Z.size ? "text" : "muted", "Size:")}     ${this.radios(this.zone === Z.size)}`);
			const box = `${this.includeContext ? "[x]" : "[ ]"} Include recent session context`;
			lines.push(
				`${t.fg(this.zone === Z.context ? "text" : "muted", "Context:")}  ${t.fg(this.zone === Z.context ? "accent" : this.includeContext ? "text" : "muted", box)}`,
			);
			lines.push("");
			const button = " Generate ";
			lines.push(this.zone === Z.generate ? t.bg("selectedBg", t.style("accent strong", `▶${button}`)) : t.fg("muted", `[${button}]`));
			lines.push("");
			lines.push(...status());
			lines.push(
				...wrapLine(
					t.fg("dim", "Tab field • ←/→ model or size • Space toggle • Enter generate • Shift+Enter newline • Esc close"),
				),
			);
		}
		lines.push("");
		return this.frame(lines, width);
	}

	private filler(): (line: string) => string {
		if (!this.theme.has("customMessageBg")) return (line) => line;
		const bg = this.theme.bgSgr("customMessageBg");
		const reset = new RegExp(`${K.esc}\\[(?:0|49)?m`, "g");
		return (line) => bg + line.replace(reset, (match) => match + bg) + `${K.esc}[49m`;
	}

	private frame(lines: string[], width: number): string[] {
		const t = this.theme;
		const w = Math.max(20, width);
		const inner = w - 4;
		const box = t.symbols.box;
		const fill = this.filler();
		const bar = (s: string) => t.fg("accent", s);
		const title = ` ${t.style("strong", "Promptimize")} `;
		const top = bar(
			`${box.topLeft}${box.horizontal}${title}${box.horizontal.repeat(Math.max(0, w - 3 - visibleWidth(title)))}${box.topRight}`,
		);
		const bottom = bar(`${box.bottomLeft}${box.horizontal.repeat(Math.max(0, w - 2))}${box.bottomRight}`);
		return [
			top,
			...lines.map((line) => {
				const body = truncate(line, inner);
				const padded = body + " ".repeat(Math.max(0, inner - visibleWidth(body)));
				return bar(box.vertical) + fill(` ${padded} `) + bar(box.vertical);
			}),
			bottom,
		];
	}
}

async function open(pi: ExtensionAPI, ctx: ExtensionContext, initial = "") {
	if (ctx.mode !== "tui") {
		ctx.ui.notify("promptimize needs the interactive TUI", "error");
		return;
	}
	const models: Model[] = [...ctx.modelRegistry.getAvailable()];
	let model: Model | undefined = ctx.model;
	const remembered = last.model ? models.find((m) => idOf(m) === last.model) : undefined;
	if (remembered) model = remembered;
	if (!model) {
		ctx.ui.notify("promptimize: no model selected.", "error");
		return;
	}
	if (!models.some((m) => idOf(m) === idOf(model))) models.unshift(model);
	const llm = makeLlm(ctx, pi, model);
	const result = await ctx.ui.custom<string | null>(
		(ui, theme, _kb, done) => new PromptimizePopup(ui, theme, ctx, llm, models, done, initial),
		{ overlay: true },
	);
	if (!result) return;
	ctx.ui.setEditorText(result);
	ctx.ui.notify("Optimized prompt is in the editor. Edit or send it.", "info");
}

export default function (pi: ExtensionAPI) {
	pi.registerCommand("promptimize", {
		description: "Optimize a rough prompt (small / medium / large) in a popup, with a short interview first",
		handler: async (args, ctx) => open(pi, ctx, args.trim()),
	});
	for (const key of SHORTCUTS) {
		pi.registerShortcut(key, { description: "Open the promptimize popup", handler: async (ctx) => open(pi, ctx) });
	}
}
