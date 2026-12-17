const { test } = require("node:test"),
  assert = require("node:assert/strict");
const {
  initialState,
  change,
  classify,
  assess,
  view,
} = require("../functions/model.cjs");
const student = { uid: "s1", role: "student" },
  other = { uid: "s2", role: "student" },
  admin = { uid: "a", role: "admin" },
  company = { uid: "c", role: "company", companyId: "c0" };
function fixture() {
  const s = initialState();
  s.companies = [{ id: "c0", name: "架空企業" }];
  s.jobs = [
    {
      id: "j0",
      companyId: "c0",
      title: "開発職",
      role: "開発",
      graduation: 2027,
      salary: 26,
      holidays: 125,
      hours: "9:00〜18:00",
      department: "開発部",
      description: "開発します",
      location: "東京都",
      applicationUrl: "https://example.com",
      revision: 0,
      published: true,
      answers: {},
    },
  ];
  return s;
}
const answer = {
  op: "response",
  jobId: "j0",
  key: "mentor",
  value: "あり",
  body: "週1回の面談を実施します",
  scope: "2027年卒の開発職",
  department: "開発部",
  respondent: "採用担当者",
  confirmedAt: "2026-10-07",
  certainty: "GUARANTEED",
  consent: true,
};
const apply = (s, a, d) => change(s, a, d, "2026-11-05T03:00:00.000Z");
function question(s) {
  return apply(s, student, {
    op: "question",
    jobId: "j0",
    body: "秘密の氏名 secret@example.test 研修後に相談できますか",
  }).id;
}
function dispatch(s) {
  const id = question(s);
  const groupId = apply(s, admin, {
    op: "dispatch",
    jobId: "j0",
    requestIds: [id],
    body: "研修後の質問先を教えてください",
    privacyChecked: true,
  }).id;
  return { id, groupId };
}
const approve = (s, id) =>
  apply(s, admin, {
    op: "review",
    responseId: id,
    decision: "APPROVED",
    safetyChecked: true,
    note: "同意・適用範囲・匿名性を確認",
  });
