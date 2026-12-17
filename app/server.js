import { discover, searchClient, sourceUrl } from "./search.js";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, randomInt } from "node:crypto";
import { brief, judge, samples, critique, propose } from "./engine.js";
import seed from "./seed.js";
const port = Number(process.env.PORT || 4173);
const providers = JSON.parse(process.env.MODELS || "{}");
const db = new DatabaseSync(process.env.DB || "liteval.sqlite");
db.exec("CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY, body TEXT)");
const save = (c) =>
  db
    .prepare(
      "INSERT INTO cases VALUES(?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body",
    )
    .run(c.id, JSON.stringify(c));
const list = () =>
  db
    .prepare("SELECT body FROM cases ORDER BY rowid")
    .all()
    .map((r) => JSON.parse(r.body));
if (!list().length) seed.forEach(save);
function client(name) {
  if (!Object.hasOwn(providers, name)) throw Error("Unknown model");
  let { base, model, key } = providers[name];
  return async (system, user) => {
    const res = await fetch(base.replace(/\/$/, "") + "/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(120000),
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: "Bearer " + process.env[key] } : {}),
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) throw Error(name + " HTTP " + res.status);
    const choice = (await res.json()).choices[0];
    if (choice.finish_reason && choice.finish_reason !== "stop")
      throw Error(name + " incomplete completion");
    let s = choice.message.content.trim();
    if (!s) throw Error("Empty completion");
    return s.replaceAll("\r\n", "\n");
  };
}
const get = (id) => {
  const c = list().find((c) => c.id === id);
  if (!c) throw Error("Missing case");
  return c;
};
async function run(b) {
  if (b.op === "upload") {
    const { title, author, genre, style, tech, prompt, text, featured, split } =
      b;
    if (
      ![title, genre, style, tech, prompt, text].every(
        (s) => typeof s === "string" && s.trim(),
      ) ||
      typeof author !== "string" ||
      !["train", "test"].includes(split)
    )
      throw Error("Invalid work");
    const source = text.replaceAll("\r\n", "\n").trim();
    if (
      list().some(
        (x) =>
          x.split !== split &&
          (x.prompt.trim().normalize() === prompt.trim().normalize() ||
            x.texts.includes(source)),
      )
    )
      throw Error("Split conflict");
    if (list().some((x) => x.work && x.texts[0] === source))
      throw Error("Work already uploaded");
    const id = randomUUID();
    save({
      id,
      genre,
      style,
      tech,
      prompt,
      work: {
        title,
        author,
        featured: featured === true,
        url: b.url ? sourceUrl(b.url) : null,
      },
      split,
      models: ["Human"],
      texts: [source],
      reviews: [],
      created: Date.now(),
    });
    return id;
  }
  if (b.op === "draw") {
    const pool = list().filter(
      (x) => x.work?.featured && (!b.genre || x.genre === b.genre),
    );
    if (!pool.length) throw Error("没有匹配的精选作品 / No matching works");
    const w = pool[randomInt(pool.length)];
    if (!b.model) return w.id;
    const { genre, style, tech, prompt, split } = w;
    const story = await client(b.model)(
      "Write only the requested literary work in the language of the task.",
      brief(w),
    );
    const texts = [w.texts[0], story],
      models = ["Human", b.model];
    const humanIndex = randomInt(2);
    if (humanIndex) {
      texts.reverse();
      models.reverse();
    }
    const id = randomUUID();
    save({
      id,
      genre,
      style,
      tech,
      prompt,
      split,
      texts,
      models,
      sourceId: w.id,
      humanIndex,
      reviews: [],
      created: Date.now(),
    });
    return id;
  }
  if (b.op === "create") {
    let { genre, style, tech, prompt, models, split } = b;
    if (
      ![genre, style, tech, prompt].every(
        (x) => typeof x === "string" && x.trim(),
      ) ||
      !["train", "test"].includes(split)
    )
      throw Error("Invalid brief");
    if (
      list().some(
        (c) =>
          c.split !== split &&
          c.prompt.trim().normalize() === prompt.trim().normalize(),
      )
    )
      throw Error("Prompt already in another split");
    let c = {
      id: randomUUID(),
      genre,
      style,
      tech,
      prompt,
      models,
      split,
      reviews: [],
      created: Date.now(),
      taskSource:
        b.taskSource && Object.hasOwn(providers, b.taskSource)
          ? b.taskSource
          : null,
    };
    if (b.texts) {
      c.texts = b.texts.map((x) => x.replaceAll("\r\n", "\n"));
      c.models = [0, 1].map(
        (i) => b["model" + i]?.trim() || "Import " + (i + 1),
      );
    } else {
      if (!Array.isArray(models) || models.length !== 2)
        throw Error("Two models required");
      c.texts = await Promise.all(
        models.map((m) =>
          client(m)(
            "Write only the requested literary work in the language of the task.",
            brief(c),
          ),
        ),
      );
    }
    if (
      !Array.isArray(c.texts) ||
      c.texts.length !== 2 ||
      !c.texts.every((x) => typeof x === "string" && x.trim())
    )
      throw Error("Two texts required");
    if (randomInt(2)) {
      c.texts.reverse();
      c.models.reverse();
    }
    if (
      list().some(
        (x) =>
          x.split !== split &&
          x.prompt.trim().normalize() === prompt.trim().normalize(),
      )
    )
      throw Error("Split conflict");
    save(c);
    return c.id;
  }
  let c = get(b.id);
  if (b.op === "feature" && c.work) {
    c.work.featured = !!b.featured;
    save(c);
    return;
  }
  if (c.work && ["judge", "review"].includes(b.op))
    throw Error("Single work requires feedback");
  if (b.op === "judge") {
    let result = await judge(c, client(b.model));
    c = get(b.id);
    if (c.judge) (c.history ??= []).push(c.judge);
    c.judge = { ...result, model: b.model, at: Date.now() };
  } else if (b.op === "feedback") {
    const { reason, lens, target, language } = b;
    if (c.work && target !== "A") throw Error("Single work");
    const r = {
      id: randomUUID(),
      kind: "feedback",
      at: Date.now(),
      pick: null,
      reason,
      lens,
      target,
      language,
      notes: [[], []],
    };
    if (b.scores != null) {
      if (
        !c.work ||
        !Array.isArray(b.scores) ||
        b.scores.length !== 5 ||
        !b.scores.every((n) => Number.isInteger(n) && n >= 1 && n <= 5)
      )
        throw Error("Invalid scores");
      r.scores = [b.scores];
    }
    if (c.work) {
      if (
        !Array.isArray(b.notes) ||
        !b.notes.every(
          (n) =>
            typeof n.note === "string" &&
            n.note.trim() &&
            typeof n.quote === "string" &&
            n.quote.trim() &&
            Number.isInteger(n.start) &&
            n.start >= 0 &&
            c.texts[0].slice(n.start, n.start + n.quote.length) === n.quote,
        ) ||
        typeof b.edit !== "string" ||
        !b.edit.trim()
      )
        throw Error("Invalid annotations");
      r.notes = [b.notes];
      r.edits = [b.edit];
    }
    r.rows = critique(c, r);
    c.reviews.push(r);
  } else if (b.op === "review") {
    const { pick, reason, notes, scores, edits, lens } = b;
    let r = {
      id: randomUUID(),
      at: Date.now(),
      pick,
      reason,
      notes,
      scores,
      edits,
      lens,
    };
    r.rows = samples(c, r).map((x) => ({ ...x, state: "pending" }));
    if (c.split === "test") r.rows = [];
    c.reviews.push(r);
  } else if (b.op === "audit") {
    if (!["approved", "rejected", "pending"].includes(b.state))
      throw Error("Invalid state");
    const row = c.reviews.find((x) => x.id === b.review).rows[b.index];
    row.state = b.state;
    row.at = Date.now();
  } else throw Error("Unknown operation");
  save(c);
}
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  );
  try {
    if (!["localhost:" + port, "127.0.0.1:" + port].includes(req.headers.host))
      throw Error("Host");
    if (req.url === "/api") {
      res.setHeader("Content-Type", "application/json");
      let id;
      if (req.method === "POST") {
        if (
          req.headers["content-type"] !== "application/json" ||
          (req.headers.origin &&
            req.headers.origin !== "http://" + req.headers.host)
        )
          throw Error("Origin");
        let data = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          data += chunk;
          if (data.length > 2000000) throw Error("Body too large");
        }
        const body = JSON.parse(data);
        if (body.op === "discover") {
          res.end(
            JSON.stringify(
              await discover(providers[body.model], body.query, body.language),
            ),
          );
          return;
        }
        if (body.op === "propose") {
          const links = [];
          const tasks = await propose(
            body,
            body.web
              ? searchClient(providers[body.model], links)
              : client(body.model),
          );
          res.end(JSON.stringify({ tasks, links }));
          return;
        }
        id = await run(body);
      }
      res.end(
        JSON.stringify({
          cases: list(),
          models: Object.keys(providers),
          webModels: Object.keys(providers).filter((m) =>
            ["responses", "chat"].includes(providers[m].web),
          ),
          id,
        }),
      );
    } else {
      let path = req.url === "/" ? "/index.html" : req.url;
      if (!/^\/(index\.html|ink\.png|assets\/[\w-]+\.(js|css))$/.test(path)) {
        res.writeHead(404).end();
        return;
      }
      res.setHeader(
        "Content-Type",
        {
          html: "text/html",
          js: "text/javascript",
          css: "text/css",
          png: "image/png",
        }[path.split(".").pop()],
      );
      res.end(readFileSync("dist" + path));
    }
  } catch (e) {
    res.writeHead(400).end(JSON.stringify({ error: e.message }));
  }
}).listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
