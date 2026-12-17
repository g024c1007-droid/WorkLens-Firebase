// This script must never connect to a cloud project or a pre-existing database.
const projectId = "demo-worklens-presentation";
if (process.env.GCLOUD_PROJECT && process.env.GCLOUD_PROJECT !== projectId)
  throw Error("Only the isolated demo project is allowed");
process.env.GCLOUD_PROJECT = projectId;
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9199";
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8180";
const { initializeApp } = require("firebase-admin/app"),
  { getAuth } = require("firebase-admin/auth"),
  { getFirestore } = require("firebase-admin/firestore");
const { initialState } = require("../functions/model.cjs");
initializeApp({ projectId });
(async () => {
  const db = getFirestore(),
    ref = db.doc("presentation/state");
  if ((await ref.get()).exists)
    throw Error(
      "既存データを保護するため、再シードは拒否しました。Emulatorを終了し、新規起動してください。",
    );
  const accounts = [
    ["student-a", "student-a@example.test", "student"],
    ["student-b", "student-b@example.test", "student"],
    ["company-a", "company-a@example.test", "company", "c0"],
    ["company-b", "company-b@example.test", "company", "c1"],
    ["admin-a", "admin-a@example.test", "admin"],
  ];
  for (const [uid, email, role, companyId] of accounts) {
    await getAuth().createUser({
      uid,
      email,
      password: "LocalDemo2026!",
      displayName: uid,
    });
    await getAuth().setCustomUserClaims(uid, {
      role,
      ...(companyId ? { companyId } : {}),
    });
  }
  const s = initialState(),
    today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
  for (let i = 0; i < 4; i++) {
    s.companies.push({
      id: `c${i}`,
      name: [
        "こもれびコード（架空）",
        "みなとウェブ（架空）",
        "あおぞらシステム（架空）",
        "つばさ開発（架空）",
      ][i],
      headquarters: ["東京都", "神奈川県", "東京都", "千葉県"][i],
      description: "発表用の架空企業です。IT・Webサービスを開発しています。",
    });
    const j = {
      id: `j${i}`,
      companyId: `c${i}`,
      title: [
        "自社サービスのWebエンジニア",
        "Web制作エンジニア",
        "システム開発職",
        "アプリ開発エンジニア",
      ][i],
      role: "Webエンジニア",
      department: "開発部",
      description: "チームでWebサービスの開発・テストを担当します。",
      location: i === 1 ? "配属先未定" : "東京都の自社オフィス",
      salary: 26 + i,
      hours: "9:00〜18:00",
      holidays: 125,
      graduation: 2027,
      applicationUrl: "https://example.com/",
      published: true,
      revision: 0,
      answers: {},
      updatedAt: new Date().toISOString(),
    };
    const answer = (
      value,
      certainty = "GUARANTEED",
      body = "募集に適用される企業の回答です。",
    ) => ({
      value,
      certainty,
      body,
      scope: `${j.title} / 2027年卒`,
      department: j.department,
      respondent: "採用担当者",
      confirmedAt: today,
    });
    for (const key of ["role", "graduation", "salary", "hours", "holidays"])
      j.answers[key] = answer(String(j[key]));
    j.answers.region = answer(
      i === 1 ? "神奈川県" : "東京都",
      i === 1 ? "UNDECIDED" : "GUARANTEED",
    );
    j.answers.assignment = answer(
      j.location,
      i === 1 ? "UNDECIDED" : "GUARANTEED",
    );
    j.answers.line = answer(
      i === 1 ? "未定" : "中央線",
      i === 1 ? "UNDECIDED" : "GUARANTEED",
    );
    j.answers.training = answer(String(30 + i * 30));
    j.answers.training_content = answer("基礎研修とチームでの開発演習");
    if (i === 2) j.answers.mentor = answer("なし");
    if (i === 3) j.answers.mentor = answer("あり", "PLANNED");
    s.jobs.push(j);
  }
  await ref.create(s);
  console.log(
    "Firebase Auth: 5アカウント / Firestore: 架空4社4募集。実データの変更なし。",
  );
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
