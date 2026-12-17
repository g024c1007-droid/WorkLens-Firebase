const { test, expect } = require("@playwright/test");
async function login(page, label) {
  await page.goto("/");
  await page.waitForFunction(
    () =>
      document.querySelector("[data-logout]") ||
      document.querySelector("[data-login]"),
  );
  const logout = page.getByRole("button", { name: "ログアウト", exact: true });
  if (await logout.count()) await logout.click();
  await page
    .getByRole("button", { name: label + "として開始", exact: true })
    .click();
  await expect(page.locator("#account")).toContainText(
    label.startsWith("学生")
      ? "学生"
      : label.startsWith("企業")
        ? "企業担当者"
        : "運営担当者",
  );
}
async function done(page) {
  await expect(page.getByRole("status")).toBeVisible();
}
test("企業基本情報・新規募集・共通条件回答を保存し、運営が確認して掲載", async ({
  page,
}, info) => {
  await login(page, "企業担当者 B");
  const company = page
    .locator("details")
    .filter({
      has: page.locator("summary").filter({ hasText: /^企業基本情報を編集$/ }),
    });
  await company.locator("summary").click();
  await company
    .getByLabel("企業の説明", { exact: true })
    .fill("Webサービスの制作・開発を行う発表用の架空企業です。");
  await company
    .getByRole("button", { name: "企業情報を保存して審査に出す" })
    .click();
  await done(page);
  // Restore this company's original listing after the explicit re-review.
  await login(page, "運営担当者");
  await page.goto("/#admin/listings");
  const original = page
    .locator("article.panel")
    .filter({
      has: page.getByRole("heading", {
        name: "Web制作エンジニア",
        exact: true,
      }),
    });
  await original.getByLabel("募集内容・適用範囲・応募先を確認").check();
  await original.getByRole("button", { name: "掲載を承認する" }).click();
  await expect(original).toContainText("掲載中");
  await login(page, "企業担当者 B");
  await page.getByRole("link", { name: "新しい募集を登録" }).click();
  const title = `新規登録の実演-${info.project.name}-${Date.now()}`;
  await page.getByLabel("募集タイトル", { exact: true }).fill(title);
  await page
    .getByLabel("勤務地（配属先）", { exact: true })
    .fill("神奈川県の自社オフィス");
  await page
    .getByLabel("仕事内容", { exact: true })
    .fill("Webアプリケーションの開発とテストを担当します。");
  await page.getByRole("button", { name: "募集を保存して審査に出す" }).click();
  await done(page);
  const jobId = page.url().split("#edit/")[1];
  expect(jobId).toBeTruthy();
  const training = page
    .locator("details")
    .filter({ has: page.locator("summary").filter({ hasText: /^研修内容$/ }) });
  await training.locator("summary").click();
  await training
    .getByLabel("共通条件の値", { exact: true })
    .fill("基礎研修とチーム開発");
  await training
    .getByLabel("回答内容・具体例")
    .fill(`新規募集の研修回答-${title}`);
  await training.getByLabel("条件の確実性").selectOption("GUARANTEED");
  await training.getByLabel("一般公開への同意").selectOption("yes");
  await training.getByRole("button", { name: "回答を運営へ送信" }).click();
  await expect(page).toHaveURL(/#workspace/);
  await login(page, "運営担当者");
  await page.goto("/#admin/listings");
  const listing = page
    .locator("article.panel")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await listing.getByLabel("募集内容・適用範囲・応募先を確認").check();
  await listing.getByRole("button", { name: "掲載を承認する" }).click();
  await expect(listing).toContainText("掲載中");
  await page.goto("/#admin/reviews");
  const review = page
    .locator("article[data-response-id]")
    .filter({ hasText: `新規募集の研修回答-${title}` });
  await review.getByLabel("審査結果").selectOption("APPROVED");
  await review
    .getByLabel("審査メモ")
    .fill("公開同意・部署・対象募集の適用範囲を確認しました。");
  await review.getByLabel("公開同意・適用範囲").check();
  await review.getByRole("button", { name: "審査結果を確定する" }).click();
  await expect(review).toContainText("公開済み");
  await login(page, "学生 B");
  await page.goto("/#job/" + jobId);
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(`新規募集の研修回答-${title}`, { exact: true }).first(),
  ).toBeVisible();
});
test("7機能を同じ募集・質問で実演、同意・承認・更新・再審査・別学生閲覧", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const suffix = `${info.project.name}-${Date.now()}`;
  const question = `発表検証-${suffix} 研修後の質問先を教えてください。`,
    original = `秘密の氏名 secret-${suffix}@example.test ${question}`;
  await login(page, "学生 A");
  await page.goto("/#preferences");
  await page
    .getByLabel("専任メンターの優先度", { exact: true })
    .selectOption("NONE");
  await page.getByRole("button", { name: "希望条件を保存する" }).click();
  await done(page);
  await page.goto("/#jobs");
  await expect(
    page.getByRole("heading", { name: /必須条件未設定/ }),
  ).toBeVisible();
  await page.goto("/#preferences");
  await page
    .getByLabel("専任メンターの優先度", { exact: true })
    .selectOption("MUST");
  await page.getByLabel("専任メンターの希望値", { exact: true }).fill("あり");
  await page.getByRole("button", { name: "希望条件を保存する" }).click();
  await done(page);
  await page.goto("/#job/j0");
  const save = page.getByRole("button", { name: "募集を保存", exact: true });
  if (await save.count()) await save.click();
  await expect(
    page.getByRole("button", { name: "保存済み・解除" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "保存済み・解除" }),
  ).toBeVisible();
  for (const id of ["j0", "j1", "j2"]) {
    await page.goto("/#job/" + id);
    const b = page.getByRole("button", { name: "比較に追加", exact: true });
    if (await b.count()) await b.click();
    await expect(
      page.getByRole("button", { name: "比較から外す" }),
    ).toBeVisible();
  }
  await page.goto("/#job/j3");
  await page.getByRole("button", { name: "比較に追加", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("最大3社");
  await page.goto("/#compare");
  await expect(page.locator("thead th")).toHaveCount(4);
  await page
    .getByRole("link", { name: "教育と質問の環境", exact: true })
    .click();
  await expect(page.locator("#category-3")).toBeInViewport();
  await page.goto("/#job/j0");
  await page.getByRole("link", { name: "運営に確認を依頼する" }).click();
  await page.getByLabel("確認したいこと").fill(original);
  await page.getByRole("button", { name: "運営へ送信する" }).click();
  await expect(page).toHaveURL(/#history/);
  await expect(page.getByText(original, { exact: true })).toBeVisible();
  await login(page, "運営担当者");
  const dispatch = page.locator("section.panel").filter({ hasText: original });
  await dispatch.locator("input[name=requestIds]").check();
  await dispatch.getByLabel("企業に送る匿名化済み本文").fill(question);
  await dispatch.getByLabel("原文と照合し").check();
  await dispatch
    .getByRole("button", { name: "匿名化した質問を企業へ送信" })
    .click();
  await expect(dispatch).toHaveCount(0);
  await login(page, "企業担当者");
  expect(await page.content()).not.toContain(`secret-${suffix}@example.test`);
  const request = page
    .locator("article.panel")
    .filter({
      has: page.getByRole("heading", { name: question, exact: true }),
    });
  await request.getByRole("link", { name: "依頼を確認・回答する" }).click();
  await page.getByLabel("関連する共通条件").selectOption("mentor");
  await page.getByLabel("共通条件の値", { exact: true }).fill("あり");
  await page
    .getByLabel("回答内容・具体例")
    .fill(`専任メンターが毎週面談します。${suffix}`);
  await page.getByLabel("条件の確実性").selectOption("GUARANTEED");
  await page.getByLabel("一般公開への同意").selectOption("yes");
  await page.getByRole("button", { name: "回答を運営へ送信" }).click();
  await expect(page).toHaveURL(/#workspace/);
  await login(page, "学生 B");
  await page.goto("/#job/j0");
  await expect(
    page.getByText(`専任メンターが毎週面談します。${suffix}`, { exact: true }),
  ).toHaveCount(0);
  await login(page, "運営担当者");
  await page.goto("/#admin/reviews");
  const review = page
    .locator("article[data-response-id]")
    .filter({ hasText: `専任メンターが毎週面談します。${suffix}` });
  await review.getByLabel("審査結果").selectOption("APPROVED");
  await review
    .getByLabel("審査メモ")
    .fill("公開同意・対象募集・適用範囲・匿名性を確認しました。");
  await review.getByLabel("公開同意・適用範囲").check();
  await review.getByRole("button", { name: "審査結果を確定する" }).click();
  await expect(review).toContainText("公開済み");
  await login(page, "学生 B");
  await page.goto("/#job/j0");
  await expect(
    page
      .getByText(`専任メンターが毎週面談します。${suffix}`, { exact: true })
      .first(),
  ).toBeVisible();
  await page.getByRole("link", { name: "情報の誤り・変更を報告する" }).click();
  await page
    .getByLabel("誤り・変更の内容")
    .fill(`発表検証-${suffix} 勤務時間の変更をご確認ください。`);
  await page.getByRole("button", { name: "運営へ送信する" }).click();
  await expect(page).toHaveURL(/#history/);
  await login(page, "企業担当者");
  await page.goto("/#edit/j0");
  await page
    .getByLabel("月給（万円）", { exact: true })
    .fill(info.project.name === "desktop" ? "29" : "30");
  await page.getByRole("button", { name: "募集を保存して審査に出す" }).click();
  await done(page);
  await expect(page.locator("main")).toContainText("非公開・掲載審査待ち");
  await login(page, "運営担当者");
  await page.goto("/#admin/listings");
  const listing = page
    .locator("article.panel")
    .filter({
      has: page.getByRole("heading", {
        name: "自社サービスのWebエンジニア",
        exact: true,
      }),
    });
  await listing.getByLabel("募集内容・適用範囲・応募先を確認").check();
  await listing.getByRole("button", { name: "掲載を承認する" }).click();
  await expect(listing).toContainText("掲載中");
  await page.goto("/#admin/reports");
  const report = page
    .locator("article.panel")
    .filter({ hasText: `発表検証-${suffix} 勤務時間` });
  await report.getByLabel("対応状況").selectOption("RESOLVED");
  await report
    .getByLabel("学生に表示する対応内容")
    .fill("企業に確認し、情報の更新と再審査を行いました。");
  await report.getByRole("button", { name: "対応状況を保存" }).click();
  await expect(report).toContainText("対応済み");
  await login(page, "企業担当者");
  await page.goto("/#edit/j0");
  const mentor = page
    .locator("details")
    .filter({
      has: page.locator("summary").filter({ hasText: /^専任メンター$/ }),
    });
  await mentor.locator("summary").click();
  await mentor.getByLabel("共通条件の値", { exact: true }).fill("あり");
  await mentor
    .getByLabel("回答内容・具体例")
    .fill(`更新後も専任メンターが毎週面談します。${suffix}`);
  await mentor.getByLabel("条件の確実性").selectOption("GUARANTEED");
  await mentor.getByLabel("一般公開への同意").selectOption("yes");
  await mentor.getByRole("button", { name: "回答を運営へ送信" }).click();
  await expect(page).toHaveURL(/#workspace/);
  await login(page, "運営担当者");
  await page.goto("/#admin/reviews");
  const update = page
    .locator("article[data-response-id]")
    .filter({ hasText: `更新後も専任メンターが毎週面談します。${suffix}` });
  await update.getByLabel("審査結果").selectOption("APPROVED");
  await update
    .getByLabel("審査メモ")
    .fill("更新された募集に対する適用範囲を確認しました。");
  await update.getByLabel("公開同意・適用範囲").check();
  await update.getByRole("button", { name: "審査結果を確定する" }).click();
  await expect(update).toContainText("公開済み");
  await login(page, "学生 A");
  await page.goto("/#history");
  await expect(
    page
      .getByText(`更新後も専任メンターが毎週面談します。${suffix}`, {
        exact: true,
      })
      .first(),
  ).toBeVisible();
  await page.goto("/#job/j0");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: `test-results/presentation-${info.project.name}.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
