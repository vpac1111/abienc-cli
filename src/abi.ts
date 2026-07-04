/**
 * Minimal ABI encoder: a JSON ABI entry plus argument strings become
 * 0x-prefixed calldata. Scalar types only; arrays are rejected.
 */

export type AbiParam = { name?: string; type: string };
export type AbiEntry = {
  type: string;
  name?: string;
  inputs?: AbiParam[];
  outputs?: AbiParam[];
};

const MASK = (1n << 64n) - 1n;

const ROUND_CONSTANTS: bigint[] = [
  0x0000000000000001n,
  0x0000000000008082n,
  0x800000000000808an,
  0x8000000080008000n,
  0x000000000000808bn,
  0x0000000080000001n,
  0x8000000080008081n,
  0x8000000000008009n,
  0x000000000000008an,
  0x0000000000000088n,
  0x0000000080008009n,
  0x000000008000000an,
  0x000000008000808bn,
  0x800000000000008bn,
  0x8000000000008089n,
  0x8000000000008003n,
  0x8000000000008002n,
  0x8000000000000080n,
  0x000000000000800an,
  0x800000008000000an,
  0x8000000080008081n,
  0x8000000000008080n,
  0x0000000080000001n,
  0x8000000080008008n,
];

const ROTATION: number[] = [
  0, 1, 62, 28, 27,
  36, 44, 6, 55, 20,
  3, 10, 43, 25, 39,
  41, 45, 15, 21, 8,
  18, 2, 61, 56, 14,
];

function rotl(value: bigint, shift: number): bigint {
  if (shift === 0) return value & MASK;
  const amount = BigInt(shift);
  return ((value << amount) | (value >> (64n - amount))) & MASK;
}

