import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseSseAnswer, readState, writeState } from "./feishu-bridge.mjs";

test("parseSseAnswer joins model tokens", () => {
  assert.equal(parseSseAnswer('event: token\ndata: {"delta":"你好"}\n\nevent: token\ndata: {"delta":"，Owner"}\n\n'), "你好，Owner");
});

test("state writes atomically and reads back", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "feishu-bridge-"));
  const target = path.join(dir, "state.json");
  writeState({ processed: ["om_1", "om_2"] }, target);
  assert.deepEqual(readState(target), { processed: ["om_1", "om_2"] });
});
