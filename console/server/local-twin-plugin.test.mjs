import test from "node:test";
import assert from "node:assert/strict";
import { auditStatus, executeP2Approval, pluginManifest, requestP2Approval } from "./local-twin-plugin.mjs";

test("plugin exposes governed capability registry", () => {
  assert.equal(pluginManifest.id, "local-twin");
  assert.deepEqual(pluginManifest.authority.disabled, ["P3", "P4"]);
  assert.equal(pluginManifest.skills.find((skill) => skill.permission === "P2")?.enabled, true);
});

test("P2 requires explicit confirmation and matching one-time token", () => {
  const approval = requestP2Approval({ title: "test", content: "reversible test note" });
  assert.equal(approval.executionAuthorized, false);
  assert.throws(() => executeP2Approval({ token: approval.token, contentHash: approval.contentHash, confirmed: false }), /explicit_confirmation_required/);
  assert.throws(() => executeP2Approval({ token: approval.token, contentHash: "tampered", confirmed: true }), /approval_content_mismatch/);
  const receipt = executeP2Approval({ token: approval.token, contentHash: approval.contentHash, confirmed: true });
  assert.equal(receipt.status, "completed_readback_verified");
  assert.equal(receipt.reversible, true);
  assert.match(receipt.sha256, /^[a-f0-9]{64}$/);
  assert.throws(() => executeP2Approval({ token: approval.token, contentHash: approval.contentHash, confirmed: true }), /approval_already_used/);
  assert.ok(auditStatus().records >= 2);
});
