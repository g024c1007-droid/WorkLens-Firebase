const { test } = require("node:test"),
  assert = require("node:assert/strict");
const project = "demo-worklens-presentation",
  authUrl =
    "http://127.0.0.1:9199/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key",
  endpoint = `http://127.0.0.1:5101/${project}/asia-northeast1/worklens`;
async function login(id) {
  const r = await fetch(authUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: id + "@example.test",
      password: "LocalDemo2026!",
      returnSecureToken: true,
    }),
  });
  assert.equal(r.status, 200);
  return (await r.json()).idToken;
}
async function call(token, data) {
  return fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({ data }),
  });
}
test("Firebase AuthとFunctionsが未認証・権限偽装・不同意公開を拒否し、Firestore直接アクセスを拒否", async () => {
  assert.equal((await call(null, { op: "view" })).status, 401);
  const student = await login("student-a"),
    other = await login("student-b"),
    company = await login("company-b"),
    admin = await login("admin-a");
  assert.equal(
    (
      await call(student, {
        op: "listing",
        jobId: "j0",
        published: true,
        revision: 0,
        safetyChecked: true,
        role: "admin",
      })
    ).status,
    400,
  );
  assert.equal(
    (await call(company, { op: "job", jobId: "j0", revision: 0 })).status,
    400,
  );
  const requested = await call(student, {
    op: "question",
    jobId: "j0",
    body: "連絡先 firebase-security@example.test 研修後の相談先を確認したいです。",
    studentId: "student-b",
  });
  assert.equal(requested.status, 200);
  const id = (await requested.json()).result.id;
  const own = (await (await call(student, { op: "view" })).json()).result,
    others = (await (await call(other, { op: "view" })).json()).result;
  assert(own.questions.some((q) => q.id === id));
  assert(!others.questions.some((q) => q.id === id));
  const dispatched = await call(admin, {
    op: "dispatch",
    jobId: "j0",
    requestIds: [id],
    body: "研修後の相談先を教えてください（セキュリティ検証）",
    privacyChecked: true,
  });
  assert.equal(dispatched.status, 200);
  const companyA = await login("company-a"),
    data = (await (await call(companyA, { op: "view" })).json()).result;
  assert(!JSON.stringify(data).includes("firebase-security@example.test"));
  assert(!JSON.stringify(data).includes("student-a"));
  const submitted = await call(companyA, {
    op: "response",
    jobId: "j0",
    key: "mentor",
    value: "あり",
    body: "不同意なので公開してはいけない検証回答",
    department: "開発部",
    scope: "2027年卒",
    respondent: "採用担当者",
    confirmedAt: "2026-10-07",
    certainty: "GUARANTEED",
    consent: false,
  });
  assert.equal(submitted.status, 200);
  const responseId = (await submitted.json()).result.id;
  assert.equal(
    (
      await call(admin, {
        op: "review",
        responseId,
        decision: "APPROVED",
        safetyChecked: true,
        note: "公開不可を検証",
      })
    ).status,
    400,
  );
  const publicView = (await (await call(other, { op: "view" })).json()).result;
  assert(
    !JSON.stringify(publicView).includes("不同意なので公開してはいけない"),
  );
  const direct = await fetch(
    `http://127.0.0.1:8180/v1/projects/${project}/databases/(default)/documents/presentation/state`,
    { headers: { Authorization: "Bearer " + student } },
  );
  assert.equal(direct.status, 403);
});
