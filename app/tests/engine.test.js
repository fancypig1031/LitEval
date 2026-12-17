import test from "node:test";
import assert from "node:assert/strict";
import {
  features,
  anchors,
  judge,
  samples,
  performance,
  polarized,
} from "../engine.js";
import { experiment } from "../probe.js";
import seed from "../seed.js";
const c = seed[0];
const r = {
  scores: [
    [4, 4, 3, 5, 4],
    [3, 4, 4, 4, 4],
  ],
  reason: "证据",
  edits: [...c.texts],
  notes: [[], []],
  pick: 0,
  lens: "意境",
};
test("profile counts repeated trigrams without scoring", () =>
  assert.deepEqual(features("哈哈哈哈"), [4, 4, 50]));
test("intent changes evidence", () =>
  assert.notDeepEqual(anchors(c), anchors(seed[1])));
test("tie, identical pair and holdout suppress preferences", () => {
  assert.equal(samples(c, { ...r, pick: 2 }).length, 0);
  assert.equal(samples({ ...c, split: "test" }, r).length, 0);
  assert(
    !samples({ ...c, texts: [c.texts[0], c.texts[0]] }, r).some(
      (x) => x.kind === "RM",
    ),
  );
});
test("revision does not change original preference", () => {
  const rows = samples(c, {
    ...r,
    edits: ["改稿", c.texts[1]],
    notes: [[{ start: 0, quote: "最后", note: "删去" }], []],
  });
  assert.equal(rows.length, 4);
  assert.equal(rows[2].data.chosen, c.texts[0]);
  assert.match(rows[1].data.messages[0].content, /删去/);
});
test("rejects invented quote and invalid scores", () => {
  assert.throws(() =>
    samples(c, {
      ...r,
      notes: [[{ start: 0, quote: "虚构", note: "删去" }], []],
    }),
  );
  assert.throws(() => samples(c, { ...r, scores: [[6], []] }));
});
const answer = (winner) =>
  JSON.stringify({ winner, scores: r.scores, reason: "proof" });
test("reverse mapping and unstable first position", async () => {
  let i = 0;
  const j = await judge(c, () => answer(i++ ? "B" : "A"));
  assert.equal(j.winner, 0);
  assert.deepEqual(j.votes[1].scores[0], r.scores[1]);
  assert.equal((await judge(c, () => answer("A"))).winner, null);
  await assert.rejects(judge(c, () => answer("neither")));
});
test("opposite choices require distinct lenses", () => {
  assert(!polarized([r, { ...r, pick: 1 }]));
  assert(polarized([r, { ...r, pick: 1, lens: "节奏" }]));
});
test("style macro weights rare styles equally", () => {
  assert.deepEqual(
    performance(
      [
        { c, r },
        { c, r },
        { c: seed[1], r },
      ],
      c.models[0],
    ),
    { macro: 0.5, floor: 0, styles: 2 },
  );
});
test("conditional probe learns opposite surface preferences from reviewed RM only", () => {
  const cases = ["A", "B"].flatMap((lens, pick) =>
    ["train", "test"].map((split) => ({
      ...c,
      split,
      reviews: [
        {
          ...r,
          lens,
          pick,
          rows: [{ kind: "RM", state: "approved", data: { lens } }],
        },
      ],
    })),
  );
  const x = experiment(cases);
  assert.equal(x.results[0].accuracy, 0.5);
  assert.equal(x.results[1].accuracy, 1);
  assert.equal(experiment(seed).train, 0);
});
import { propose, critique } from "../engine.js";
import { discover } from "../search.js";
test("agent rejects duplicate tasks and malformed metadata", async () => {
  const task = {
    genre: "fiction",
    tech: "subtext",
    style: "dry",
    prompt: "rain",
  };
  await assert.rejects(
    propose({ language: "en", direction: "", count: 2 }, async () =>
      JSON.stringify([task, task]),
    ),
  );
  await assert.rejects(
    propose({ language: "en", direction: "", count: 1 }, async () => "[{}]"),
  );
});
test("critique targets only the requested original and has no vote", () => {
  const comment = { lens: "reader", target: "B", reason: "ending" };
  const rows = critique(c, comment);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "Critique");
  assert(!rows[0].data.messages[0].content.includes(c.texts[0]));
  assert.equal(critique({ ...c, split: "test" }, comment).length, 0);
  assert.equal(
    experiment([{ ...c, split: "test", reviews: [{ ...comment, pick: null }] }])
      .test,
    0,
  );
});
test("Responses web search rejects an uncited passage URL", async (context) => {
  const item = {
    title: "story",
    author: "writer",
    url: "https://example.org/one",
    text: "story",
    prompt: "task",
    genre: "fiction",
    style: "dry",
    tech: "tone",
  };
  const provider = {
    model: "judge",
    base: "https://example.org",
    web: "responses",
  };
  context.mock.method(globalThis, "fetch", async (url, { body }) => {
    assert.equal(JSON.parse(body).tools[0].type, "web_search");
    return Response.json({
      output: [
        {
          type: "web_search_call",
          action: { sources: [{ url: "https://example.org/one" }] },
        },
        { type: "message", content: [{ text: JSON.stringify(item) }] },
      ],
    });
  });
  assert.equal((await discover(provider, "query", "en")).work.title, "story");
  item.url = "https://example.org/two";
  await assert.rejects(discover(provider, "query", "en"), /Citation mismatch/);
});
