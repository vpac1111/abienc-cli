import test from "node:test";
import assert from "node:assert/strict";

import {
  encodeFunction,
  encodeParams,
  encodeWord,
  normalizeType,
  parseAbi,
  selector,
} from "../src/abi.ts";
import { parseJsonLines, toJsonLine } from "../src/stream.ts";

const ERC20 = JSON.stringify([
  {
    type: "function",
    name: "transfer",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
]);

test("normalizes bare integer types", () => {
  assert.equal(normalizeType("uint"), "uint256");
  assert.equal(normalizeType("int"), "int256");
  assert.equal(normalizeType("address"), "address");
});

test("encodes a uint word", () => {
  assert.equal(encodeWord(100n), "64".padStart(64, "0"));
});

test("static parameters keep a fixed width", () => {
  const encoded = encodeParams(["uint256", "bool"], ["100", "true"]);
  assert.equal(encoded.length, 128);
  assert.ok(encoded.endsWith("1".padStart(64, "0")));
});

test("dynamic strings carry an offset and a length", () => {
  const encoded = encodeParams(["string"], ["hi"]);
  assert.equal(BigInt(`0x${encoded.slice(0, 64)}`), 32n);
  assert.equal(encoded.length, 192);
  assert.equal(BigInt(`0x${encoded.slice(64, 128)}`), 2n);
});

test("selector output is four bytes of lowercase hex", () => {
  const first = selector("transfer(address,uint256)");
  assert.match(first, /^[0-9a-f]{8}$/);
  assert.equal(first, selector("transfer(address,uint256)"));
});

test("short addresses are left padded", () => {
  const encoded = encodeParams(["address"], ["0xabc"]);
  assert.equal(encoded, "0".repeat(61) + "abc");
});

test("parses an erc20 abi and encodes a call", () => {
  const abi = parseAbi(ERC20);
  const call = encodeFunction(abi, "transfer", ["0xabc", "100"]);
  assert.match(call.calldata, /^0x[0-9a-f]+$/);
  assert.equal(call.calldata.length, 2 + 8 + 128);
  assert.equal(call.signature, "transfer(address,uint256)");
});

test("jsonl reader skips blank lines", () => {
  const requests = parseJsonLines('{"function":"transfer","args":["0xabc","1"]}\n\n');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].function, "transfer");
  assert.deepEqual(requests[0].args, ["0xabc", "1"]);
});

test("records serialize to a single line", () => {
  const line = toJsonLine({
    function: "transfer",
    signature: "transfer(address,uint256)",
    selector: "a9059cbb",
    calldata: "0x",
    args: [],
  });
  assert.equal(line.includes("\n"), false);
  assert.equal(JSON.parse(line).selector, "a9059cbb");
});
