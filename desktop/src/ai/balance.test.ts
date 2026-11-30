import test from "node:test";
import assert from "node:assert/strict";
import { formatUsd, isOpenRouterProvider } from "./balance.ts";

test("formatUsd formats whole dollars, cents, sub-cent spend, and tiny fractions cleanly", () => {
  assert.equal(formatUsd(0), "$0.00");
  assert.equal(formatUsd(-0.0001), "$0.00");
  assert.equal(formatUsd(18.75), "$18.75");
  assert.equal(formatUsd(1250.5), "$1,250.50");
  assert.equal(formatUsd(0.0042), "$0.0042");
  assert.equal(formatUsd(0.00003), "<$0.0001");
});

test("isOpenRouterProvider detects OpenRouter and ignores unrelated custom endpoints", () => {
  assert.equal(isOpenRouterProvider({ kind: "openrouter", baseUrl: "https://openrouter.ai/api/v1" }), true);
  assert.equal(isOpenRouterProvider({ kind: "custom", baseUrl: "https://openrouter.ai/api/v1" }), true);
  assert.equal(isOpenRouterProvider({ kind: "custom", baseUrl: "http://192.168.1.10:8000/v1" }), false);
  assert.equal(isOpenRouterProvider({ kind: "local", baseUrl: "http://127.0.0.1:11434/v1" }), false);
});