function keccakF1600(state: bigint[]): void {
  const column = new Array<bigint>(5);
  const scratch = new Array<bigint>(25);
  for (let round = 0; round < 24; round += 1) {
    for (let x = 0; x < 5; x += 1) {
      column[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    for (let x = 0; x < 5; x += 1) {
      const delta = column[(x + 4) % 5] ^ rotl(column[(x + 1) % 5], 1);
      for (let y = 0; y < 5; y += 1) {
        state[x + 5 * y] ^= delta;
      }
    }
    for (let x = 0; x < 5; x += 1) {
      for (let y = 0; y < 5; y += 1) {
        scratch[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(state[x + 5 * y], ROTATION[x + 5 * y]);
      }
    }
    for (let x = 0; x < 5; x += 1) {
      for (let y = 0; y < 5; y += 1) {
        const next = scratch[((x + 1) % 5) + 5 * y];
        const after = scratch[((x + 2) % 5) + 5 * y];
        state[x + 5 * y] = scratch[x + 5 * y] ^ ((~next & MASK) & after);
      }
    }
    state[0] ^= ROUND_CONSTANTS[round];
  }
}

export function keccak256(data: Uint8Array): Uint8Array {
  const rate = 136;
  const blocks = Math.ceil((data.length + 1) / rate);
  const padded = new Uint8Array(blocks * rate);
  padded.set(data);
  padded[data.length] ^= 0x01;
  padded[padded.length - 1] ^= 0x80;
  const state = new Array<bigint>(25).fill(0n);
  for (let offset = 0; offset < padded.length; offset += rate) {
    for (let lane = 0; lane < rate / 8; lane += 1) {
      let value = 0n;
      for (let byte = 7; byte >= 0; byte -= 1) {
        value = (value << 8n) | BigInt(padded[offset + lane * 8 + byte]);
      }
      state[lane] ^= value;
    }
    keccakF1600(state);
  }
  const digest = new Uint8Array(32);
  for (let lane = 0; lane < 4; lane += 1) {
    let value = state[lane];
    for (let byte = 0; byte < 8; byte += 1) {
      digest[lane * 8 + byte] = Number(value & 0xffn);
      value >>= 8n;
    }
  }
  return digest;
}

export function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

function strip0x(value: string): string {
  return value.startsWith("0x") || value.startsWith("0X") ? value.slice(2) : value;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = strip0x(hex.trim());
  if (!/^[0-9a-fA-F]*$/.test(clean)) throw new Error(`invalid hex value: ${hex}`);
  if (clean.length % 2 !== 0) throw new Error(`odd length hex value: ${hex}`);
  const out = new Uint8Array(clean.length / 2);
  for (let index = 0; index < out.length; index += 1) {
    out[index] = Number.parseInt(clean.slice(index * 2, index * 2 + 2), 16);
  }
  return out;
}

export function encodeWord(value: bigint): string {
  const wrapped = value < 0n ? value + (1n << 256n) : value;
  if (wrapped < 0n || wrapped >= 1n << 256n) {
    throw new Error(`value out of 256-bit range: ${value}`);
  }
  return wrapped.toString(16).padStart(64, "0");
}

function padRight(bytes: Uint8Array): string {
  return toHex(bytes).padEnd(64, "0");
}

export function normalizeType(type: string): string {
  const trimmed = type.trim();
  if (trimmed === "uint") return "uint256";
  if (trimmed === "int") return "int256";
  return trimmed;
}

export function isDynamic(type: string): boolean {
  return type === "bytes" || type === "string" || type.endsWith("[]");
}

function encodeStatic(type: string, raw: string): string {
  if (/^uint\d*$/.test(type)) return encodeWord(BigInt(raw.trim()));
  if (/^int\d*$/.test(type)) return encodeWord(BigInt(raw.trim()));
  if (type === "bool") {
    const value = raw.trim().toLowerCase();
    if (value === "true" || value === "1") return encodeWord(1n);
    if (value === "false" || value === "0") return encodeWord(0n);
    throw new Error(`invalid bool value: ${raw}`);
  }
  if (type === "address") {
    const clean = strip0x(raw.trim());
    if (!/^[0-9a-fA-F]{0,40}$/.test(clean)) throw new Error(`invalid address: ${raw}`);
    return clean.toLowerCase().padStart(64, "0");
  }
  const fixed = /^bytes(\d+)$/.exec(type);
  if (fixed) {
    const size = Number.parseInt(fixed[1], 10);
    if (size < 1 || size > 32) throw new Error(`invalid fixed bytes size: ${type}`);
    const clean = strip0x(raw.trim());
    if (clean.length > size * 2) throw new Error(`value too long for ${type}`);
    return clean.toLowerCase().padEnd(64, "0");
  }
  throw new Error(`unsupported static type: ${type}`);
}

function encodeDynamic(type: string, raw: string): string {
  let payload: Uint8Array;
  if (type === "string") payload = new TextEncoder().encode(raw);
  else if (type === "bytes") payload = hexToBytes(raw.trim());
  else throw new Error(`unsupported dynamic type: ${type}`);
  const chunks = Math.ceil(payload.length / 32);
  let body = "";
  for (let index = 0; index < chunks; index += 1) {
    body += padRight(payload.subarray(index * 32, index * 32 + 32));
  }
  return encodeWord(BigInt(payload.length)) + body;
}

export function encodeParams(types: string[], values: string[]): string {
  if (types.length !== values.length) {
    throw new Error(`expected ${types.length} arguments, received ${values.length}`);
  }
  const normalized = types.map(normalizeType);
  const heads: string[] = [];
  const tails: string[] = [];
  let headSize = 0;
  for (const type of normalized) {
    if (type.endsWith("[]")) throw new Error(`array types are not supported: ${type}`);
    headSize += 32;
  }
  let offset = headSize;
  for (let index = 0; index < normalized.length; index += 1) {
    const type = normalized[index];
    if (isDynamic(type)) {
      const tail = encodeDynamic(type, values[index]);
      heads.push(encodeWord(BigInt(offset)));
      tails.push(tail);
      offset += tail.length / 2;
    } else {
      heads.push(encodeStatic(type, values[index]));
    }
  }
  return heads.join("") + tails.join("");
}

export function selector(signature: string): string {
  const digest = keccak256(new TextEncoder().encode(signature));
  return toHex(digest.subarray(0, 4));
}

export function parseAbi(text: string): AbiEntry[] {
  const parsed = JSON.parse(text) as AbiEntry[] | { abi: AbiEntry[] };
  const entries = Array.isArray(parsed) ? parsed : parsed.abi;
  if (!Array.isArray(entries)) {
    throw new Error("ABI must be an array or an object with an abi field");
  }
  return entries.filter((entry) => typeof entry.type === "string");
}

export type EncodedCall = {
  signature: string;
  selector: string;
  calldata: string;
};

export function encodeFunction(abi: AbiEntry[], name: string, args: string[]): EncodedCall {
  const entry = abi.find((item) => item.type === "function" && item.name === name);
  if (!entry) throw new Error(`function not present in ABI: ${name}`);
  const types = (entry.inputs ?? []).map((input) => normalizeType(input.type));
  const signature = `${name}(${types.join(",")})`;
  const head = selector(signature);
  return { signature, selector: head, calldata: `0x${head}${encodeParams(types, args)}` };
}
