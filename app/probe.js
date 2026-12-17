import { features } from "./engine.js";

// A low-capacity diagnostic for surface shortcuts, never a quality score.
function difference(c, pick) {
  const scale = (s) => features(s).map(Math.log1p);
  const a = scale(c.texts[pick]),
    b = scale(c.texts[1 - pick]);
  return a.map((v, j) => Math.tanh(v - b[j]));
}
function fit(train, conditional) {
  const weights = new Map();
  function groups({ style, lens }) {
    const keys = conditional
      ? ["global", "s:" + style, "l:" + lens]
      : ["global"];
    return keys.map((k) => {
      if (!weights.has(k)) weights.set(k, [0, 0, 0]);
      return weights.get(k);
    });
  }
  function margin(x) {
    return groups(x).reduce(
      (sum, w) => sum + w.reduce((v, b, i) => v + b * x.d[i], 0),
      0,
    );
  }
  // Batch gradient ascent on regularized pairwise log likelihood.
  for (let epoch = 0; epoch < 100; epoch++) {
    const delta = new Map();
    for (const x of train) {
      let residual = 1 / (1 + Math.exp(margin(x)));
      for (const w of groups(x)) {
        if (!delta.has(w)) delta.set(w, [0, 0, 0]);
        x.d.forEach((d, i) => (delta.get(w)[i] += residual * d));
      }
    }
    for (const [w, g] of delta)
      g.forEach((v, i) => (w[i] += 0.3 * (v / train.length - 0.02 * w[i])));
  }
  return margin;
}
export function experiment(cases) {
  const train = [],
    test = [],
    seen = new Set();
  for (const c of cases) {
    if (c.split === "demo") continue;
    for (const r of c.reviews) {
      if (
        r.pick == null ||
        r.pick === 2 ||
        c.texts[0].trim() === c.texts[1].trim()
      )
        continue;
      const x = { style: c.style, lens: r.lens, d: difference(c, r.pick) };
      if (c.split === "test") test.push(x);
      if (c.split === "train") {
        let row = r.rows.find((a) => a.kind === "RM" && a.state === "approved");
        if (!row) continue;
        let key = JSON.stringify(row.data);
        if (!seen.has(key)) {
          train.push(x);
          seen.add(key);
        }
      }
    }
  }
  const report = { train: train.length, test: test.length };
  if (!train.length || !test.length) return report;
  report.results = [false, true].map((flag) => {
    const margin = fit(train, flag);
    const scores = test.map((x) => margin(x));
    const hits = scores.map((v) => (v > 0 ? 1 : v === 0 ? 0.5 : 0));
    const rates = [...new Set(test.map((x) => x.style))].map((s) =>
      mean(hits.filter((_, i) => test[i].style === s)),
    );
    return {
      accuracy: mean(hits),
      macro: mean(rates),
      worst: Math.min(...rates),
      loss: mean(scores.map((z) => Math.log1p(Math.exp(-z)))),
    };
  });
  return report;
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
