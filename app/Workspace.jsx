import React, { useState } from "react";
import { Send, Shuffle, Upload, BookOpen } from "lucide-react";
import { rubric } from "./engine";
const en = localStorage.lang === "en",
  t = (a, b) => (en ? b : a);
export function Chat({ c, r, patch, send }) {
  const [target, choose] = useState(c.work ? "A" : "AB");
  const [rate, toggle] = useState(false);
  const comments = c.reviews.filter((x) => x.kind === "feedback");
  const text = r.comment || "";
  return (
    <form
      className="conversation"
      onSubmit={(e) => {
        e.preventDefault();
        send(
          {
            op: "feedback",
            id: c.id,
            target,
            lens: r.lens,
            reason: text.trim(),
            language: en ? "en" : "zh",
            scores: rate ? r.scores[0] : null,
            notes: r.notes[0],
            edit: r.edits[0],
          },
          () => patch({ comment: "" }),
        );
      }}
    >
      <p>
        {t(
          "每条点评独立保存，不必选择胜负或打分。",
          "Each comment is saved separately. No vote or score required.",
        )}{" "}
        {c.split === "test"
          ? t("留出集仅用于评测。", "Holdout only.")
          : t(
              "提交后在训练数据 → Critique 复审。",
              "Review in Datasets → Critique.",
            )}
      </p>
      <div
        className="thread"
        ref={(el) => {
          if (el) el.scrollTop = el.scrollHeight;
        }}
      >
        {comments.map((x) => (
          <div key={x.id}>
            <small>
              {x.target} · {x.lens} · {new Date(x.at).toLocaleString()}
            </small>
            <div>{x.reason}</div>
            {x.scores && <small>{x.scores[0].join(" / ")}</small>}
          </div>
        ))}
      </div>
      <div className="row">
        {!c.work && (
          <select
            aria-label="Target"
            value={target}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="AB">{t("两篇对照", "Both")}</option>
            <option>A</option>
            <option>B</option>
          </select>
        )}
        <input
          required
          aria-label="Perspective"
          value={r.lens}
          onChange={(e) => patch({ lens: e.target.value })}
        />
      </div>
      {c.work && (
        <>
          <label>
            <input
              type="checkbox"
              checked={rate}
              onChange={(e) => toggle(e.target.checked)}
            />
            {t("附上五维评分", "Add scores")}
          </label>
          {rate &&
            rubric(c).map((s, j) => (
              <div key={s} className="row rating">
                <span>{s}</span>
                <div>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      type="button"
                      key={n}
                      className={r.scores[0][j] === n ? "primary" : ""}
                      onClick={() =>
                        patch({
                          scores: [
                            r.scores[0].map((v, k) => (k === j ? n : v)),
                            r.scores[1],
                          ],
                        })
                      }
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ))}
        </>
      )}
      <textarea
        autoFocus
        rows="4"
        placeholder={t(
          "写下你的阅读感受、文本证据或修改建议…",
          "Share impressions, evidence or suggestions…",
        )}
        value={text}
        onChange={(e) => patch({ comment: e.target.value })}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            (e.ctrlKey || e.metaKey) &&
            !e.nativeEvent.isComposing
          ) {
            e.preventDefault();
            e.currentTarget.form.requestSubmit();
          }
        }}
      />
      <div className="row">
        <small>Ctrl / ⌘ + Enter</small>
        <button
          disabled={
            !text.trim() || !r.lens.trim() || (rate && r.scores[0].includes(0))
          }
          className="primary"
        >
          <Send />
          {t("发送点评", "Send comment")}
        </button>
      </div>
    </form>
  );
}

