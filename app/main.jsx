import { Chat, Library, AgentTasks } from "./Workspace";
import { BookOpen, MessageSquare } from "lucide-react";
import { experiment } from "./probe.js";
import React, { useState as state } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  User,
  Bot,
  BarChart3,
  Database,
  Moon,
  Sun,
  Settings,
  ChevronLeft,
  ChevronRight,
  Feather,
  Pencil,
  PenSquare,
  Flag,
  ArrowRight,
  X,
  Plus,
  Check,
} from "lucide-react";
import { features, rubric, anchors, polarized, performance } from "./engine";
import "./style.css";
let en = localStorage.lang === "en";
const t = (a, b) => (en ? b : a),
  AB = ["A", "B", t("平局", "Tie")];
const tabs = [
  t("人工评测", "Human review"),
  t("自动评测", "Automation"),
  t("分析洞察", "Insights"),
  t("训练数据", "Datasets"),
  t("作品库", "Library"),
];
const blank = (c) => ({
  pick: null,
  reason: "",
  lens: t("自由阅读", "General reader"),
  notes: [[], []],
  edits: [...c.texts],
  scores: [Array(5).fill(0), Array(5).fill(0)],
});
const unique = (a) => [...new Set(a)];
function Select({ items, value, set, label }) {
  return (
    <select
      aria-label={label || items[0]}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {items.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
}
function Modal({ title, close, children }) {
  React.useEffect(() => {
    const escape = (event) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [close]);
  return (
    <div className="veil">
      <section role="dialog" aria-label={title}>
        <div className="row">
          <h2>{title}</h2>
          <button onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
async function request(b) {
  const res = await fetch(
    "/api",
    b
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(b),
        }
      : {},
  );
  const data = await res.json();
  if (data.error) throw Error(data.error);
  return data;
}
function App({ init }) {
  const [db, update] = state(init),
    [page, go] = state(0),
    [dark, theme] = state(localStorage.dark === "true"),
    [modal, open] = state(""),
    [busy, wait] = state(""),
    [msg, say] = state(""),
    [id, choose] = state(init.cases[0].id),
    [genre, filter] = state(""),
    [drafts, put] = state({}),
    [side, focus] = state(0),
    [quote, select] = state(null),
    [size, font] = state(+localStorage.font || 18);
  const { cases, models } = db,
    all = t("混合体裁", "All genres"),
    queue = cases.filter((x) => !genre || x.genre === genre),
    c = queue.find((x) => x.id === id) || queue[0],
    pos = queue.indexOf(c),
    r = drafts[c.id] || blank(c);
  const patch = (o) => put({ ...drafts, [c.id]: { ...r, ...o } }),
    replace = (key, i, v) =>
      patch({ [key]: r[key].map((x, j) => (i === j ? v : x)) });
  const move = (n) => {
    choose(queue[(pos + n + queue.length) % queue.length].id);
    window.scrollTo(0, 0);
  };
  const visit = (id) => {
    filter("");
    choose(id);
    go(0);
    window.scrollTo(0, 0);
  };
  async function send(body, done) {
    wait(t("处理中…", "Processing…"));
    try {
      let d = await request(body);
      update(d);
      done?.(d);
    } catch (e) {
      say(e.message);
    } finally {
      wait("");
    }
  }
  const close = () => open("");
  const pref = (
    <div className="choices">
      {[0, 2, 1].map((i) => (
        <button
          key={i}
          className={r.pick === i ? "primary" : ""}
          onClick={() => patch({ pick: i })}
        >
          {i === 2 ? t("势均力敌", "Tie") : AB[i] + t(" 更好", " wins")}
        </button>
      ))}
    </div>
  );
  return (
    <div className={dark ? "dark" : ""} style={{ "--size": size + "px" }}>
      <header>
        <div className="bar">
          <strong>
            <Layers size={32} strokeWidth={2.3} />
            LitEval
          </strong>
          <nav>
            {tabs.map((s, i) => {
              let Icon = [User, Bot, BarChart3, Database, BookOpen][i];
              return (
                <button
                  key={s}
                  onClick={() => go(i)}
                  className={page === i ? "active" : ""}
                >
                  <Icon />
                  {s}
                </button>
              );
            })}
          </nav>
          <div className="tools">
            <button
              title="中文 / English"
              onClick={() => {
                localStorage.lang = en ? "zh" : "en";
                location.reload();
              }}
            >
              {en ? "EN" : "中"} ﹀
            </button>
            <button
              title="Theme"
              onClick={() => {
                localStorage.dark = !dark;
                theme(!dark);
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button title="Settings" onClick={() => open("settings")}>
              <Settings />
            </button>
            <b className="avatar">L</b>
          </div>
        </div>
      </header>
      <main>
        {!page ? (
          <>
            <div className="row top">
              <h1>{t("盲评工作台", "Blind review")}</h1>
              <Select
                items={[all, ...unique(cases.map((x) => x.genre))]}
                value={genre || all}
                set={(v) => filter(v === all ? "" : v)}
              />
              <div className="pager">
                <progress value={pos + 1} max={queue.length} />
                {[pos + 1, queue.length]
                  .map((n) => String(n).padStart(2, "0"))
                  .join(" / ")}
                <button aria-label="Previous" onClick={() => move(-1)}>
                  <ChevronLeft />
                </button>
                <button aria-label="Next" onClick={() => move(1)}>
                  <ChevronRight />
                </button>
              </div>
            </div>
            <div className="brief">
              <div className="line">
                <Feather />
                <b>{t("创作任务", "Writing brief")}</b>
                {[c.genre, c.style, c.tech].map((s, i) => (
                  <small key={i}>{s}</small>
                ))}
                {!!c.reviews.length && <small>✓ {c.reviews.length}</small>}
              </div>
              <div>{c.prompt}</div>
            </div>
            {(c.work || c.sourceId) && !!c.reviews.length && (
              <details className="box">
                <summary>{t("查看来源（揭盲）", "Reveal sources")}</summary>
                {c.models.map((m, i) => {
                  const w =
                    c.work || cases.find((x) => x.id === c.sourceId)?.work;
                  return (
                    <p key={i}>
                      {AB[i]} ·{" "}
                      {c.work || c.humanIndex === i
                        ? w?.title + " · " + w?.author
                        : m}
                    </p>
                  );
                })}
              </details>
            )}
            <div className={c.work ? "single" : "pair"}>
              {c.texts.map((s, i) => (
                <article key={c.id + i}>
                  <div className="row head">
                    <b className="badge">{AB[i]}</b>
                    <b>
                      {t("文本 ", "Text ")}
                      {AB[i]}
                    </b>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        focus(i);
                        let el = document.getElementById("text" + i),
                          sel = getSelection();
                        let q = null;
                        if (
                          sel.rangeCount &&
                          el.contains(sel.anchorNode) &&
                          el.contains(sel.focusNode) &&
                          sel.toString().trim()
                        ) {
                          let range = sel.getRangeAt(0),
                            before = range.cloneRange();
                          before.selectNodeContents(el);
                          before.setEnd(
                            range.startContainer,
                            range.startOffset,
                          );
                          q = {
                            start: before.toString().length,
                            quote: range.toString(),
                          };
                        }
                        select(q);
                        open("note");
                      }}
                    >
                      <Pencil />
                      {t("批注", "Note")}
                      {r.notes[i].length || ""}
                    </button>
                    <i />
                    <button
                      onClick={() => {
                        focus(i);
                        open("edit");
                      }}
                    >
                      <PenSquare />
                      {t("修改", "Edit")}
                      {r.edits[i] !== s && " •"}
                    </button>
                  </div>
                  <div className="prose" id={"text" + i}>
                    {s.split(/(\n\n)/).map((part, n) =>
                      part === "\n\n" ? (
                        <span className="gap" key={n}>
                          {part}
                        </span>
                      ) : (
                        part
                      ),
                    )}
                  </div>
                  <footer>
                    {t("字数", "Characters")}　{features(s)[0]}
                  </footer>
                </article>
              ))}
            </div>
            <div className="actions">
              <button
                className={c.work ? "primary" : ""}
                onClick={() => open("chat")}
              >
                <MessageSquare />
                {t("自由点评", "Comment")}
              </button>
              {!c.work && (
                <>
                  <button onClick={() => move(1)}>
                    <Flag />
                    {t("跳过", "Skip")}
                  </button>
                  <i />
                  {pref}
                  <i />
                  <button className="primary" onClick={() => open("score")}>
                    {t("提交评测", "Submit review")} <ArrowRight />
                  </button>
                </>
              )}
            </div>
          </>
        ) : page === 4 ? (
          <Library
            {...{
              cases,
              models,
              send,
              visit,
              say,
              webModels: db.webModels,
              request,
              wait,
            }}
          />
        ) : page === 1 ? (
          <Auto {...{ db, update, send, visit, wait, say }} />
        ) : page === 2 ? (
          <Insights {...{ cases, visit }} />
        ) : (
          <Data {...{ cases, send }} />
        )}
      </main>
      {modal === "chat" && (
        <Modal title={t("自由点评", "Comment")} close={close}>
          <Chat {...{ c, r, patch, send }} />
        </Modal>
      )}
      {modal === "settings" && (
        <Modal title={t("工作台设置", "Settings")} close={close}>
          <label>
            {t("阅读字号", "Reading size")} · {size}px
            <input
              type="range"
              min="15"
              max="26"
              value={size}
              onChange={(e) => {
                localStorage.font = e.target.value;
                font(e.target.value);
              }}
            />
          </label>
          <h3>{t("可用模型", "Models")}</h3>
          {models.join(" · ") ||
            t(
              "未配置。复制 app/.env.example 为 .env，填写模型及密钥后重启。",
              "Copy app/.env.example to .env, configure models and restart.",
            )}
          <p>
            {t(
              "内置五组原创示例，模型名为虚构代号。数据保存在本机。切换语言将清除未提交草稿。",
              "Five original fixtures with fictitious model IDs. Local storage. Language switching resets drafts.",
            )}
          </p>
        </Modal>
      )}
      {modal === "note" && (
        <Modal
          title={AB[side] + " · " + t("原文批注", "Annotation")}
          close={close}
        >
          {r.notes[side].map((n, j) => (
            <blockquote key={j}>
              {n.quote} — {n.note}
              <button
                onClick={() =>
                  replace(
                    "notes",
                    side,
                    r.notes[side].filter((x) => x !== n),
                  )
                }
              >
                <X />
              </button>
            </blockquote>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              replace("notes", side, [
                ...r.notes[side],
                { ...quote, note: e.target.note.value },
              ]);
              close();
            }}
          >
            <p>
              {t(
                "选中原文中的片段，再填写批注。",
                "Select a passage, then add a note.",
              )}
            </p>
            <textarea
              readOnly
              rows="6"
              value={c.texts[side]}
              onSelect={({ target: a }) =>
                a.selectionEnd > a.selectionStart &&
                select({
                  start: a.selectionStart,
                  quote: a.value.slice(a.selectionStart, a.selectionEnd),
                })
              }
            />
            <blockquote>{quote?.quote}</blockquote>
            <textarea
              name="note"
              required
              placeholder={t("批注内容", "Comment")}
            />
            <button disabled={!quote?.quote.trim()} className="primary">
              {t("保存批注", "Save note")}
            </button>
          </form>
        </Modal>
      )}
      {modal === "edit" && (
        <Modal
          title={AB[side] + " · " + t("人工修订", "Revision")}
          close={close}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              replace("edits", side, e.target.edit.value);
              close();
            }}
          >
            <textarea
              rows="12"
              name="edit"
              required
              defaultValue={r.edits[side]}
            />
            <button className="primary">
              {t("保留原文并保存修订", "Save alongside original")}
            </button>
          </form>
        </Modal>
      )}
      {modal === "score" && (
        <Modal title={t("多维评测", "Evaluation")} close={close}>
          {pref}
          <p>
            {t(
              "1 未达成 · 3 合格 · 5 出色　独立评价技艺与个人偏好",
              "1 Poor · 3 Adequate · 5 Excellent. Rate craft independently of taste.",
            )}
          </p>
          <details>
            <summary>{t("本题评分依据", "Evidence prompts")}</summary>
            {anchors(c, en).map((s) => (
              <p key={s}>{s}</p>
            ))}
          </details>
          <div className="row rating">
            <span />
            {["A", "B"].map((x) => (
              <b key={x}>{x}</b>
            ))}
          </div>
          {rubric(c).map((s, j) => (
            <div className="row rating" key={s}>
              <span>
                {s.split(" / ")[en ? 1 : 0]}
                {!en && s.includes("·") ? " ·" + s.split("·")[1] : ""}
              </span>
              {[0, 1].map((i) => (
                <div key={i}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      className={r.scores[i][j] === n ? "primary" : ""}
                      onClick={() =>
                        replace(
                          "scores",
                          i,
                          r.scores[i].map((x, k) => (k === j ? n : x)),
                        )
                      }
                    >
                      {n}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ))}
          <label>
            {t("审美视角", "Reader perspective")}
            <input
              value={r.lens}
              onChange={(e) => patch({ lens: e.target.value })}
            />
          </label>
          <textarea
            placeholder={t(
              "评价理由与文本证据（必填）",
              "Reason and evidence (required)",
            )}
            value={r.reason}
            onChange={(e) => patch({ reason: e.target.value })}
          />
          <button
            className="primary"
            disabled={
              r.pick === null ||
              !r.reason.trim() ||
              !r.lens.trim() ||
              r.scores.flat().includes(0)
            }
            onClick={() =>
              send({ ...r, id: c.id, op: "review" }, () => {
                patch(blank(c));
                close();
                move(1);
                say(t("已记录评测", "Review saved"));
              })
            }
          >
            <Check />
            {t("确认提交", "Confirm")}
          </button>
        </Modal>
      )}
      {busy && (
        <div className="veil">
          <b className="toast">{busy}</b>
        </div>
      )}
      {msg && (
        <button className="toast" onClick={() => say("")}>
          {msg}
          <X />
        </button>
      )}
    </div>
  );
}
function Auto({
  db: { cases, models, webModels },
  update,
  send,
  visit,
  wait,
  say,
}) {
  const [mode, set] = state(""),
    [model, pick] = state(models[0]),
    [auto, toggle] = state(false);
  async function batch(items, judgeModel = auto ? model : null) {
    let errors = [];
    for (const [i, b] of items.entries()) {
      wait(i + 1 + " / " + items.length);
      try {
        let d = await request(b);
        update(d);
        if (judgeModel && b.op === "create") {
          d = await request({ op: "judge", id: d.id, model: judgeModel });
          update(d);
        }
      } catch (e) {
        errors.push("#" + (i + 1) + " " + e.message);
      }
    }
    wait("");
    say(errors.join(" · ") || t("任务完成", "Done"));
    set("");
  }
  return (
    <>
      <div className="row top">
        <h1>{tabs[1]}</h1>
        <button disabled={!model} onClick={() => set("agent")}>
          {t("Judge 出题", "Judge tasks")}
        </button>
        <button onClick={() => set("import")}>
          {t("导入文本对", "Paste pair")}
        </button>
        <button
          className="primary"
          disabled={!model}
          onClick={() => set("batch")}
        >
          <Plus />
          {t("批量生成", "Generate")}
        </button>
      </div>
      <div className="row box">
        {model ? (
          <>
            <Select items={models} value={model} set={pick} />
            <button
              disabled={!cases.some((c) => !c.judge && !c.work)}
              onClick={() =>
                batch(
                  cases
                    .filter((c) => !c.judge && !c.work)
                    .map((c) => ({ op: "judge", id: c.id, model })),
                )
              }
            >
              {t("双向评测所有待评文本", "Judge all pending pairs twice")}
            </button>
          </>
        ) : (
          t(
            "客观分析已启用。接入模型以生成作品和使用双向裁判，配置方法见右上角设置。",
            "Metrics active. Configure a model in Settings for generation and judging.",
          )
        )}
      </div>
      {cases
        .filter((c) => !c.work)
        .map((c) => (
          <article key={c.id}>
            <div className="row">
              <b>{c.prompt}</b>
              <button onClick={() => visit(c.id)}>{t("盲评", "Read")}</button>
              {model && (
                <button onClick={() => send({ op: "judge", id: c.id, model })}>
                  {t("双向裁判", "Judge ×2")}
                </button>
              )}
            </div>
            <p>{[c.split, c.genre, c.style, c.tech].join(" · ")}</p>
            <div className="pair">
              {c.texts.map((s, i) => (
                <div key={i}>
                  <b>{AB[i]}</b>　
                  {features(s)
                    .map(
                      (n, j) =>
                        [
                          t("字数 ", "Chars "),
                          t("平均句长 ", "Units/sentence "),
                          t("三元重复率 ", "Repeated triples "),
                        ][j] +
                        n +
                        (j === 2 ? "%" : ""),
                    )
                    .join("　")}
                </div>
              ))}
            </div>
            {c.judge && (
              <details>
                <summary>
                  {c.judge.model} ·{" "}
                  {AB[c.judge.winner] || t("换序不稳定", "Unstable")}
                </summary>
                {c.judge.votes.map((v, i) => (
                  <p key={i}>
                    {i ? "BA" : "AB"} → {AB[v.winner]} · A [
                    {v.scores[0].join(", ")}] B [{v.scores[1].join(", ")}]　
                    {v.reason}
                  </p>
                ))}
              </details>
            )}
          </article>
        ))}
      {mode === "agent" && (
        <Modal
          title={t("Judge 自动出题", "Judge task design")}
          close={() => set("")}
        >
          <AgentTasks {...{ models, request, wait, say, batch, webModels }} />
        </Modal>
      )}
      {mode && mode !== "agent" && (
        <Modal
          title={
            mode === "batch"
              ? t("批量生成", "Batch")
              : t("导入文本对", "Import")
          }
          close={() => set("")}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              let { prompt, a, b, ...meta } = Object.fromEntries(
                new FormData(e.target),
              );
              let lines =
                mode === "batch"
                  ? prompt.split("\n").filter((x) => x.trim())
                  : [prompt];
              if (!lines.length) return;
              batch(
                lines.map((prompt) => ({
                  ...meta,
                  prompt,
                  op: "create",
                  ...(mode === "batch"
                    ? { models: [a, b] }
                    : { texts: [a, b] }),
                })),
              );
            }}
          >
            <textarea
              name="prompt"
              required
              placeholder={
                mode === "batch"
                  ? t("每行一道创作题", "One prompt per line")
                  : t("创作题", "Prompt")
              }
            />
            <div className="row">
              {["genre", "style", "tech"].map((x, i) => (
                <input
                  key={x}
                  name={x}
                  required
                  placeholder={en ? x : ["体裁", "风格意图", "手法"][i]}
                />
              ))}
            </div>
            <select name="split">
              <option value="train">{t("训练集", "Training")}</option>
              <option value="test">{t("留出验证集", "Holdout")}</option>
            </select>
            {["a", "b"].map((x, i) => (
              <label key={x}>
                {i + 1}
                {mode === "batch" ? (
                  <select name={x} defaultValue={models[i]}>
                    {models.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input
                      name={"model" + i}
                      placeholder={t(
                        "模型代号（选填）",
                        "Model alias (optional)",
                      )}
                    />
                    <textarea required name={x} />
                  </>
                )}
              </label>
            ))}
            {model && (
              <label>
                <input
                  type="checkbox"
                  checked={auto}
                  onChange={() => toggle(!auto)}
                />
                {t("同时双向评测", "Judge both orders")} · {model}
              </label>
            )}
            <button className="primary">{t("开始", "Start")}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
const pct = (n, d) => (d ? Math.round((100 * n) / d) + "%" : "—");
function Insights({ cases, visit }) {
  const [report, runProbe] = state(null);
  const [split, set] = state("demo"),
    [style, filter] = state("*"),
    [lens, see] = state("*");
  const group = cases.filter(
    (c) => c.split === split && (style === "*" || style === c.style),
  );
  const feedback = group.flatMap((c) =>
    c.reviews
      .filter((r) => r.kind === "feedback" && (lens === "*" || lens === r.lens))
      .map((r) => ({ c, r })),
  );
  const pairs = group.flatMap((c) =>
    c.reviews
      .filter((r) => r.kind !== "feedback")
      .filter((r) => lens === "*" || lens === r.lens)
      .map((r) => ({ c, r })),
  );
  const stable = pairs.filter(({ c }) => c.judge && c.judge.winner !== null);
  const diff = stable.filter(({ c, r }) => c.judge.winner !== r.pick);
  const lengthVotes = stable.filter(
    ({ c, r }) =>
      r.pick !== 2 &&
      c.judge.winner !== 2 &&
      features(c.texts[0])[0] !== features(c.texts[1])[0],
  );
  const long = (fn) =>
    pct(
      lengthVotes.filter(
        (x) =>
          features(x.c.texts[fn(x)])[0] > features(x.c.texts[1 - fn(x)])[0],
      ).length,
      lengthVotes.length,
    );
  return (
    <>
      <div className="row top">
        <h1>{tabs[2]}</h1>
        <Select items={["demo", "train", "test"]} value={split} set={set} />
        <Select
          label="Style"
          items={["*", ...unique(cases.map((c) => c.style))]}
          value={style}
          set={filter}
        />
        <Select
          label="Lens"
          items={[
            "*",
            ...unique(cases.flatMap((c) => c.reviews.map((r) => r.lens))),
          ]}
          value={lens}
          set={see}
        />
        <button
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob(
                [
                  JSON.stringify(
                    {
                      version: 1,
                      split,
                      style,
                      lens,
                      agreement: {
                        matched: stable.length - diff.length,
                        total: stable.length,
                      },
                      cases: group.map((c) => ({
                        ...c,
                        criteria: rubric(c),
                        evidence: anchors(c, en),
                        features: c.texts.map(features),
                        reviews: c.reviews
                          .filter((r) => lens === "*" || lens === r.lens)
                          .map(({ rows, ...r }) => r),
                      })),
                    },
                    null,
                    2,
                  ),
                ],
                { type: "application/json" },
              ),
            );
            a.download = "liteval-" + split + "-research.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          }}
        >
          {t("导出研究记录", "Research JSON")}
        </button>
      </div>
      <p>
        {t(
          "按数据分区、风格与审美视角筛选。test 用于对比基线和后训练模型。",
          "Filter by split, style and perspective. Use test for baseline vs tuned comparisons.",
        )}
      </p>
      <div className="box">
        {t("人机一致", "Agreement")}　
        {pct(stable.length - diff.length, stable.length)} (n={stable.length}
        )　　 {t("换序翻转", "Order flips")}　
        {group.filter((c) => c.judge?.winner === null).length}　　{" "}
        {t("选长文 · 人 / 机", "Longer · human / judge")}　
        {long((x) => x.r.pick)} / {long((x) => x.c.judge.winner)} (n=
        {lengthVotes.length}) <br />
        {t("不同视角偏好相反的题数", "Cross-perspective splits")}　
        {
          group.filter((c) =>
            polarized(pairs.filter((x) => x.c === c).map((x) => x.r)),
          ).length
        }
      </div>
      <article>
        <div className="row">
          <b>
            {t("偏好实验 · 表层特征", "Preference probe · surface features")}
          </b>
          <button onClick={() => runProbe(experiment(cases))}>
            {t("训练并验证", "Fit & evaluate")}
          </button>
        </div>
        <p>
          {t(
            "使用全部通过复审的 RM 对，预测留出集非平票选择。只检测表层捷径，不衡量文学质量。",
            "Uses all approved training RM pairs and decisive holdout votes. Detects surface shortcuts only.",
          )}
        </p>
        {report && (
          <>
            <p>
              Train {report.train} · Test {report.test}
            </p>
            {report.results?.map((x, i) => (
              <p key={i}>
                {i
                  ? t("按风格和视角", "Style + perspective")
                  : t("统一偏好", "Pooled")}
                　{t("准确率 / 宏平均 / 最低风格", "Accuracy / macro / worst")}
                　{pct(x.accuracy, 1)} / {pct(x.macro, 1)} / {pct(x.worst, 1)} ·
                Log loss {x.loss.toFixed(3)}
              </p>
            )) ||
              t(
                "训练与留出集均需有效样本。",
                "Both splits require eligible pairs.",
              )}
          </>
        )}
      </article>
      {feedback.map(({ c, r }) => (
        <article key={r.id}>
          <div className="row">
            <b>
              {c.prompt} · {r.target} · {r.lens}
            </b>
            <button onClick={() => visit(c.id)}>{t("回看", "Read")}</button>
          </div>
          <p>{r.reason}</p>
          {r.scores && r.scores[0].join(" / ")}
        </article>
      ))}
      {!pairs.length && !feedback.length && (
        <p>
          {t(
            "暂无人工评测，请先提交一组盲评。",
            "Submit a blind review to begin.",
          )}
        </p>
      )}
      {unique(pairs.flatMap((x) => x.c.models)).map((m) => {
        const metric = performance(pairs, m);
        const rows = pairs.flatMap(({ c, r }) =>
          c.models.flatMap((x, i) =>
            x === m
              ? [{ s: r.scores[i], win: r.pick === i, tie: r.pick === 2 }]
              : [],
          ),
        );
        let means = rows[0].s.map(
            (_, j) => rows.reduce((a, x) => a + x.s[j], 0) / rows.length,
          ),
          weak = means.indexOf(Math.min(...means));
        return (
          <article key={m}>
            <h3>
              {m}　{t("胜率", "Wins")}{" "}
              {pct(rows.filter((x) => x.win).length, rows.length)} ·{" "}
              {t("平局", "Ties")} {rows.filter((x) => x.tie).length} /{" "}
              {rows.length}
            </h3>
            {metric && (
              <p>
                {t(
                  "风格宏平均 / 最低风格得分（平局计半）",
                  "Style mean / worst style (half for ties)",
                )}
                　{pct(metric.macro, 1)} / {pct(metric.floor, 1)} ·{" "}
                {metric.styles} {t("种风格", "styles")}
              </p>
            )}
            <div className="line">
              {means.map((n, j) => (
                <span key={j}>
                  {rubric({})[j].split(" ·")[0].split(" / ")[+en]}　
                  {n.toFixed(2)} <progress value={n} max="5" />
                </span>
              ))}
            </div>
            <p>
              {t("最低均分维度建议", "Lowest dimension suggestion")} ·{" "}
              {
                (en
                  ? [
                      "Contrast two executions of the same intent",
                      "Compare outlines before drafting",
                      "Build technique-specific revision pairs",
                      "Edit imprecise verbs in context",
                      "Contrast stock images with original details",
                    ]
                  : [
                      "同题对照不同意图的实现",
                      "对照体裁结构，先拟提纲再回写",
                      "收集针对该手法的局部修订对",
                      "逐句标记动词误用，补充精修样本",
                      "用具体细节替换套语，构建对照组",
                    ])[weak]
              }
            </p>
          </article>
        );
      })}
      <h2>{t("分歧与失败案例", "Disagreements & cases")}</h2>
      {pairs.map(({ c, r }) => (
        <article key={r.id}>
          <div className="row">
            <b>{c.prompt}</b>
            <button onClick={() => visit(c.id)}>{t("回看", "Read")}</button>
          </div>
          <p>
            {c.models.join(" / ")} · {r.lens} → {AB[r.pick]} ·{" "}
            {c.judge
              ? AB[c.judge.winner] === undefined
                ? t("位置敏感", "Order sensitive")
                : c.judge.winner === r.pick
                  ? t("一致", "Match")
                  : t("人机分歧", "Disagree")
              : t("待机评", "Unjudged")}
          </p>
          {r.reason}
          {r.scores.map((s, i) => (
            <div key={i}>
              {s.map(
                (v, j) =>
                  v < 3 && (
                    <p key={j}>
                      {AB[i]} · {rubric(c)[j]}　{v}/5
                    </p>
                  ),
              )}
            </div>
          ))}
        </article>
      ))}
    </>
  );
}
function Data({ cases, send }) {
  const [kind, set] = state("DPO"),
    [min, threshold] = state("1"),
    [split, scope] = state("train"),
    [style, filter] = state("*");
  let rows = cases
    .filter((c) => c.split === split && (style === "*" || style === c.style))
    .flatMap((c) =>
      c.reviews.flatMap((r) =>
        r.rows.map((x, index) => ({ ...x, c, r, index })),
      ),
    )
    .filter(
      (x) =>
        x.kind === kind && (kind === "Critique" || (x.quality ?? 1) >= +min),
    );
  const approved = rows.filter((x) => x.state === "approved");
  const lines = unique(approved.map((x) => JSON.stringify(x.data)));
  function download(a, name) {
    let link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([a.join("\n") + "\n"], { type: "application/x-ndjson" }),
    );
    link.download = split + "-" + name + ".jsonl";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <>
      <div className="row top">
        <h1>{tabs[3]}</h1>
        <Select items={["train", "demo"]} value={split} set={scope} />
        <Select
          items={["DPO", "SFT", "RM", "Revision", "Critique"]}
          value={kind}
          set={set}
        />
        <button
          disabled={!lines.length}
          className="primary"
          onClick={() => download(lines, kind)}
        >
          {t("导出", "Export")} JSONL · {lines.length}
        </button>
      </div>
      <div className="row box">
        {kind !== "Critique" && (
          <>
            {t("原文各项最低分", "Minimum per dimension")}
            <Select
              items={["1", "2", "3", "4", "5"]}
              value={min}
              set={threshold}
            />
          </>
        )}
        {t("风格", "Style")}
        <Select
          items={["*", ...unique(cases.map((c) => c.style))]}
          value={style}
          set={filter}
        />
        <button
          disabled={!approved.length}
          onClick={() =>
            download(
              approved.map(({ c, r, index }) =>
                JSON.stringify({
                  caseId: c.id,
                  models: c.models,
                  source: c.texts,
                  review: { ...r, rows: undefined },
                  sample: r.rows[index],
                  index,
                }),
              ),
              kind + "-audit",
            )
          }
        >
          {t("导出溯源记录", "Export provenance")}
        </button>
      </div>
      <p>
        {t(
          "仅导出复审通过的唯一记录。示例请切换至 demo，平票不产生偏好对。",
          "Only unique approved records export. Choose demo for fixtures. Ties omit preferences.",
        )}
      </p>
      {!rows.length && (
        <p>{t("当前筛选下没有候选样本。", "No matching candidates.")}</p>
      )}
      {rows.map(({ c, r, index, data, state, quality }) => (
        <article key={r.id + index}>
          <div className="row">
            <b>
              {c.style} · {r.lens} ·{" "}
              {quality ? "≥ " + quality : t("未评分", "Unscored")}
            </b>
            {["pending", "approved", "rejected"].map((s, i) => (
              <button
                key={s}
                className={state === s ? "primary" : ""}
                onClick={() =>
                  send({ op: "audit", id: c.id, review: r.id, index, state: s })
                }
              >
                {en ? s : ["待审", "通过", "拒绝"][i]}
              </button>
            ))}
          </div>
          <p>{r.reason}</p>
          {polarized(c.reviews) && (
            <b>
              {t(
                "跨视角分歧，建议同时保留两种偏好",
                "Opposing perspectives. Consider keeping both.",
              )}
            </b>
          )}
          <details>
            <summary>{t("对照原文和批注", "Source & notes")}</summary>
            {c.texts.map((s, i) => (
              <p key={i}>
                {s}
                <br />
                {r.notes[i].map((n) => n.quote + " → " + n.note).join(" · ")}
              </p>
            ))}
          </details>
          <pre>{JSON.stringify(data, null, 2).replaceAll("\\n", "\n")}</pre>
        </article>
      ))}
    </>
  );
}
request()
  .then((init) =>
    createRoot(document.getElementById("root")).render(<App init={init} />),
  )
  .catch((e) => (document.body.innerText = e.message));
