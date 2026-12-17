
import { companies } from "./data.js";

const params = new URLSearchParams(window.location.search);
const companyId = params.get("id");

const company = companies.find(
  (item) => item.id === companyId
);

function showText(id, value) {
  document.getElementById(id).textContent = value || "未回答";
}

function showInfo(id, items) {
  const list = document.getElementById(id);
  list.replaceChildren();

  items.forEach(([label, value]) => {
    const term = document.createElement("dt");
    term.textContent = label;

    const description = document.createElement("dd");
    description.textContent = value || "未回答";

    list.append(term, description);
  });
}

if (!company) {
  showText("companyName", "企業が見つかりません");
  showText(
    "statusMessage",
    "企業一覧に戻り、別の企業を選択してください。"
  );

  document.getElementById("companyJob").textContent = "";
  document.getElementById("basicInfo").replaceChildren();
  document.getElementById("workInfo").replaceChildren();
  document.getElementById("ruleInfo").replaceChildren();
  document.getElementById("initialWork").textContent = "";
  document.getElementById("supportInfo").textContent = "";
} else {
  showText("companyName", company.name);
  showText("companyJob", `職種：${company.jobType}`);

  showInfo("basicInfo", [
    ["給与", company.salary],
    ["研修期間", company.training],
    ["勤務時間", company.workingHours],
    ["休日", company.holidays]
  ]);

  showInfo("workInfo", [
    ["勤務地", company.location],
    ["勤務先の情報", company.workplace]
  ]);

  showText("initialWork", company.initialWork);
  showText("supportInfo", company.support);

  showInfo("ruleInfo", [
    ["服装", company.dressCode]
  ]);

  showText(
    "statusMessage",
    "※このページは開発用のサンプルデータを表示しています。"
  );
}
