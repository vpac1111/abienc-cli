# abienc-cli

Encode EVM function calldata from a JSON ABI and a comma separated argument list.
Supported types: `address`, `bool`, `uintN`, `intN`, `bytesN`, `bytes`, `string`.

```sh
node --experimental-strip-types src/cli.ts erc20.json transfer --args 0xabc,100
# 0xa9059cbb...
```

`--jsonl` prints one JSON object per call. `--batch calls.jsonl` reads records like
`{"function": "transfer", "args": ["0xabc", "100"]}` and encodes each line.

```sh
node --experimental-strip-types --test tests/
```

MIT licensed.
