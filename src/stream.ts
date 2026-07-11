export type CalldataRecord = {
  function: string;
  signature: string;
  selector: string;
  calldata: string;
  args: string[];
};

export type CallRequest = {
  function: string;
  args: string[];
};

export function toJsonLine(record: CalldataRecord): string {
  return JSON.stringify(record);
}

export function emit(
  record: CalldataRecord,
  jsonl: boolean,
  write: (chunk: string) => void,
): void {
  write(jsonl ? `${toJsonLine(record)}\n` : `${record.calldata}\n`);
}

export function parseJsonLines(text: string): CallRequest[] {
  const requests: CallRequest[] = [];
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (line.length === 0) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new Error(`line ${index + 1}: not valid JSON`);
    }
    if (typeof parsed !== "object" || parsed === null) {
      throw new Error(`line ${index + 1}: expected an object`);
    }
    const candidate = parsed as { function?: unknown; args?: unknown };
    if (typeof candidate.function !== "string") {
      throw new Error(`line ${index + 1}: missing function name`);
    }
    const args = Array.isArray(candidate.args)
      ? candidate.args.map((value) => String(value))
      : [];
    requests.push({ function: candidate.function, args });
  }
  return requests;
}
