const SECRET_RE = /api[_-]?key|secret|password|passwd|token|private key|authorization|credential/i;
const VALUE_SECRET_RE = /(?:\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|\bsk-[A-Za-z0-9_-]{16,}\b|\bgh[pousr]_[A-Za-z0-9]{16,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b|\bxox[baprs]-[A-Za-z0-9-]{10,}\b|\bxapp-1-[A-Za-z0-9-]{20,}\b|\bglpat-[A-Za-z0-9_-]{16,}\b|\bBearer\s+[A-Za-z0-9._~+/=-]{12,}\b|(?:api[_-]?key|secret|password|passwd|token|private[_-]?key|authorization|credential)\s*[:=]\s*[^\s,;]{4,})/gi;

export function redactLine(line: string): string {
  return SECRET_RE.test(line) ? "[redacted]" : line.replace(VALUE_SECRET_RE, "[redacted]");
}

export function redactText(text: string): string {
  return text.split("\n").map(redactLine).join("\n");
}
