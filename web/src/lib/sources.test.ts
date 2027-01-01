import assert from "node:assert/strict";
import test from "node:test";
import { sourcesLabel } from "./sources.ts";
import { inkOn, mascotAccent } from "./types.ts";

test("Russian source plurals", () => {
  assert.equal(sourcesLabel(1, "ru"), "1 источник");
  assert.equal(sourcesLabel(2, "ru"), "2 источника");
  assert.equal(sourcesLabel(3, "ru"), "3 источника");
  assert.equal(sourcesLabel(4, "ru"), "4 источника");
  assert.equal(sourcesLabel(5, "ru"), "5 источников");
  assert.equal(sourcesLabel(11, "ru"), "11 источников");
  assert.equal(sourcesLabel(21, "ru"), "21 источник");
  assert.equal(sourcesLabel(22, "ru"), "22 источника");
});

test("accent ink meets contrast on mascot colors", () => {
  for (const accent of Object.values(mascotAccent)) {
    assert.equal(inkOn(accent), "#111111");
  }
});
