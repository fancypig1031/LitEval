import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
const mock = createServer(async (req, res) => {
  let s = "";
  for await (const chunk of req) s += chunk;
  const { messages, model, web_search_options } = JSON.parse(s);
  if (web_search_options) {
    const url = "https://example.org/story";
    const item = {
      genre: "Fiction",
      style: "Quiet",
      tech: "Detail",
      prompt: "The last tram",
    };
    const data = messages[0].content.includes("primary text archive")
      ? { ...item, url, author: "Writer", title: "Tram", text: "A passenger." }
      : [{ ...item, prompt: "The last train" }];
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify(data),
              annotations: [{ url_citation: { url } }],
            },
          },
        ],
      }),
    );
    return;
  }
  let content = model + " story";
  if (model === "judge") {
    let { A } = JSON.parse(messages[1].content);
    content = JSON.stringify({
      scores: [
        [4, 4, 4, 4, 4],
        [3, 3, 3, 3, 3],
      ],
      winner: A.startsWith("ink") ? "A" : "B",
      reason: "proof",
    });
  }
  res.end(JSON.stringify({ choices: [{ message: { content } }] }));
}).listen(0, "127.0.0.1");
await once(mock, "listening");
process.env.MODELS = JSON.stringify(
  Object.fromEntries(
    ["ink", "reed", "judge"].map((model) => [
      model,
      {
        model,
        base: "http://127.0.0.1:" + mock.address().port,
        web: model === "judge" ? "chat" : undefined,
      },
    ]),
  ),
);
process.env.DB = ":memory:";
process.env.PORT = "47832";
await import("./server.js");
const url = "http://127.0.0.1:47832";
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
try {
  let p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(4000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(url);
  let click = (s) => p.getByText(s, { exact: true }).first().click();
  await p.waitForSelector(".prose");
  await p.waitForLoadState("networkidle");
  await p.screenshot({ path: "../desktop.png", fullPage: true });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: "../mobile.png" });
  assert(await p.evaluate(() => document.body.scrollWidth <= 390));
  await p.setViewportSize({ width: 1440, height: 960 });
  await click("批注");
  await p.locator("textarea").first().click();
  await p.keyboard.press("Control+a");
  await p.locator("[name=note]").fill("精简");
  await click("保存批注");
  await click("修改");
  await p.locator("[name=edit]").fill("改稿。");
  await click("保留原文并保存修订");
  await click("A 更好");
  await click("提交评测");
  for (const b of await p.locator(".rating button").all())
    if ((await b.innerText()) === "4") await b.click();
  await p.locator("textarea").fill("保留了意象。");
  await click("确认提交");
  await click("已记录评测");
  await click("训练数据");
  await p.locator("select").first().selectOption("demo");
  await click("通过");
  const dl = p.waitForEvent("download");
  await click("导出 JSONL · 1");
  assert((await dl).suggestedFilename() === "demo-DPO.jsonl");
  await click("分析洞察");
  await click("训练并验证");
  await p.getByText("Train 0 · Test 0").waitFor();
  await click("自动评测");
  await click("批量生成");
  await p.locator("textarea").fill("prompt1\nprompt2");
  for (let x of ["genre", "style", "tech"])
    await p.locator("[name=" + x + "]").fill(x);
  await click("开始");
  await click("任务完成");
  let api = async (b) =>
    (
      await fetch(url + "/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(b),
      })
    ).json();
  let d = await (await fetch(url + "/api")).json();
  assert.equal(d.cases.length, 7);
  assert.equal(d.cases[0].id, "demo0");
  let r = d.cases[0].reviews[0];
  assert.equal(r.rows.length, 4);
  let x = await api({ op: "judge", id: d.cases[5].id, model: "judge" });
  assert.equal(x.cases[5].models[x.cases[5].judge.winner], "ink");
  let b = {
    op: "create",
    prompt: "test",
    split: "test",
    genre: "x",
    tech: "y",
    style: "z",
    texts: ["a", "b"],
  };
  let { id } = await api(b);
  assert(id);
  assert((await api({ ...b, split: "train" })).error);
  let result = await api({ ...r, id, op: "review", notes: [[], []] });
  assert.equal(result.cases.at(-1).reviews[0].rows.length, 0);
  await click("Judge 出题");
  await p.locator("section input[type=checkbox]").check();
  await click("生成创作任务");
  await click("生成小说");
  await click("任务完成");
  await click("作品库");
  await p.locator("[name=query]").fill("short story");
  await click("联网选文");
  await p.locator("form input[type=checkbox]").check();
  await click("加入精选池");
  await click("已加入精选池");
  const drawn = await api({ op: "draw", model: "ink" });
  const pair = drawn.cases.at(-1);
  assert.equal(pair.texts[pair.humanIndex], "A passenger.");
  assert.equal(pair.split, "test");
  await click("随机抽取");
  await p.getByText("A passenger.", { exact: true }).waitFor();
  await click("作品库");
  await click("上传小说");
  await p.locator("input[type=file]").setInputFiles({
    name: "novel.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("正文内容"),
  });
  for (const name of ["title", "prompt", "style", "tech"])
    await p.locator("[name=" + name + "]").fill("novel " + name);
  await p.locator("[name=split]").selectOption("train");
  await click("保存作品");
  await click("已加入作品库");
  await p.getByText("单篇点评", { exact: true }).last().click();
  await click("自由点评");
  await p.locator("textarea").fill("这段节奏很有意思");
  await click("发送点评");
  await p.locator(".thread").getByText("这段节奏很有意思").waitFor();
  await p.keyboard.press("Escape");
  await click("训练数据");
  await p.locator("select").nth(1).selectOption("Critique");
  await click("通过");
  await p.getByText("导出 JSONL · 1").waitFor();
  await p.locator("[title=Theme]").click();
  await p.locator(".tools button").first().click();
  await p.waitForSelector(".dark .prose");
  await click("Blind review");
  for (const label of [
    "Human review",
    "Automation",
    "Insights",
    "Datasets",
    "Library",
  ]) {
    await p.getByText(label, { exact: true }).first().click();
    await p.setViewportSize({ width: 390, height: 844 });
    assert(await p.evaluate(() => document.body.scrollWidth <= 390), label);
  }
  assert.deepEqual(errors, []);
  console.log("Browser, mock generation, judge, review, download, splits OK");
  await browser.close();
  process.exit(0);
} catch (e) {
  console.error(e);
  await browser.close();
  process.exit(1);
}
