import test from "node:test";
import assert from "node:assert/strict";

import { encodeWord, hexToBytes } from "../src/abi.ts";

test("encodes zero as a full width word", () => {
  assert.equal(encodeWord(0n), "0".repeat(64));
});

test("encodes the maximum uint256 value", () => {
  assert.equal(encodeWord((1n << 256n) - 1n), "f".repeat(64));
});

test("wraps negative values into two's complement", () => {
  assert.equal(encodeWord(-1n), "f".repeat(64));
});

test("rejects values wider than 256 bits", () => {
  assert.throws(() => encodeWord(1n << 256n), /out of 256-bit range/);
});

test("hex decoding tolerates a 0x prefix", () => {
  assert.deepEqual(Array.from(hexToBytes("0x00ff")), [0, 255]);
});
