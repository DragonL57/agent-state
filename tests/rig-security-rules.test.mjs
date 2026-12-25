import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const lineStarting = (text, prefix) => text.split("\n").find((line) => line.startsWith(prefix));

const TRIGGER =
	"authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, or a new dependency";

test("the security playbook carries the sketch, red flags, and severity model", () => {
	const security = flat(read(".rig/playbooks/security.md"));
	assert.ok(
		security.includes(
			"An unchosen default that breaks a rule here is a `must-fix`; a deliberate project choice that differs is a `user decision` with its options and costs, recorded in the project knowledge file.",
		),
		"the severity sentence is missing",
	);
	assert.ok(
		security.includes(
			`Use this playbook when a task touches ${TRIGGER}, hardens or exposes a host, or is a security fix.`,
		),
		"the trigger line does not name the trigger list, a host hardening, or a security fix",
	);
	assert.ok(security.includes("## Sketch before code"), "the sketch section is missing");
	for (const field of [
		"trust boundary: every entry point (request, file, queue, model output, CLI argument), who controls the data crossing it, and the owner that validates it",
		"protected asset: each row, file, endpoint, or secret, its owner, and the permission check enforced there",
		"sink: each place untrusted input reaches SQL, a shell, HTML, a file path, an outbound URL, a template, a deserializer, CSV, or JSON",
		"secret: where it comes from, who reads it, and what happens on rotation",
		"negative path: the request from another user, the malformed input, the expired token, the reused reset token, and what each returns",
	]) {
		assert.ok(security.includes(field), `the sketch field is missing: ${field}`);
	}
	assert.ok(security.includes("## Red flags"), "the red flag section is missing");
	for (const flag of [
		"**Missing ownership check**: an object fetched by id with no check that the caller owns it at the owner; a resource id another account can guess or enumerate, where a collection scoped to the caller would do. Check: a negative-path test where user B asks for user A's object.",
		"**Credential and session flow**: a session that survives logout; a password reset that leaves other sessions alive; a reset token that is guessable, never expires, or works twice; an OAuth2 flow without `state`; an open redirect after login; a login or OTP route with no attempt limit; an OTP echoed in the response; a token in a GET parameter; a cookie without `httpOnly` and `secure`; an email or phone change with no verification sent to the current owner. Check: one negative-path test per case.",
		"**Untrusted input at a sink**: apply the security rules at the boundary; build JSON with the serializer; prove the malformed, oversized, and wrong-type cases reject.",
		"**Uploads**: sanitize the filename, strip metadata, and store the file off the execution path.",
		"**Browser headers and cookies**: serve every route over HTTPS with HSTS, CSP, `X-Frame-Options`, a CSRF token, and `SameSite` cookies; add subresource integrity to third-party scripts. `X-XSS-Protection` stays absent or `0`.",
		"**Secret exposure**: check that the value never appears in the tree, the logs, or an error message.",
		"**Permissive default**: TLS verification off, TLS below 1.2, open CORS, debug mode, a public bind, a datastore with a default password, or a failure path that grants access. Check: a config test or the launch command.",
		"**Exposed host**: key-only SSH in an allow group, a default-deny firewall, automatic security updates, a non-root service user, a privileged-action log, and a backup. Follow the host guide or CIS Benchmarks for the commands.",
		"**New dependency**: a named reason, a pinned version, a CVE check, and a read of its install scripts.",
		"**Untrusted model output**: validate it before any query, shell, path, HTML, or tool call; least-privilege tool permissions; no secrets in prompts; a spend cap.",
		"**Personal data**: collect the minimum, redact it in logs, name its retention and deletion path, and encrypt it at rest.",
		"**Security work beyond a change**: name the source and level in the plan and record what stayed out of scope: OWASP ASVS 5.0 for app verification, OWASP Cheat Sheets for one topic, CIS Benchmarks for a host, MITRE ATT&CK or ATLAS for detection and AI threats, and the `mukul975/Anthropic-Cybersecurity-Skills` library for incident response or pentesting.",
	]) {
		assert.ok(security.includes(flag), `the red flag is missing: ${flag}`);
	}
});

