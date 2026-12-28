import assert from "node:assert/strict";
import { addDays, eventStatus, isPubliclyListed, normalizeRange, overlaps, weekendRange } from "./lib/event-rules.mjs";

const today = "2026-12-28";

assert.deepEqual(normalizeRange({ value: "2026-12-28", end_value: "2026-12-28" }), {
  start: "2026-12-28",
  end: "2026-12-28",
});
assert.equal(normalizeRange({ value: "nope" }), null);
assert.equal(eventStatus({ start: "2026-12-28", end: "2026-12-28" }, today), "ongoing");
assert.equal(eventStatus({ start: "2026-12-20", end: "2027-01-10" }, today), "ongoing");
assert.equal(eventStatus({ start: "2027-01-02", end: "2027-01-02" }, today), "future");
assert.equal(eventStatus({ start: "2026-12-01", end: "2026-12-10" }, today), "recent");
assert.equal(eventStatus({ start: "2026-10-01", end: "2026-11-20" }, today), "expired");
assert.equal(eventStatus(null, today), "undated");
assert.equal(isPubliclyListed("ongoing"), true);
assert.equal(isPubliclyListed("recent"), false);
assert.equal(isPubliclyListed("expired"), false);
assert.equal(overlaps({ start: "2026-12-26", end: "2026-12-27" }, "2026-12-27", "2026-12-28"), true);
assert.equal(addDays("2026-12-28", -30), "2026-11-28");
assert.deepEqual(weekendRange("2026-12-28", "this"), { from: "2027-01-02", to: "2027-01-03" });
assert.deepEqual(weekendRange("2026-12-26", "this"), { from: "2026-12-26", to: "2026-12-27" });

console.log("test eventi superati");
