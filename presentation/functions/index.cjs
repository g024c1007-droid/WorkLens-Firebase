const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { change } = require("./model.cjs");
initializeApp();
exports.worklens = onCall(
  {
    region: "asia-northeast1",
    cors: [/^http:\/\/(localhost|127\.0\.0\.1):5100$/],
  },
  async (request) => {
    if (!request.auth)
      throw new HttpsError("unauthenticated", "ログインしてください。");
    const actor = {
      uid: request.auth.uid,
      role: request.auth.token.role,
      companyId: request.auth.token.companyId,
    };
    if (!["student", "company", "admin"].includes(actor.role))
      throw new HttpsError("permission-denied", "利用権限がありません。");
    if (!request.data || typeof request.data.op !== "string")
      throw new HttpsError("invalid-argument", "操作を確認してください。");
    const db = getFirestore(),
      ref = db.doc("presentation/state");
    try {
      return await db.runTransaction(async (tx) => {
        const snapshot = await tx.get(ref);
        if (!snapshot.exists) throw new Error("実演データを準備してください。");
        const state = snapshot.data();
        const result = change(state, actor, request.data);
        if (request.data.op !== "view") tx.set(ref, state);
        return result;
      });
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      throw new HttpsError("failed-precondition", error.message);
    }
  },
);