test("the workflow routes the trigger list and the exemption names the security route", () => {
	const workflow = read(".rig/playbooks/workflow.md");
	const start = workflow.indexOf("1. **Write the plan.**");
	const end = workflow.indexOf("2. **Review the plan.**");
	assert.ok(start !== -1 && end > start, "workflow step 1 is missing");
	const plan = workflow.slice(start, end);
	assert.ok(
		flat(plan).includes(
			`a change that touches ${TRIGGER}, hardens or exposes a host, or is a security fix: \`{{AGENT_STATE}}/.rig/playbooks/security.md\`;`,
		),
		"workflow step 1 does not route the trigger list to security.md",
	);
	assert.ok(
		flat(workflow).includes(
			"a single-file change under the exemption takes no reviewer, unless the security route sends it to `security-reviewer` on the security checklist, and still writes the plan, starting from its defaults when it has 2+ steps",
		),
		"workflow.md does not name the security exception to the single-file exemption",
	);
});

test("review and the contract send a trigger-list change to spec-reviewer S7", () => {
	const review = flat(read(".rig/playbooks/review.md"));
	assert.ok(
		review.includes(
			"`security-reviewer` on the security checklist for a single-file or larger change that touches " +
				TRIGGER +
				", hardens or exposes a host, or is a security fix;",
		),
		"review.md step 1 does not add security-reviewer on the security checklist",
	);
	assert.ok(
		review.includes(
			"A single-file change under the exemption in `AGENTS.md` sends no plan, diff, or message to a reviewer and takes no review step, except a change the security bullet sends to `security-reviewer`; A3's missing-reviewer finding does not apply to the exempt change.",
		),
		"review.md does not name the security exception to the single-file exemption",
	);
	assert.ok(
		review.includes("`spec-reviewer` owns S1-S6 (product S6 only when the plan routes the product rules), `security-reviewer` owns S7, `performance-reviewer` owns S8"),
		"review.md does not give security-reviewer S7",
	);

	const specReviewer = read("pi/agents/spec-reviewer.md");
	assert.ok(!specReviewer.includes("{{include: .rig/playbooks/security.md}}"), "spec-reviewer still compiles the security checklist");
	assert.ok(!/- \*\*S7\*\*/.test(specReviewer), "spec-reviewer still owns S7");
	assert.ok(flat(specReviewer).includes("Then judge the diff, or the plan on a plan review, on the six checks in scope."), "the check count is not six");
	const securityReviewer = read("pi/agents/security-reviewer.md");
	assert.ok(securityReviewer.includes("{{include: .rig/playbooks/security.md}}"), "security-reviewer does not compile security.md");
	const s7 = lineStarting(securityReviewer, "- **S7**");
	assert.ok(s7, "S7 is missing from security-reviewer");
	for (const phrase of [
		"Check the change against the security rules below",
		"report each red flag the change breaks, quoted",
		"each sketch line the plan leaves out",
		"Follow the security severity model below.",
	]) {
		assert.ok(s7.includes(phrase), `S7 does not name: ${phrase}`);
	}

	const implementer = read("pi/agents/implementer.md");
	const security = flat(read(".rig/playbooks/security.md"));
	assert.ok(security.includes("## Sketch before code"), "security.md does not define its sketch before code");

	const workflow = read(".rig/playbooks/workflow.md");
	const section = (heading, nextHeading) => {
		const start = workflow.indexOf(heading);
		assert.ok(start !== -1, `workflow.md is missing ${heading}`);
		const end = workflow.indexOf(nextHeading, start + heading.length);
		assert.ok(end > start, `workflow.md is missing ${nextHeading}`);
		return flat(workflow.slice(start, end));
	};
	const plan = section("1. **Write the plan.**", "2. **Review the plan.**");
	assert.ok(
		plan.includes(
			`a change that touches ${TRIGGER}, hardens or exposes a host, or is a security fix: \`{{AGENT_STATE}}/.rig/playbooks/security.md\`;`,
		),
		"workflow step 1 does not route the security trigger to security.md",
	);
	const build = section("3. **Build units with tests first.**", "4. **Review.**");
	assert.ok(
		build.includes(
			"Hand off to the implementer for a delegated change. Give it the reviewed plan; a map of the relevant files and what matters in each; the routed sketches; rejected approaches and why; the landed first edit and its verification; the remaining steps and their checks.",
		),
		"workflow step 3 does not hand off the routed security sketch",
	);

	assert.ok(!/Read\s+`?\{\{AGENT_STATE\}\}\/\.rig\/playbooks/.test(implementer), "the implementer still reads a playbook at run time");

	const contract = flat(read("pi/AGENTS.md"));
	assert.ok(
		contract.includes(
			"except a change that touches " +
				TRIGGER +
				", hardens or exposes a host, or is a security fix, which goes to `security-reviewer` on the security checklist. Report a change with no reviewer as the single-file exemption.",
		),
		"pi/AGENTS.md does not carve a trigger-list change out of the single-file exemption",
	);
});