test("同じ募集・同じ質問の学生→運営→企業→運営→別学生のフロー", () => {
  const s = fixture(),
    { id, groupId } = dispatch(s);
  const c = view(s, company);
  assert(!JSON.stringify(c).includes("secret@example.test"));
  assert(!JSON.stringify(c).includes("s1"));
  assert.equal(c.groups[0].body, "研修後の質問先を教えてください");
  const responseId = apply(s, company, { ...answer, groupId }).id;
  assert.equal(view(s, other).responses.length, 0);
  approve(s, responseId);
  assert.equal(view(s, other).responses[0].body, answer.body);
  assert.equal(s.questions.find((q) => q.id === id).status, "ANSWERED");
  assert.equal(s.jobs[0].answers.mentor.value, "あり");
});
test("公開不同意・未確認・他学生・他社・学生の承認を拒否", () => {
  const s = fixture();
  question(s);
  assert.equal(view(s, other).questions.length, 0);
  const id = apply(s, company, { ...answer, consent: false }).id;
  assert.throws(() => approve(s, id), /公開同意/);
  assert.throws(
    () =>
      apply(s, student, { op: "review", responseId: id, decision: "APPROVED" }),
    /権限/,
  );
  assert.throws(
    () => apply(s, { ...company, companyId: "c1" }, answer),
    /自社/,
  );
  assert.throws(
    () =>
      apply(s, admin, {
        op: "dispatch",
        jobId: "j0",
        requestIds: [s.questions[0].id],
        body: "質問",
      }),
    /照合/,
  );
  assert.throws(
    () => apply(s, company, { ...answer, confirmedAt: "2026-02-30" }),
    /実在/,
  );
});
test("未回答・予定・文章確認を不一致にせず、必須未設定を適合にしない", () => {
  const j = fixture().jobs[0],
    p = { key: "mentor", priority: "MUST", expected: "あり" };
  assert.equal(classify(j, []), "必須条件未設定");
  assert.equal(classify(j, [{ ...p, priority: "WANT" }]), "必須条件未設定");
  assert.equal(assess(j, p).result, "未回答");
  j.answers.mentor = { value: "なし", certainty: "UNDECIDED" };
  assert.equal(classify(j, [p]), "要確認の候補");
  j.answers.mentor.certainty = "GUARANTEED";
  assert.equal(classify(j, [p]), "必須条件に不一致");
  j.answers.mentor.value = "あり";
  assert.equal(classify(j, [p]), "条件を満たす募集");
  j.answers.question_contact = { value: "先輩", certainty: "GUARANTEED" };
  assert.equal(
    classify(j, [
      { key: "question_contact", priority: "MUST", expected: "先輩" },
    ]),
    "要確認の候補",
  );
});
test("路線が一致しても配属未確定なら要確認", () => {
  const j = fixture().jobs[0];
  j.answers.line = { value: "中央線", certainty: "GUARANTEED" };
  assert.equal(assess(j, { key: "line", expected: "中央線" }).result, "要確認");
});
test("最大3社・各社1募集、保存解除、本人の希望条件を維持", () => {
  const s = fixture();
  for (let i = 1; i < 4; i++)
    s.jobs.push({ ...s.jobs[0], id: `j${i}`, companyId: `c${i}` });
  for (let i = 0; i < 3; i++)
    apply(s, student, { op: "compare", jobId: `j${i}` });
  assert.throws(
    () => apply(s, student, { op: "compare", jobId: "j3" }),
    /最大3社/,
  );
  apply(s, student, { op: "save", jobId: "j0" });
  assert.deepEqual(view(s, student).saved, ["j0"]);
  apply(s, student, { op: "save", jobId: "j0" });
  assert.deepEqual(view(s, student).saved, []);
  apply(s, student, {
    op: "preferences",
    preferences: [{ key: "mentor", priority: "MUST", expected: "あり" }],
  });
  assert.equal(view(s, other).preferences.length, 0);
});
test("回答更新の承認前は旧版を公開し、承認後に質問履歴も更新", () => {
  const s = fixture(),
    { groupId } = dispatch(s);
  const first = apply(s, company, { ...answer, groupId }).id;
  approve(s, first);
  const second = change(
    s,
    company,
    { ...answer, body: "週2回に更新しました" },
    "2026-11-05T04:00:00.000Z",
  ).id;
  assert.equal(s.jobs[0].answers.mentor.body, answer.body);
  approve(s, second);
  assert.equal(s.jobs[0].answers.mentor.body, "週2回に更新しました");
  assert.equal(view(s, other).responses[0].groupId, groupId);
  assert.equal(s.responses.find((r) => r.id === first).status, "SUPERSEDED");
});
test("基本情報更新→非公開→再掲載、古い回答の承認拒否、誤情報報告", () => {
  const s = fixture(),
    id = apply(s, company, answer).id;
  approve(s, id);
  apply(s, company, {
    ...s.jobs[0],
    op: "job",
    jobId: "j0",
    salary: 28,
    revision: 0,
  });
  assert.equal(view(s, student).jobs.length, 0);
  assert.equal(s.responses[0].status, "STALE");
  assert.throws(() => approve(s, id), /更新/);
  assert.throws(
    () =>
      apply(s, admin, {
        op: "listing",
        jobId: "j0",
        revision: 1,
        published: true,
      }),
    /確認/,
  );
  apply(s, admin, {
    op: "listing",
    jobId: "j0",
    revision: 1,
    published: true,
    safetyChecked: true,
  });
  assert.equal(s.jobs[0].answers.salary.value, "28");
  const report = apply(s, student, {
    op: "report",
    jobId: "j0",
    body: "勤務時間を確認してください",
  }).id;
  apply(s, admin, {
    op: "resolve",
    reportId: report,
    status: "RESOLVED",
    note: "企業に確認しました",
  });
  assert.equal(view(s, student).reports[0].status, "RESOLVED");
  assert.equal(view(s, other).reports.length, 0);
});
test("別募集の統合・二重転送・古い募集版の編集・不正URLを拒否", () => {
  const s = fixture();
  s.jobs.push({ ...s.jobs[0], id: "j1" });
  const id = question(s);
  assert.throws(
    () =>
      apply(s, admin, {
        op: "dispatch",
        jobId: "j1",
        requestIds: [id],
        body: "質問",
        privacyChecked: true,
      }),
    /同じ募集/,
  );
  apply(s, admin, {
    op: "dispatch",
    jobId: "j0",
    requestIds: [id],
    body: "質問",
    privacyChecked: true,
  });
  assert.throws(
    () =>
      apply(s, admin, {
        op: "dispatch",
        jobId: "j0",
        requestIds: [id],
        body: "質問",
        privacyChecked: true,
      }),
    /同じ募集/,
  );
  assert.throws(
    () =>
      apply(s, company, {
        ...s.jobs[0],
        op: "job",
        jobId: "j0",
        revision: 100,
      }),
    /別の更新/,
  );
  assert.throws(
    () =>
      apply(s, company, {
        ...s.jobs[0],
        op: "job",
        jobId: "j0",
        applicationUrl: "javascript:alert(1)",
      }),
    /https/,
  );
});
