import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { llmCostUsd } from "./anthropicLlm.ts";

// Runnable check for the token-cost math (Zeus/Oracle treasury accuracy).
// balanced = Sonnet ($3/1M in, $15/1M out); cache write 1.25x in, cache read 0.1x in.
describe("llmCostUsd", () => {
  it("un-cached call = input*in + output*out", () => {
    // 1M input @ $3 + 1M output @ $15 = $18
    assert.equal(llmCostUsd("balanced", { input_tokens: 1_000_000, output_tokens: 1_000_000 }), 18);
  });

  it("treats missing/null cache fields as zero (unchanged from old formula)", () => {
    const a = llmCostUsd("fast", { input_tokens: 500, output_tokens: 200 });
    const b = llmCostUsd("fast", {
      input_tokens: 500,
      output_tokens: 200,
      cache_creation_input_tokens: null,
      cache_read_input_tokens: null,
    });
    assert.equal(a, (500 / 1e6) * 1 + (200 / 1e6) * 5);
    assert.equal(a, b);
  });

  it("bills cache write at 1.25x and cache read at 0.1x of the input rate", () => {
    // balanced in-rate = $3/1M. 1M cache-create -> $3.75, 1M cache-read -> $0.30.
    const cost = llmCostUsd("balanced", {
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_input_tokens: 1_000_000,
      cache_read_input_tokens: 1_000_000,
    });
    assert.equal(cost, 3.75 + 0.3);
  });
});
