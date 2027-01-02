import assert from "node:assert/strict";
import test from "node:test";
import { buildPlan, zonedDate } from "./study";

test("fallback plan dates follow the user's timezone", () => {
  const now = new Date("2027-01-01T21:00:00Z");
  assert.equal(zonedDate("UTC", now), "2027-01-01");
  assert.equal(zonedDate("Asia/Almaty", now), "2027-01-02");
  const plan = buildPlan("Дроби", "начальный", "2027-01-20", 30, "Asia/Almaty", now);
  const first = plan.modules[0]?.lessons[0];
  assert.equal(first?.date, "2027-01-02");
  assert.match(plan.diagnostic, /18 дн/);
});
