const { randomUUID } = require("node:crypto");
const definitions = [
  ["role", "基本条件", "職種"],
  ["graduation", "基本条件", "対象卒業年度"],
  ["salary", "基本条件", "月給（万円）", "number"],
  ["hours", "基本条件", "勤務時間"],
  ["holidays", "基本条件", "年間休日（日）", "number"],
  ["region", "勤務先と通勤", "都道府県"],
  ["station", "勤務先と通勤", "最寄り駅"],
  ["line", "勤務先と通勤", "路線"],
  ["assignment", "勤務先と通勤", "配属予定の勤務先", "text"],
  ["client", "勤務先と通勤", "客先勤務の可能性"],
  ["transfer", "勤務先と通勤", "転勤の可能性"],
  ["assignment_time", "勤務先と通勤", "勤務地が決まる時期", "text"],
  ["guarantee_scope", "勤務先と通勤", "企業が確約する範囲", "text"],
  ["initial_work", "新人の仕事内容", "入社直後の業務", "text"],
  ["non_development", "新人の仕事内容", "開発以外の業務", "text"],
  ["allocation", "新人の仕事内容", "配属の決め方", "text"],
  ["past_work", "新人の仕事内容", "過去の新入社員の担当例", "text"],
  ["training", "教育と質問の環境", "研修期間（日）", "number"],
  ["training_content", "教育と質問の環境", "研修内容", "text"],
  ["question_contact", "教育と質問の環境", "質問する相手", "text"],
  ["mentor", "教育と質問の環境", "専任メンター"],
  ["meeting", "教育と質問の環境", "質問・面談の機会", "text"],
  ["support", "教育と質問の環境", "独り立ちまでの支援", "text"],
  ["interview_dress", "職場と選考のルール", "面接段階ごとの服装", "text"],
  ["office_dress", "職場と選考のルール", "普段の服装", "text"],
  ["client_dress", "職場と選考のルール", "顧客対応時の服装", "text"],
  ["events", "職場と選考のルール", "イベントの参加ルール", "text"],
  ["communication", "職場と選考のルール", "話し方・質問方法の具体例", "text"],
  ["department_rules", "職場と選考のルール", "部署による違い", "text"],
].map(([key, category, label, kind = "choice"]) => ({
  key,
  category,
  label,
  kind,
}));
function fail(message) {
  throw new Error(message);
}
function text(value, label, max = 2000) {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    fail(`${label}を入力してください（${max}文字以内）。`);
  return value.trim();
}
function own(actor, job) {
  if (actor.role !== "company" || actor.companyId !== job.companyId)
    fail("自社の募集のみ操作できます。");
}
function role(actor, expected) {
  if (actor.role !== expected) fail("この操作の権限がありません。");
}
const published = (job) => job.published === true;
function assess(job, pref) {
  const a = job.answers[pref.key];
  if (!a || !a.value?.trim())
    return { result: "未回答", reason: "公開済みの回答がありません。" };
  if (["不明", "未定", "未確定", "調整中", "確認中"].includes(a.value.trim()))
    return {
      result: "要確認",
      reason: "回答内容が未確定のため判断できません。",
    };
  if (a.certainty !== "GUARANTEED" || a.value === "該当なし")
    return {
      result: "要確認",
      reason: "未確定・予定または適用可否の確認が必要です。",
    };
  const d = definitions.find((d) => d.key === pref.key);
  if (pref.key === "hours") {
    const parse = (value) => {
      const m = value.match(/^(\d{1,2}):(\d{2})[〜～~\-](\d{1,2}):(\d{2})$/);
      if (!m) return null;
      const [h, a, k, b] = m.slice(1).map(Number);
      const start = h * 60 + a,
        end = k * 60 + b;
      return h < 24 && k <= 24 && a < 60 && b < 60 && end > start && end <= 1440
        ? [start, end]
        : null;
    };
    const actual = parse(a.value),
      expected = parse(pref.expected);
    if (!actual || !expected)
      return {
        result: "要確認",
        reason:
          "勤務時間の文章・複数パターン・日をまたぐ時間帯は個別確認が必要です。",
      };
    return {
      result:
        actual[0] >= expected[0] && actual[1] <= expected[1]
          ? "一致"
          : "不一致",
      reason: "勤務時間帯が希望の範囲内か確認しました。",
    };
  }
  if (d?.kind === "text")
    return {
      result: "要確認",
      reason: "文章を読んで適用範囲を確認してください。",
    };
  if (
    ["region", "line", "station"].includes(pref.key) &&
    (!job.answers.assignment ||
      job.answers.assignment.certainty !== "GUARANTEED")
  )
    return { result: "要確認", reason: "配属先が確定していません。" };
  if (d?.kind === "number") {
    const aValue = Number(a.value),
      expected = Number(pref.expected);
    if (
      !a.value.trim() ||
      !pref.expected.trim() ||
      !Number.isFinite(aValue) ||
      !Number.isFinite(expected)
    )
      return { result: "要確認", reason: "数値として判断できません。" };
    return {
      result: aValue >= expected ? "一致" : "不一致",
      reason: "企業が確約した数値を希望の下限と比較しました。",
    };
  }
  return {
    result: a.value === pref.expected ? "一致" : "不一致",
    reason: "企業が確約した回答と希望を比較しました。",
  };
}
function classify(job, prefs) {
  const must = prefs.filter((p) => p.priority === "MUST");
  if (!must.length) return "必須条件未設定";
  const results = must.map((p) => assess(job, p).result);
  return results.includes("不一致")
    ? "必須条件に不一致"
    : results.some((x) => x !== "一致")
      ? "要確認の候補"
      : "条件を満たす募集";
}
function view(state, actor) {
  const jobs = state.jobs.filter(published);
  const base = {
    definitions,
    actor: {
      uid: actor.uid,
      role: actor.role,
      companyId: actor.companyId || "",
    },
    jobs,
    companies: state.companies.filter(
      (c) =>
        actor.role === "admin" ||
        c.id === actor.companyId ||
        jobs.some((j) => j.companyId === c.id),
    ),
    responses: state.responses
      .filter(
        (r) =>
          r.status === "APPROVED" &&
          r.consent &&
          jobs.some((j) => j.id === r.jobId),
      )
      .map(({ studentIds, ...r }) => r),
  };
  if (actor.role === "student") {
    const prefs = state.preferences[actor.uid] || [];
    return {
      ...base,
      jobs: jobs.map((j) => ({
        ...j,
        classification: classify(j, prefs),
        assessments: Object.fromEntries(
          prefs.map((p) => [p.key, assess(j, p)]),
        ),
      })),
      preferences: prefs,
      saved: state.saved[actor.uid] || [],
      comparisons: state.comparisons[actor.uid] || [],
      questions: state.questions.filter((q) => q.studentId === actor.uid),
      reports: state.reports.filter((r) => r.studentId === actor.uid),
    };
  }
  if (actor.role === "company")
    return {
      ...base,
      ownedJobs: state.jobs.filter((j) => j.companyId === actor.companyId),
      groups: state.groups.filter((g) => g.companyId === actor.companyId),
      ownResponses: state.responses.filter(
        (r) => r.companyId === actor.companyId,
      ),
    };
  if (actor.role === "admin")
    return {
      ...base,
      allJobs: state.jobs,
      questions: state.questions,
      groups: state.groups,
      allResponses: state.responses,
      reports: state.reports,
      audit: state.audit,
    };
  fail("利用者の権限が未設定です。");
}
function change(state, actor, data, now = new Date().toISOString()) {
  if (!actor?.uid || !["student", "company", "admin"].includes(actor.role))
    fail("ログインと権限の確認が必要です。");
  if (data.op === "view") return view(state, actor);
  const job = state.jobs.find((j) => j.id === data.jobId);
  const requireJob = () => {
    if (!job) fail("対象募集が見つかりません。");
    return job;
  };
  const activeJob = () => {
    requireJob();
    if (!published(job)) fail("対象募集は現在非公開です。");
  };
  let id;
  switch (data.op) {
    case "company": {
      role(actor, "company");
      const c = state.companies.find((c) => c.id === actor.companyId);
      if (!c) fail("所属企業がありません。");
      if ((c.revision || 0) !== data.revision)
        fail("企業情報が更新されています。再読み込みしてください。");
      const values = {
        name: text(data.name, "企業名", 150),
        headquarters: text(data.headquarters, "本社所在地", 200),
        description: text(data.description, "企業の説明"),
      };
      Object.assign(c, values, { revision: (c.revision || 0) + 1 });
      for (const j of state.jobs.filter((j) => j.companyId === c.id)) {
        j.published = false;
        j.revision++;
        j.answers = {};
        for (const r of state.responses.filter(
          (r) => r.jobId === j.id && r.status === "APPROVED",
        ))
          r.status = "STALE";
        for (const g of state.groups.filter(
          (g) => g.jobId === j.id && g.status === "ANSWERED",
        )) {
          g.status = "REVIEW";
          for (const q of state.questions.filter((q) => q.groupId === g.id)) {
            q.status = "WAITING";
            q.note = "企業情報が更新され、適用範囲を再確認中です。";
          }
        }
      }
      break;
    }
    case "preferences": {
      role(actor, "student");
      if (!Array.isArray(data.preferences))
        fail("希望条件を確認してください。");
      const seen = new Set();
      state.preferences[actor.uid] = data.preferences
        .map((p) => {
          const d = definitions.find((d) => d.key === p.key);
          if (
            !d ||
            seen.has(p.key) ||
            !["MUST", "WANT", "NONE"].includes(p.priority)
          )
            fail("条件の指定が不正です。");
          seen.add(p.key);
          if (p.priority === "NONE") return null;
          const expected = text(p.expected, "希望値", 300);
          if (
            d.kind === "number" &&
            (!Number.isFinite(Number(expected)) || Number(expected) < 0)
          )
            fail("数値の希望値を確認してください。");
          return { key: p.key, priority: p.priority, expected };
        })
        .filter(Boolean);
      break;
    }
    case "save":
    case "compare": {
      role(actor, "student");
      activeJob();
      const target = data.op === "save" ? state.saved : state.comparisons;
      const ids = (target[actor.uid] || []).filter((id) =>
        state.jobs.some((j) => j.id === id && published(j)),
      );
      if (ids.includes(job.id))
        target[actor.uid] = ids.filter((id) => id !== job.id);
      else {
        if (data.op === "compare") {
          const others = ids.filter(
            (id) =>
              state.jobs.find((j) => j.id === id).companyId !== job.companyId,
          );
          if (others.length >= 3)
            fail("比較は最大3社です。候補を外してから追加してください。");
          target[actor.uid] = [...others, job.id];
        } else target[actor.uid] = [...ids, job.id];
      }
      break;
    }
    case "job": {
      role(actor, "company");
      if (job) {
        own(actor, job);
        if (job.revision !== data.revision)
          fail("別の更新があります。再読み込みしてください。");
      }
      if (!state.companies.some((c) => c.id === actor.companyId))
        fail("所属企業がありません。");
      const values = {
        companyId: actor.companyId,
        title: text(data.title, "募集タイトル", 150),
        role: text(data.role, "職種", 100),
        department: text(data.department, "部署", 100),
        description: text(data.description, "仕事内容"),
        location: text(data.location, "配属先", 200),
        salary: Number(data.salary),
        hours: text(data.hours, "勤務時間", 100),
        holidays: Number(data.holidays),
        graduation: Number(data.graduation),
        applicationUrl: text(data.applicationUrl, "応募先", 500),
      };
      if (
        ![values.salary, values.holidays, values.graduation].every(
          Number.isFinite,
        ) ||
        values.salary <= 0 ||
        values.holidays < 0 ||
        values.holidays > 366 ||
        !Number.isInteger(values.graduation) ||
        values.graduation < 2026 ||
        values.graduation > 2100
      )
        fail("給与・休日・年度を確認してください。");
      let url;
      try {
        url = new URL(values.applicationUrl);
      } catch {
        fail("応募先URLを確認してください。");
      }
      if (url.protocol !== "https:" || url.username || url.password)
        fail("応募先はhttpsのURLを指定してください。");
      if (job) {
        Object.assign(job, values, {
          published: false,
          revision: job.revision + 1,
          updatedAt: now,
        });
        for (const r of state.responses.filter(
          (r) => r.jobId === job.id && r.status === "APPROVED",
        ))
          r.status = "STALE";
        job.answers = {};
        for (const g of state.groups.filter(
          (g) => g.jobId === job.id && g.status === "ANSWERED",
        )) {
          g.status = "REVIEW";
          for (const q of state.questions.filter((q) => q.groupId === g.id)) {
            q.status = "WAITING";
            q.note = "募集情報が更新され、回答の適用範囲を再確認中です。";
          }
        }
        id = job.id;
      } else {
        id = randomUUID();
        state.jobs.push({
          id,
          ...values,
          published: false,
          revision: 0,
          answers: {},
          updatedAt: now,
        });
      }
      break;
    }
    case "question":
    case "report": {
      role(actor, "student");
      activeJob();
      id = randomUUID();
      const row = {
        id,
        jobId: job.id,
        studentId: actor.uid,
        body: text(data.body, "内容"),
        status: data.op === "question" ? "WAITING" : "OPEN",
        createdAt: now,
      };
      (data.op === "question" ? state.questions : state.reports).push(row);
      break;
    }
    case "dispatch": {
      role(actor, "admin");
      activeJob();
      if (data.privacyChecked !== true)
        fail("原文と匿名化本文の照合が必要です。");
      if (!Array.isArray(data.requestIds) || !data.requestIds.length)
        fail("確認依頼を選択してください。");
      const selected = data.requestIds.map((id) =>
        state.questions.find((q) => q.id === id),
      );
      if (
        selected.some(
          (q) =>
            !q || q.jobId !== job.id || q.groupId || q.status !== "WAITING",
        ) ||
        new Set(data.requestIds).size !== data.requestIds.length
      )
        fail("同じ募集の未送信質問のみ統合できます。");
      id = randomUUID();
      state.groups.push({
        id,
        jobId: job.id,
        companyId: job.companyId,
        body: text(data.body, "匿名化済み本文"),
        status: "SENT",
        createdAt: now,
      });
      for (const q of selected) q.groupId = id;
      break;
    }
    case "response": {
      requireJob();
      own(actor, job);
      const previous = [...state.responses]
        .reverse()
        .find(
          (r) =>
            r.jobId === job.id &&
            r.key === data.key &&
            r.groupId &&
            ["APPROVED", "STALE"].includes(r.status),
        );
      const groupId = data.groupId || previous?.groupId;
      const group = groupId ? state.groups.find((g) => g.id === groupId) : null;
      if (
        data.groupId &&
        (!group ||
          group.jobId !== job.id ||
          group.companyId !== actor.companyId)
      )
        fail("確認依頼の対象が一致しません。");
      if (
        !definitions.some((d) => d.key === data.key) ||
        !["GUARANTEED", "PLANNED", "UNDECIDED"].includes(data.certainty) ||
        typeof data.consent !== "boolean"
      )
        fail("条件・確実性・公開同意を確認してください。");
      const date = text(data.confirmedAt, "確認日", 10);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date ||
        date >
          new Date(now).toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" })
      )
        fail("確認日は今日以前の実在する日付にしてください。");
      const value = text(data.value, "共通条件の値", 500);
      const d = definitions.find((d) => d.key === data.key);
      if (
        d.kind === "number" &&
        (!Number.isFinite(Number(value)) || Number(value) < 0)
      )
        fail("数値の回答を確認してください。");
      id = randomUUID();
      state.responses.push({
        id,
        jobId: job.id,
        companyId: job.companyId,
        groupId: group?.id || "",
        key: data.key,
        value,
        body: text(data.body, "回答本文"),
        scope: text(data.scope, "適用範囲", 500),
        department: text(data.department, "適用部署", 150),
        respondent: text(data.respondent, "回答者の立場", 100),
        certainty: data.certainty,
        confirmedAt: date,
        consent: data.consent,
        status: "PENDING",
        revision: job.revision,
        createdAt: now,
      });
      if (group) group.status = "REVIEW";
      break;
    }
    case "review": {
      role(actor, "admin");
      const r = state.responses.find((r) => r.id === data.responseId);
      if (!r) fail("回答がありません。");
      const j = state.jobs.find((j) => j.id === r.jobId);
      if (
        !["APPROVED", "REJECTED", "PRIVATE", "WITHDRAWN"].includes(
          data.decision,
        )
      )
        fail("審査結果を確認してください。");
      if (data.decision === "WITHDRAWN") {
        if (r.status !== "APPROVED") fail("公開中の回答のみ停止できます。");
      } else if (!["PENDING", "STALE"].includes(r.status))
        fail("この回答は審査済みです。");
      if (data.decision === "APPROVED") {
        if (!r.consent || data.safetyChecked !== true)
          fail("公開同意と運営の確認が必要です。");
        if (r.revision !== j.revision)
          fail("募集が更新されています。企業が回答を再提出してください。");
        const newer = state.responses.some(
          (x) =>
            x.id !== r.id &&
            x.jobId === r.jobId &&
            x.key === r.key &&
            ["PENDING", "APPROVED"].includes(x.status) &&
            x.createdAt > r.createdAt,
        );
        if (newer) fail("新しい回答があります。最新の回答を審査してください。");
        for (const old of state.responses.filter(
          (x) =>
            x.jobId === r.jobId && x.key === r.key && x.status === "APPROVED",
        ))
          old.status = "SUPERSEDED";
        j.answers[r.key] = {
          value: r.value,
          certainty: r.certainty,
          body: r.body,
          scope: r.scope,
          department: r.department,
          respondent: r.respondent,
          confirmedAt: r.confirmedAt,
          responseId: r.id,
        };
      }
      if (
        data.decision === "WITHDRAWN" &&
        j.answers[r.key]?.responseId === r.id
      )
        delete j.answers[r.key];
      r.status = data.decision;
      r.note = text(data.note, "審査メモ", 1000);
      if (r.groupId) {
        const g = state.groups.find((g) => g.id === r.groupId);
        g.status =
          r.status === "APPROVED"
            ? "ANSWERED"
            : r.status === "REJECTED"
              ? "RETURNED"
              : "CLOSED";
        for (const q of state.questions.filter(
          (q) => q.groupId === r.groupId,
        )) {
          q.status =
            r.status === "APPROVED"
              ? "ANSWERED"
              : r.status === "REJECTED"
                ? "WAITING"
                : "UNANSWERED";
          q.note =
            r.status === "APPROVED"
              ? "公開回答を確認できます。"
              : r.status === "REJECTED"
                ? "企業に回答の修正を依頼しています。"
                : "公開できる回答は得られていません。";
        }
      }
      break;
    }
    case "listing": {
      role(actor, "admin");
      requireJob();
      if (job.revision !== data.revision)
        fail("募集が更新されています。再確認してください。");
      if (typeof data.published !== "boolean") fail("掲載状態が不正です。");
      if (data.published && data.safetyChecked !== true)
        fail("掲載内容の確認が必要です。");
      job.published = data.published;
      if (job.published)
        for (const key of ["role", "graduation", "salary", "hours", "holidays"])
          job.answers[key] = {
            value: String(job[key]),
            certainty: "GUARANTEED",
            scope: `${job.title} / ${job.graduation}年卒`,
            department: job.department,
            respondent: "企業担当者（掲載承認済み基本情報）",
            confirmedAt: now.slice(0, 10),
            body: "募集の基本情報に記載した条件です。",
          };
      break;
    }
    case "resolve": {
      role(actor, "admin");
      const r = state.reports.find((r) => r.id === data.reportId);
      if (!r) fail("報告がありません。");
      if (!["OPEN", "RESOLVED"].includes(data.status))
        fail("対応状況が不正です。");
      r.status = data.status;
      r.note = text(data.note, "対応内容", 1000);
      break;
    }
    case "close": {
      role(actor, "admin");
      const q = state.questions.find((q) => q.id === data.requestId);
      if (!q || q.status !== "WAITING") fail("回答待ちの依頼がありません。");
      q.status = "UNANSWERED";
      q.note = text(data.note, "理由", 1000);
      break;
    }
    default:
      fail("未対応の操作です。");
  }
  state.audit.push({
    op: data.op,
    uid: actor.uid,
    id: id || data.jobId || data.responseId || data.reportId || "",
    at: now,
  });
  return { id: id || "", message: "処理を完了しました。" };
}
function initialState() {
  return {
    companies: [],
    jobs: [],
    questions: [],
    groups: [],
    responses: [],
    reports: [],
    preferences: {},
    saved: {},
    comparisons: {},
    audit: [],
  };
}
module.exports = { definitions, assess, classify, change, view, initialState };