export function Library({
  cases,
  models,
  send,
  visit,
  say,
  webModels,
  request,
  wait,
}) {
  const works = cases.filter((x) => x.work);
  const [upload, show] = useState(false),
    [text, write] = useState(""),
    [model, pick] = useState(""),
    [genre, filter] = useState("");
  const pool = works.filter(
    (w) => w.work.featured && (!genre || genre === w.genre),
  );
  return (
    <>
      <div className="row top">
        <h1>{t("人类作品库", "Library")}</h1>
        <button className="primary" onClick={() => show(!upload)}>
          <Upload />
          {upload ? t("收起", "Close") : t("上传小说", "Upload fiction")}
        </button>
      </div>
      <article>
        <Discover {...{ webModels, request, send, wait, say }} />
      </article>
      {upload && (
        <article>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.target));
              send(
                {
                  ...data,
                  text,
                  featured: data.featured === "on",
                  op: "upload",
                },
                () => {
                  show(false);
                  write("");
                  say(t("已加入作品库", "Added to library"));
                },
              );
            }}
          >
            <div className="row">
              <input required name="title" placeholder={t("作品名", "Title")} />
              <input
                name="author"
                placeholder={t("作者或出处（选填）", "Author or source")}
              />
            </div>
            <input
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              onChange={async (e) => {
                const f = e.target.files[0];
                if (!f) return;
                try {
                  if (f.size > 1500000)
                    throw Error(
                      t(
                        "文件超过 1.5 MB，请分章上传",
                        "Limit 1.5 MB. Split by chapter.",
                      ),
                    );
                  write(
                    new TextDecoder("utf-8", { fatal: true }).decode(
                      await f.arrayBuffer(),
                    ),
                  );
                } catch (err) {
                  write("");
                  say(err.message);
                }
              }}
            />
            <textarea
              required
              rows="6"
              placeholder={t(
                "粘贴作品，或上传 UTF-8 TXT / Markdown。请移除文中署名。",
                "Paste text or load UTF-8 TXT / Markdown. Remove bylines.",
              )}
              value={text}
              onChange={(e) => write(e.target.value)}
            />
            <input
              required
              name="prompt"
              placeholder={t(
                "匿名创作任务，供同题对照。请勿包含作者或答案。",
                "Anonymous brief for a matched comparison",
              )}
            />
            <div className="row">
              {["genre", "style", "tech"].map((x, i) => (
                <input
                  key={x}
                  name={x}
                  required
                  defaultValue={i === 0 ? t("短篇小说", "Short fiction") : ""}
                  placeholder={en ? x : ["体裁", "风格意图", "手法"][i]}
                />
              ))}
            </div>
            <select name="split">
              <option value="test">
                {t("留出验证 · 不进训练", "Holdout only")}
              </option>
              <option value="train">
                {t("有训练授权 · 允许入库", "Authorized for training")}
              </option>
            </select>
            <label>
              <input type="checkbox" name="featured" />
              {t("标为精选，加入随机盲评池", "Feature for random draws")}
            </label>
            <button className="primary">{t("保存作品", "Save work")}</button>
          </form>
        </article>
      )}
      <div className="box">
        <h3>
          {t("随机盲评", "Random blind review")} · {pool.length}
        </h3>
        <p>
          {t(
            "从精选作品等概率抽取。选择模型后，只发送创作任务与体裁标签，同题生成一篇并打乱顺序。",
            "Uniform draw from featured works. A selected model receives only the brief and tags. Both works are shuffled.",
          )}
        </p>
        <div className="row">
          <select value={genre} onChange={(e) => filter(e.target.value)}>
            <option value="">{t("全部体裁", "All genres")}</option>
            {[...new Set(works.map((x) => x.genre))].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select value={model} onChange={(e) => pick(e.target.value)}>
            <option value="">
              {t("单篇匿名阅读", "Single anonymous read")}
            </option>
            {models.map((m) => (
              <option key={m} value={m}>
                {t("同题对照", "Compare")} · {m}
              </option>
            ))}
          </select>
          <button
            className="primary"
            disabled={!pool.length}
            onClick={() =>
              send({ op: "draw", genre, model }, (d) => visit(d.id))
            }
          >
            <Shuffle />
            {t("随机抽取", "Draw")}
          </button>
        </div>
        {!models.length && (
          <p>
            {t(
              "配置模型后可做人机对照。",
              "Configure a model for human vs AI comparisons.",
            )}
          </p>
        )}
      </div>
      {!works.length && (
        <p>
          {t(
            "上传自有或获授权的作品，再勾选精选以加入盲评池。",
            "Add your own or authorized works and feature them for random review.",
          )}
        </p>
      )}
      {works.map((c) => (
        <article key={c.id}>
          <div className="row">
            <b>
              {c.work.title} · {c.work.author}
            </b>
            <button
              onClick={() =>
                send({ op: "feature", id: c.id, featured: !c.work.featured })
              }
            >
              {c.work.featured
                ? t("★ 已精选", "★ Featured")
                : t("☆ 设为精选", "☆ Feature")}
            </button>
            <button onClick={() => visit(c.id)}>
              <BookOpen />
              {t("单篇点评", "Review")}
            </button>
          </div>
          <p>
            {c.work.url && <Sources links={[c.work.url]} />}
            {c.split} · {c.genre} · {c.style} · {c.tech} · {c.reviews.length}{" "}
            {t("条点评", "comments")}
          </p>
        </article>
      ))}
    </>
  );
}

