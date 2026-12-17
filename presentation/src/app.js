import { initializeApp } from "firebase/app";
import {
  initializeAuth,
  connectAuthEmulator,
  signInWithEmailAndPassword,
  signOut,
  browserSessionPersistence,
} from "firebase/auth";
import {
  getFunctions,
  connectFunctionsEmulator,
  httpsCallable,
} from "firebase/functions";
const main = document.querySelector("#main"),
  nav = document.querySelector("#nav"),
  account = document.querySelector("#account");
const local = ["127.0.0.1", "localhost"].includes(location.hostname);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let state,
  notice = "",
  busy = false;
const certainty = {
  GUARANTEED: "企業が確約",
  PLANNED: "予定",
  UNDECIDED: "未定",
};
const status = {
  WAITING: "回答待ち",
  ANSWERED: "回答済み",
  UNANSWERED: "未回答",
  SENT: "企業の回答待ち",
  REVIEW: "運営の審査待ち",
  RETURNED: "差戻し",
  CLOSED: "受付終了",
  PENDING: "審査待ち",
  APPROVED: "公開済み",
  REJECTED: "差戻し",
  PRIVATE: "非公開で確認済み",
  WITHDRAWN: "公開停止",
  SUPERSEDED: "旧版",
  STALE: "募集変更により再確認が必要",
  OPEN: "対応待ち",
  RESOLVED: "対応済み",
};
const input = (name, label, value = "", type = "text", required = true) =>
  `<label>${esc(label)}<input aria-label="${esc(label)}" name="${name}" type="${type}" value="${esc(value)}" ${required ? "required" : ""}></label>`;
const area = (name, label, value = "") =>
  `<label>${esc(label)}<textarea aria-label="${esc(label)}" name="${name}" required maxlength="2000">${esc(value)}</textarea></label>`;
