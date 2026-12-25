import { test } from "node:test";
import assert from "node:assert/strict";
import { seal, unseal } from "./crypto.ts";

test("locked files open only with the passphrase, typed any which way", async () => {
  const f = await seal({ secret: "tide pools" }, "abcd-efgh-2345");
  assert.ok(!f.includes("tide"));
  assert.deepEqual(await unseal(f, "ABCD efgh 2345"), { secret: "tide pools" });
  await assert.rejects(unseal(f, "abcd-efgh-9999"));
});