export function AgentTasks({ models, request, wait, say, batch, webModels }) {
  const [web, online] = useState(false),
    [links, refs] = useState([]);
  const [agent, setAgent] = useState(
      models.find((m) => /judge/i.test(m)) || models[0],
    ),
    [tasks, setTasks] = useState([]),
    [count, amount] = useState(1),
    [direction, guide] = useState(""),
    [source, setSource] = useState("");
  async function propose() {
    wait(t("Judge 正在设计创作任务…", "Designing prompts…"));
    try {
      const d = await request({
        op: "propose",
        count,
        direction,
        model: agent,
        web: web && webModels.includes(agent),
        language: en ? "en" : "zh",
      });
      refs(d.links);
      setTasks(d.tasks);
      setSource(agent);
    } catch (e) {
      say(e.message);
    } finally {
      wait("");
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const { a, b, split, judge } = Object.fromEntries(
          new FormData(e.target),
        );
        batch(
          tasks.map((x) => ({
            ...x,
            op: "create",
            split,
            models: [a, b],
            taskSource: source,
          })),
          judge ? agent : null,
        );
      }}
    >
      <div className="row">
        <select
          aria-label="Judge"
          value={agent}
          onChange={(e) => setAgent(e.target.value)}
        >
          {models.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select
          aria-label="Count"
          value={count}
          onChange={(e) => amount(+e.target.value)}
        >
          {Array.from({ length: 10 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1} {t("题", "tasks")}
            </option>
          ))}
        </select>
      </div>
      <textarea
        placeholder={t(
          "出题方向（可选），例如以城市变迁为主题，分别考查留白和铺陈",
          "Optional direction, e.g. contrasting portrayals of a changing city",
        )}
        value={direction}
        onChange={(e) => guide(e.target.value)}
      />
      {webModels.includes(agent) && (
        <label>
          <input
            type="checkbox"
            checked={web}
            onChange={(e) => online(e.target.checked)}
          />
          {t("联网辅助出题", "Use web search")}
        </label>
      )}
      <Sources links={links} />
      <button type="button" onClick={propose}>
        {t("生成创作任务", "Draft tasks")}
      </button>
      {!!tasks.length && (
        <>
          <p>
            {t(
              "确认或编辑题面、体裁、风格和手法，再生成小说。",
              "Edit briefs, genres, styles and devices before generation.",
            )}
          </p>
          {tasks.map((x, i) => (
            <div key={i}>
              {Object.keys(x).map((k) => {
                const Tag = k === "prompt" ? "textarea" : "input";
                return (
                  <Tag
                    aria-label={k}
                    key={k}
                    required
                    value={x[k]}
                    onChange={(e) =>
                      setTasks(
                        tasks.map((y, j) =>
                          i === j ? { ...y, [k]: e.target.value } : y,
                        ),
                      )
                    }
                  />
                );
              })}
            </div>
          ))}
          <select name="split">
            <option value="train">{t("训练集", "Train")}</option>
            <option value="test">{t("留出验证集", "Holdout")}</option>
          </select>
          {["a", "b"].map((name, i) => (
            <label key={name}>
              {t("作者模型", "Writer")} {i + 1}　
              <select name={name} defaultValue={models[i]}>
                {models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            <input type="checkbox" name="judge" />
            {t("生成后双向评测", "Judge both orders")} · {agent}
          </label>
          <button className="primary">
            {t("生成小说", "Generate stories")}
          </button>
        </>
      )}
    </form>
  );
}
function Sources({ links }) {
  return (
    <div className="links">
      {links.map((link) => (
        <a href={link} key={link} target="_blank" rel="noopener noreferrer">
          {link}
        </a>
      ))}
    </div>
  );
}
function Discover({ webModels, request, send, wait, say }) {
  const [candidate, preview] = useState(null);
  if (!webModels.length)
    return (
      <p>
        {t(
          "联网选文需在 .env 为 Judge 配置 web 字段（responses 或 chat）。",
          "Set web to responses or chat in .env to search for fiction.",
        )}
      </p>
    );
  return (
    <>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const args = Object.fromEntries(new FormData(e.target));
          wait(t("Judge 正在查找原文…", "Searching primary texts…"));
          preview(null);
          try {
            preview(
              await request({
                ...args,
                op: "discover",
                language: en ? "en" : "zh",
              }),
            );
          } catch (err) {
            say(err.message);
          } finally {
            wait("");
          }
        }}
      >
        <div className="row">
          <select name="model">
            {webModels.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <input
            name="query"
            required
            placeholder={t(
              "检索公版小说，如近代讽刺小说中的人物描写",
              "Search public-domain fiction",
            )}
          />
          <button>{t("联网选文", "Search fiction")}</button>
        </div>
      </form>
      {candidate && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target));
            send(
              {
                ...candidate.work,
                ...data,
                op: "upload",
                split: "test",
                featured: true,
              },
              () => {
                preview(null);
                say(t("已加入精选池", "Featured"));
              },
            );
          }}
        >
          <h3>
            {candidate.work.title} · {candidate.work.author}
          </h3>
          <Sources links={[candidate.work.url]} />
          <textarea
            name="text"
            required
            rows="7"
            defaultValue={candidate.work.text}
          />
          <input name="prompt" required defaultValue={candidate.work.prompt} />
          <div className="row">
            {["genre", "style", "tech"].map((x) => (
              <input
                required
                key={x}
                name={x}
                defaultValue={candidate.work[x]}
              />
            ))}
          </div>
          <label>
            <input type="checkbox" required />
            {t(
              "我已对照来源核实原文、署名和使用权限。仅用于留出评测。",
              "I verified the passage, attribution and permissions. Holdout only.",
            )}
          </label>
          <button className="primary">{t("加入精选池", "Add to pool")}</button>
        </form>
      )}
    </>
  );
}