const select = (name, label, options, value) =>
  `<label>${esc(label)}<select aria-label="${esc(label)}" name="${name}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
const hidden = (name, value) =>
  `<input type="hidden" name="${name}" value="${esc(value)}">`;
const check = (name, label) =>
  `<label class="check"><input type="checkbox" name="${name}" required>${esc(label)}</label>`;
const form = (op, body, label) =>
  `<form data-op="${op}"><fieldset>${body}<button type="submit">${label}</button></fieldset></form>`;
const button = (op, id, label, pressed) =>
  `<button class="secondary" data-op="${op}" data-job-id="${esc(id)}" ${pressed !== undefined ? `aria-pressed="${pressed}"` : ""}>${label}</button>`;
const company = (id) => state.companies.find((c) => c.id === id);
const jobById = (id) =>
  (state.ownedJobs || state.allJobs || state.jobs).find((j) => j.id === id);
const categories = () => [...new Set(state.definitions.map((d) => d.category))];
const anchors = () =>
  `<nav class="anchors" aria-label="条件の項目へ移動">${categories()
    .map(
      (c, i) =>
        `<a href="#${route().page}/${route().id || ""}?section=${i}" data-section="category-${i}">${esc(c)}</a>`,
    )
    .join("")}</nav>`;
function route() {
  const [path, query = ""] = location.hash.slice(1).split("?");
  const [page = "jobs", id = ""] = path.split("/");
  return { page: page || "jobs", id, query: new URLSearchParams(query) };
}
function message(text) {
  notice = text;
}
function answer(a, assessment) {
  return `${assessment ? `<span class="badge">${esc(assessment.result)}</span><p class="meta">${esc(assessment.reason)}</p>` : ""}${a ? `<strong>${esc(a.value)}</strong> <span class="badge">${certainty[a.certainty]}</span><p class="body">${esc(a.body)}</p><p class="meta">適用部署：${esc(a.department)}<br>適用範囲：${esc(a.scope)}<br>回答者：${esc(a.respondent)} / 確認日：${esc(a.confirmedAt)}</p>` : '<p class="notice warn">未回答：公開済みの回答がありません。条件を満たすとは判断していません。</p>'}`;
}
function actions(j) {
  if (state.actor.role !== "student") return "";
  const saved = state.saved.includes(j.id),
    selected = state.comparisons.includes(j.id);
  return `<div class="actions">${button("save", j.id, saved ? "保存済み・解除" : "募集を保存", saved)}${button("compare", j.id, selected ? "比較から外す" : "比較に追加", selected)}</div>`;
}
function card(j) {
  return `<article class="panel"><a href="#company/${esc(j.companyId)}">${esc(company(j.companyId)?.name)}</a><h3><a href="#job/${esc(j.id)}">${esc(j.title)}</a></h3><p>${esc(j.role)} / ${j.graduation}年卒<br>月給 ${j.salary}万円 / 年間休日 ${j.holidays}日<br>配属：${esc(j.location)}</p>${j.classification ? `<span class="badge">${esc(j.classification)}</span>` : ""}${actions(j)}</article>`;
}
function jobs(saved = false) {
  const q = route().query.get("q") || "";
  let jobs = state.jobs.filter(
    (j) =>
      (!saved || state.saved.includes(j.id)) &&
      `${company(j.companyId)?.name} ${j.title} ${j.role}`.includes(q),
  );
  return `<h1>${saved ? "保存した募集" : "募集を探す"}</h1>${state.actor.role === "student" && !state.preferences.some((p) => p.priority === "MUST") ? '<p class="notice warn">必須条件未設定：適合は判定していません。<a href="#preferences">希望条件を設定する</a></p>' : ""}<form data-search><label>企業名・募集名・職種<input name="q" value="${esc(q)}"></label><button>検索する</button></form><p>${jobs.length}件の募集。希望条件は候補の除外に使いません。</p>${(state
    .actor.role === "student"
    ? ["必須条件未設定", "条件を満たす募集", "要確認の候補", "必須条件に不一致"]
    : ["掲載中"]
  )
    .map((g) => {
      const items = jobs.filter(
        (j) => !j.classification || j.classification === g,
      );
      return items.length
        ? `<section><h2>${g} <small>${items.length}件</small></h2><div class="grid">${items.map(card).join("")}</div></section>`
        : "";
    })
    .join(
      "",
    )}${!jobs.length ? '<p class="empty">該当する募集がありません。<a href="#preferences">希望条件を見直す</a> / <a href="#jobs">検索を解除する</a></p>' : ""}`;
}
function table(j) {
  return (
    anchors() +
    categories()
      .map(
        (c, i) =>
          `<section class="panel" id="category-${i}"><h2>${esc(c)}</h2>${state.definitions
            .filter((d) => d.category === c)
            .map(
              (d) =>
                `<div class="condition-row"><strong>${esc(d.label)}</strong><div>${answer(j.answers[d.key], j.assessments?.[d.key])}</div></div>`,
            )
            .join("")}</section>`,
      )
      .join("")
  );
}
function detail(id) {
  const j = state.jobs.find((j) => j.id === id);
  if (!j) return '<h1>現在非公開の募集です</h1><a href="#jobs">募集一覧へ</a>';
  return `<a href="#jobs">← 募集一覧</a><h1>${esc(j.title)}</h1><a href="#company/${j.companyId}">${esc(company(j.companyId)?.name)}の企業詳細</a><p class="body">${esc(j.description)}</p><p>月給 ${j.salary}万円 / ${esc(j.hours)} / 年間休日 ${j.holidays}日 / ${j.graduation}年卒<br>部署：${esc(j.department)} / 配属：${esc(j.location)}</p>${actions(j)}<div class="actions">${state.actor.role === "student" ? `<a class="button" href="#question/${j.id}">運営に確認を依頼する</a><a class="button secondary" href="#report/${j.id}">情報の誤り・変更を報告する</a>` : ""}<a class="button secondary" href="${esc(j.applicationUrl)}" target="_blank" rel="noopener noreferrer">公式応募先（デモ）</a></div><h2>共通の条件表</h2>${table(j)}<h2>公開された確認回答</h2>${publicResponses(j.id)}`;
}
function publicResponses(jobId, groupId) {
  const rows = state.responses.filter(
    (r) => (!jobId || r.jobId === jobId) && (!groupId || r.groupId === groupId),
  );
  return (
    rows
      .map(
        (r) =>
          `<article class="panel"><h3>${esc(state.definitions.find((d) => d.key === r.key)?.label)}</h3>${answer(r)}<p class="meta">公開同意あり・運営承認済み</p></article>`,
      )
      .join("") || "<p>公開された確認回答はまだありません。</p>"
  );
}
function preferences() {
  return `<h1>希望条件の設定</h1><p>必須・希望・指定なしを選びます。数値は下限、文章の条件は回答を読んで確認します。未回答や未確定を不一致とは判断しません。</p>${anchors()}${form(
    "preferences",
    categories()
      .map(
        (c, i) =>
          `<section class="panel" id="category-${i}"><h2>${esc(c)}</h2>${state.definitions
            .filter((d) => d.category === c)
            .map((d) => {
              const p = state.preferences.find((p) => p.key === d.key);
              return `<div class="priority"><strong>${esc(d.label)}</strong>${select(
                `${d.key}-priority`,
                `${d.label}の優先度`,
                [
                  ["NONE", "指定なし"],
                  ["MUST", "必須"],
                  ["WANT", "希望"],
                ],
                p?.priority || "NONE",
              )}${input(`${d.key}-expected`, `${d.label}の希望値`, p?.expected || "", d.kind === "number" ? "number" : "text", false)}</div>`;
            })
            .join("")}</section>`,
      )
      .join(""),
    "希望条件を保存する",
  )}<p><a href="#jobs">募集を探す</a></p>`;
}
function compare() {
  const jobs = state.jobs.filter((j) => state.comparisons.includes(j.id));
  return `<h1>最大3社を同じ条件で比較</h1><p>各社1募集。未回答・未定は適合確認済みには含めません。</p>${
    jobs.length
      ? `${anchors()}<div class="table-scroll" tabindex="0" role="region" aria-label="募集比較表"><table><thead><tr><th>比較する条件</th>${jobs.map((j) => `<th><a href="#company/${j.companyId}">${esc(company(j.companyId)?.name)}</a><br><a href="#job/${j.id}">${esc(j.title)}</a>${actions(j)}</th>`).join("")}</tr></thead><tbody>${categories()
          .map(
            (c, i) =>
              `<tr id="category-${i}"><th colspan="${jobs.length + 1}">${esc(c)}</th></tr>${state.definitions
                .filter((d) => d.category === c)
                .map(
                  (d) =>
                    `<tr><th>${esc(d.label)}<p class="meta">${esc(state.preferences.find((p) => p.key === d.key)?.priority === "MUST" ? "必須" : state.preferences.some((p) => p.key === d.key) ? "希望" : "指定なし")}</p></th>${jobs.map((j) => `<td>${answer(j.answers[d.key], j.assessments?.[d.key])}</td>`).join("")}</tr>`,
                )
                .join("")}`,
          )
          .join("")}</tbody></table></div>`
      : '<p class="empty">比較候補がありません。<a href="#jobs">募集を選ぶ</a></p>'
  }`;
}
function question(id, isReport) {
  const j = state.jobs.find((j) => j.id === id);
  if (!j) return "<h1>対象募集は現在非公開です</h1>";
  return `<h1>${isReport ? "情報の誤り・変更を報告" : "運営へ確認を依頼"}</h1><p>${esc(j.title)}</p><p class="notice">${isReport ? "運営が内容を確認し、対応状況を履歴でお知らせします。" : "学生の原文は運営だけが確認し、整理・匿名化して企業へ送ります。企業の公開同意と運営承認を経た回答を共有します。"}</p>${form(isReport ? "report" : "question", hidden("jobId", id) + area("body", isReport ? "誤り・変更の内容" : "確認したいこと"), "運営へ送信する")}`;
}
function history() {
  return `<h1>確認依頼の履歴</h1><p>運営確認 → 企業回答 → 公開同意 → 運営承認の順に進みます。</p>${state.questions.map((q) => `<article class="panel"><span class="badge">${status[q.status]}</span><h2>${esc(state.jobs.find((j) => j.id === q.jobId)?.title || "掲載停止中の募集")}</h2><p class="body">${esc(q.body)}</p><p>${esc(q.note || "運営が内容を整理し、匿名化して企業へ送信します。")}</p>${q.groupId ? publicResponses("", q.groupId) : ""}</article>`).join("") || "<p>依頼はまだありません。</p>"}<h2>情報の誤り・変更の報告</h2>${state.reports.map((r) => `<article class="panel"><span class="badge">${status[r.status]}</span><p class="body">${esc(r.body)}</p><p>${esc(r.note)}</p></article>`).join("")}`;
}
function responseForm(j, g, key, old) {
  return form(
    "response",
    hidden("jobId", j.id) +
      hidden("groupId", g?.id || "") +
      `<div class="fields">${select(
        "key",
        "関連する共通条件",
        state.definitions.map((d) => [d.key, d.label]),
        key || "mentor",
      )}${input("value", "共通条件の値", old?.value || "")}${input("department", "適用部署", j.department)}${input("scope", "適用範囲・対象者", old?.scope || `${j.title} / ${j.graduation}年卒`)}${input("respondent", "回答者の立場", old?.respondent || "採用担当者")}${input("confirmedAt", "確認日", new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }), "date")}${select("certainty", "条件の確実性", Object.entries(certainty), old?.certainty || "UNDECIDED")}${select(
        "consent",
        "一般公開への同意",
        [
          ["", "選択してください"],
          ["yes", "同意する"],
          ["no", "同意しない"],
        ],
        "",
      )}</div>${area("body", "回答内容・具体例", old?.body || "")}<p class="notice">公開同意がある回答も、運営の承認までは公開されません。個別の応募事情や個人情報は記載しないでください。</p>`,
    "回答を運営へ送信",
  );
}
function jobEditor(id) {
  const j = jobById(id);
  if (id && !j) return "<h1>募集が見つかりません</h1>";
  return `<a href="#workspace">← 企業管理画面</a><h1>${j ? esc(j.title) : "新しい募集を登録"}</h1><p class="notice">基本情報の保存後は非公開・掲載審査待ちです。運営が掲載を承認すると学生へ公開されます。</p><section class="panel"><h2>募集の基本情報</h2>${form("job", hidden("jobId", j?.id || "") + hidden("revision", j?.revision ?? 0) + `<div class="fields">${input("title", "募集タイトル", j?.title || "")}${input("role", "募集職種", j?.role || "Webエンジニア")}${input("department", "配属部署", j?.department || "開発部")}${input("location", "勤務地（配属先）", j?.location || "")}${input("salary", "月給（万円）", j?.salary || 26, "number")}${input("hours", "勤務時間", j?.hours || "9:00〜18:00")}${input("holidays", "年間休日（日）", j?.holidays || 125, "number")}${input("graduation", "対象卒業年度", j?.graduation || 2027, "number")}${input("applicationUrl", "公式応募先URL", j?.applicationUrl || "https://example.com/", "url")}</div>${area("description", "仕事内容", j?.description || "")}`, "募集を保存して審査に出す")}</section>${
    j
      ? `<h2>共通条件に回答する</h2><p>回答更新も新しい版として運営に提出します。新しい版の承認までは、旧承認済み回答を維持します。基本情報を更新した場合は、回答の適用範囲も再確認します。</p>${anchors()}${categories()
          .map(
            (c, i) =>
              `<section id="category-${i}"><h3>${esc(c)}</h3>${state.definitions
                .filter((d) => d.category === c)
                .map(
                  (d) =>
                    `<details class="panel"><summary>${esc(d.label)}</summary>${responseForm(j, null, d.key, j.answers[d.key])}</details>`,
                )
                .join("")}</section>`,
          )
          .join("")}<h2>回答・変更履歴</h2>${state.ownResponses
          .filter((r) => r.jobId === j.id)
          .map(
            (r) =>
              `<article class="panel"><span class="badge">${status[r.status]}</span><p>${esc(r.body)}</p><p>公開同意：${r.consent ? "あり" : "なし"} / ${esc(r.note)}</p></article>`,
          )
          .join("")}`
      : ""
  }`;
}
function workspace() {
  return (
    companyEditor() +
    `<h1>企業管理画面</h1><p>学生の原文・氏名は企業へ渡しません。以下は運営が匿名化した質問です。</p><h2>企業と募集の情報掲載</h2><div class="grid">${state.ownedJobs.map((j) => `<article class="panel"><h3>${esc(j.title)}</h3><p>${j.published ? "掲載中" : "非公開・掲載審査待ち"}</p><a class="button" href="#edit/${j.id}">基本情報・共通条件を編集</a></article>`).join("")}</div><p><a class="button secondary" href="#edit">新しい募集を登録</a></p><h2>運営からの確認依頼</h2>${state.groups.map((g) => `<article class="panel"><span class="badge">${status[g.status]}</span><h3>${esc(g.body)}</h3><p>${esc(jobById(g.jobId)?.title)}</p><a class="button" href="#respond/${g.id}">依頼を確認・回答する</a></article>`).join("") || "<p>確認依頼はまだありません。</p>"}`
  );
}
function companyEditor() {
  const c = company(state.actor.companyId);
  return c
    ? `<details class="panel"><summary>企業基本情報を編集</summary><p>保存すると関連する募集は非公開になり、運営による掲載の再確認が必要です。</p>${form("company", hidden("revision", c.revision || 0) + input("name", "企業名", c.name) + input("headquarters", "本社所在地", c.headquarters) + area("description", "企業の説明", c.description), "企業情報を保存して審査に出す")}</details>`
    : "";
}
function admin() {
  const tab = route().id || "questions";
  return `<h1>運営管理画面</h1><nav aria-label="運営メニュー">${[
    ["questions", "質問の受付・送信"],
    ["reviews", "回答の公開審査"],
    ["listings", "掲載管理"],
    ["reports", "誤り報告"],
    ["audit", "操作履歴"],
  ]
    .map(
      ([key, label]) =>
        `<a href="#admin/${key}" ${tab === key ? 'aria-current="page"' : ""}>${label}</a>`,
    )
    .join("")}</nav>${adminContent(tab)}`;
}
function adminContent(tab) {
  if (tab === "questions")
    return `<p class="notice warn">氏名・連絡先・学校名・個別の応募事情を原文と照合し、企業へ送る本文から除去してください。チェックで自動匿名化はされません。</p>${state.allJobs
      .map((j) => {
        const rows = state.questions.filter(
          (q) => q.jobId === j.id && !q.groupId && q.status === "WAITING",
        );
        return rows.length
          ? `<section class="panel"><h2>${esc(company(j.companyId)?.name)} / ${esc(j.title)}</h2>${form("dispatch", hidden("jobId", j.id) + rows.map((q) => `<label class="check"><input type="checkbox" name="requestIds" value="${q.id}">${esc(q.studentId)}（運営のみ）<pre>${esc(q.body)}</pre></label>`).join("") + area("body", "企業に送る匿名化済み本文") + check("privacyChecked", "原文と照合し、個人情報・個別の応募事情を除去しました"), "匿名化した質問を企業へ送信")}</section>`
          : "";
      })
      .join("")}<h2>回答待ちの依頼を未回答で閉じる</h2>${state.questions
      .filter((q) => q.status === "WAITING")
      .map(
        (q) =>
          `<details class="panel"><summary>${esc(q.body)}</summary>${form("close", hidden("requestId", q.id) + input("note", "未回答の理由"), "未回答として確定")}</details>`,
      )
      .join("")}`;
  if (tab === "reviews")
    return (
      state.allResponses
        .filter((r) => r.status !== "SUPERSEDED")
        .map(
          (r) =>
            `<article class="panel" data-response-id="${r.id}"><h2>${esc(jobById(r.jobId)?.title)}</h2><span class="badge">${status[r.status]}</span>${answer(r)}<p>一般公開への同意：${r.consent ? "あり" : "なし"}</p><p>${esc(r.note)}</p>${
              ["PENDING", "STALE"].includes(r.status)
                ? form(
                    "review",
                    hidden("responseId", r.id) +
                      select(
                        "decision",
                        "審査結果",
                        [
                          ["REJECTED", "差戻し"],
                          ["APPROVED", "公開承認"],
                          ["PRIVATE", "非公開で確認済み"],
                        ],
                        "REJECTED",
                      ) +
                      area("note", "審査メモ") +
                      `<label class="check"><input type="checkbox" name="safetyChecked">公開同意・適用範囲・個人情報がないことを確認しました</label>`,
                    "審査結果を確定する",
                  )
                : r.status === "APPROVED"
                  ? form(
                      "review",
                      hidden("responseId", r.id) +
                        hidden("decision", "WITHDRAWN") +
                        input("note", "公開停止の理由"),
                      "公開を停止する",
                    )
                  : ""
            }</article>`,
        )
        .join("") || "<p>審査対象の回答はありません。</p>"
    );
  if (tab === "listings")
    return state.allJobs
      .map(
        (j) =>
          `<article class="panel"><h2>${esc(j.title)}</h2><p>${esc(company(j.companyId)?.name)} / ${j.published ? "掲載中" : "非公開・掲載審査待ち"} / 第${j.revision + 1}版</p><p class="body">${esc(j.description)}</p><p>月給 ${j.salary}万円 / ${esc(j.hours)} / 年間休日 ${j.holidays}日 / ${j.graduation}年卒<br>部署：${esc(j.department)} / 勤務先：${esc(j.location)}<br>公式応募先：${esc(j.applicationUrl)}</p>${form("listing", hidden("jobId", j.id) + hidden("revision", j.revision) + hidden("published", j.published ? "no" : "yes") + (!j.published ? check("safetyChecked", "募集内容・適用範囲・応募先を確認しました") : ""), j.published ? "掲載を停止する" : "掲載を承認する")}</article>`,
      )
      .join("");
  if (tab === "reports")
    return (
      state.reports
        .map(
          (r) =>
            `<article class="panel"><h2>${esc(jobById(r.jobId)?.title)}</h2><span class="badge">${status[r.status]}</span><p>${esc(r.body)}</p>${form(
              "resolve",
              hidden("reportId", r.id) +
                select(
                  "status",
                  "対応状況",
                  [
                    ["OPEN", "対応待ち"],
                    ["RESOLVED", "対応済み"],
                  ],
                  r.status,
                ) +
                area("note", "学生に表示する対応内容", r.note || ""),
              "対応状況を保存",
            )}</article>`,
        )
        .join("") || "<p>誤り報告はありません。</p>"
    );
  return `<h2>重要操作の履歴</h2>${[...state.audit]
    .reverse()
    .map(
      (a) =>
        `<p>${esc(a.at)} / ${esc(a.uid)} / ${esc(a.op)} / ${esc(a.id)}</p>`,
    )
    .join("")}`;
}
let auth, call;
function loginView() {
  nav.innerHTML = "";
  account.innerHTML = "";
  main.innerHTML = `<h1>ワークレンズの実演をはじめる</h1><p>条件を比べ、分からないことを運営を通じて確かめるサービスです。</p><section class="panel"><h2>ローカル専用デモログイン</h2><p>Firebase Auth Emulatorに登録した架空アカウントです。本番の認証を緩める操作はありません。</p><div class="actions">${[
    ["student-a", "学生 A"],
    ["student-b", "学生 B"],
    ["company-a", "企業担当者"],
    ["company-b", "企業担当者 B"],
    ["admin-a", "運営担当者"],
  ]
    .map(
      ([id, label]) => `<button data-login="${id}">${label}として開始</button>`,
    )
    .join("")}</div><p id="login-message" role="alert"></p></section>`;
}
async function reload() {
  state = (await call({ op: "view" })).data;
  render();
}
function render() {
  const r = route(),
    role = state.actor.role;
  const links =
    role === "student"
      ? [
          ["jobs", "募集を探す"],
          ["preferences", "希望条件"],
          ["compare", `比較 (${state.comparisons.length}/3社)`],
          ["saved", "保存した募集"],
          ["history", "確認依頼の履歴"],
        ]
      : role === "company"
        ? [
            ["workspace", "企業管理画面"],
            ["jobs", "掲載中の募集"],
          ]
        : [
            ["admin/questions", "運営管理画面"],
            ["jobs", "掲載中の募集"],
          ];
  nav.innerHTML = links
    .map(
      ([href, label]) =>
        `<a href="#${href}" ${href.split("/")[0] === r.page ? 'aria-current="page"' : ""}>${label}</a>`,
    )
    .join("");
  account.innerHTML = `${esc(role === "student" ? "学生" : role === "company" ? "企業担当者" : "運営担当者")} / ${esc(state.actor.uid)} <button class="secondary" data-logout>ログアウト</button>`;
  let html = "";
  if (r.page === "jobs") html = jobs();
  else if (r.page === "job") html = detail(r.id);
  else if (r.page === "company") {
    const c = company(r.id);
    html = c
      ? `<h1>${esc(c.name)}</h1><p>本社所在地：${esc(c.headquarters)}</p><p>${esc(c.description)}</p><h2>この企業の募集</h2><div class="grid">${state.jobs
          .filter((j) => j.companyId === c.id)
          .map(card)
          .join("")}</div><h2>公開された確認回答</h2>${state.jobs
          .filter((j) => j.companyId === c.id)
          .map((j) => publicResponses(j.id))
          .join("")}`
      : "<h1>企業が見つかりません</h1>";
  } else if (role === "student" && r.page === "preferences")
    html = preferences();
  else if (role === "student" && r.page === "saved") html = jobs(true);
  else if (role === "student" && r.page === "compare") html = compare();
  else if (role === "student" && ["question", "report"].includes(r.page))
    html = question(r.id, r.page === "report");
  else if (role === "student" && r.page === "history") html = history();
  else if (role === "company" && r.page === "workspace") html = workspace();
  else if (role === "company" && r.page === "edit") html = jobEditor(r.id);
  else if (role === "company" && r.page === "respond") {
    const g = state.groups.find((g) => g.id === r.id);
    html = g
      ? `<a href="#workspace">← 企業管理画面</a><h1>匿名化された確認依頼への回答</h1><p class="notice body">${esc(g.body)}</p><p>${esc(jobById(g.jobId)?.title)}</p>${responseForm(jobById(g.jobId), g)}`
      : "<h1>依頼が見つかりません</h1>";
  } else if (role === "admin" && r.page === "admin") html = admin();
  else html = "<h1>この画面は現在の権限では操作できません</h1>";
  main.innerHTML = `${notice ? `<p role="status" class="notice">${esc(notice)}</p>` : ""}${html}`;
}
const success = {
  company:
    "企業情報を保存しました。関連する募集は非公開・掲載審査待ちです。運営が再確認して掲載します。",
  preferences: "希望条件を保存しました。募集一覧と比較に反映しています。",
  save: "保存状態を更新しました。「保存した募集」から再確認できます。",
  compare: "比較候補を更新しました。最大3社を同じ項目で比較できます。",
  job: "募集を保存しました。現在は非公開・掲載審査待ちです。運営の掲載管理で承認してください。",
  response:
    "回答を提出しました。公開同意があっても運営承認までは公開されません。",
  question: "確認依頼を受け付けました。運営が整理・匿名化して企業へ送ります。",
  report: "報告を受け付けました。運営の対応状況をこの履歴で確認できます。",
  dispatch: "匿名化した質問を企業へ送信しました。企業の回答待ちです。",
  review:
    "審査結果を確定しました。公開承認した回答は学生の募集詳細・共通条件表にも反映しています。",
  listing: "掲載状態を更新しました。掲載中の募集一覧で確認できます。",
  resolve: "対応状況を保存しました。報告した学生の履歴にも反映しています。",
  close: "未回答として確定しました。条件を満たすとは判断していません。",
};
async function mutate(data) {
  if (busy) return;
  busy = true;
  const fields = [...document.querySelectorAll("fieldset,button")];
  fields.forEach((e) => (e.disabled = true));
  try {
    const result = (await call(data)).data;
    message(success[data.op] || result.message);
    const target = ["question", "report"].includes(data.op)
      ? "history"
      : data.op === "job"
        ? `edit/${result.id}`
        : data.op === "response"
          ? "workspace"
          : null;
    if (target) window.history.replaceState(null, "", `#${target}`);
    await reload();
    if (target) window.scrollTo(0, 0);
  } catch (e) {
    let alert = main.querySelector("[role=alert]");
    if (!alert) {
      alert = document.createElement("p");
      alert.setAttribute("role", "alert");
      alert.className = "notice warn";
      main.prepend(alert);
    }
    alert.textContent = e.message;
    alert.scrollIntoView({ block: "center" });
  } finally {
    busy = false;
    fields.forEach((e) => (e.disabled = false));
  }
}
document.addEventListener("submit", (e) => {
  if (e.target.matches("[data-search]")) {
    e.preventDefault();
    location.hash = `${route().page}?q=${encodeURIComponent(new FormData(e.target).get("q"))}`;
    return;
  }
  const op = e.target.dataset.op;
  if (!op) return;
  e.preventDefault();
  const f = new FormData(e.target),
    data = Object.fromEntries(f);
  data.op = op;
  for (const key of ["privacyChecked", "safetyChecked"]) data[key] = f.has(key);
  if (op === "preferences")
    data.preferences = state.definitions.map((d) => ({
      key: d.key,
      priority: f.get(`${d.key}-priority`),
      expected: f.get(`${d.key}-expected`),
    }));
  if (op === "dispatch") data.requestIds = f.getAll("requestIds");
  if (op === "response") {
    if (!["yes", "no"].includes(data.consent)) {
      e.target.querySelector("[name=consent]").focus();
      return;
    }
    data.consent = data.consent === "yes";
  }
  if (["job", "listing", "company"].includes(op))
    data.revision = Number(data.revision);
  if (op === "listing") data.published = data.published === "yes";
  mutate(data);
});
document.addEventListener("click", async (e) => {
  const section = e.target.closest("[data-section]");
  if (section) {
    e.preventDefault();
    document
      .getElementById(section.dataset.section)
      ?.scrollIntoView({ block: "start" });
    return;
  }
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.login) {
    b.disabled = true;
    try {
      await signInWithEmailAndPassword(
        auth,
        `${b.dataset.login}@example.test`,
        "LocalDemo2026!",
      );
      notice = "";
      state = (await call({ op: "view" })).data;
      location.hash =
        state.actor.role === "student"
          ? "jobs"
          : state.actor.role === "company"
            ? "workspace"
            : "admin/questions";
      render();
    } catch (error) {
      document.querySelector("#login-message").textContent =
        "接続・実演データの準備を確認してください。" + error.message;
    } finally {
      b.disabled = false;
    }
  } else if (b.hasAttribute("data-logout")) {
    await signOut(auth);
    notice = "";
    loginView();
  } else if (b.dataset.op) mutate({ op: b.dataset.op, jobId: b.dataset.jobId });
});
window.addEventListener("hashchange", () => {
  if (state && auth.currentUser) {
    notice = "";
    render();
    window.scrollTo(0, 0);
  }
});
try {
  if (!local) throw Error("この実演版はlocalhost専用です。");
  const app = initializeApp({
    apiKey: "demo-key",
    projectId: "demo-worklens-presentation",
    authDomain: "demo-worklens-presentation.firebaseapp.com",
  });
  // Email/password only: do not initialize the unused popup/redirect iframe.
  auth = initializeAuth(app, { persistence: browserSessionPersistence });
  connectAuthEmulator(auth, "http://127.0.0.1:9199", { disableWarnings: true });
  const functions = getFunctions(app, "asia-northeast1");
  connectFunctionsEmulator(functions, "127.0.0.1", 5101);
  call = httpsCallable(functions, "worklens", { timeout: 15000 });
  await auth.authStateReady();
  if (auth.currentUser) await reload();
  else loginView();
} catch (error) {
  main.textContent = `起動できませんでした。${error.message}`;
}
