
import { companies } from "./data.js";

const STORAGE_KEY = "jobSupportConditions";

const companyChoices = document.getElementById("companyChoices");
const selectionMessage = document.getElementById("selectionMessage");
const compareButton = document.getElementById("compareButton");
const resultMessage = document.getElementById("resultMessage");
const comparisonResult = document.getElementById("comparisonResult");

const conditionDefinitions = [
  {
    key: "salary",
    valueKey: "salaryValue",
    label: "給与",
    getCompanyValue: (company) => company.salary,
    matches: (companyValue, conditionValue) => {
      const companySalary = parseSalary(companyValue);
      const desiredSalary = Number(conditionValue);

      return companySalary !== null &&
        Number.isFinite(desiredSalary) &&
        companySalary >= desiredSalary;
    }
  },
  {
    key: "holidays",
    valueKey: "holidaysValue",
    label: "休日",
    getCompanyValue: (company) => company.holidays,
    matches: (companyValue, conditionValue) =>
      companyValue === conditionValue
  },
  {
    key: "location",
    valueKey: "locationValue",
    label: "勤務地",
    getCompanyValue: (company) => company.location,
    matches: (companyValue, conditionValue) =>
      companyValue === conditionValue
  },
  {
    key: "workingHours",
    valueKey: "workingHoursValue",
    label: "勤務時間",
    getCompanyValue: (company) => company.workingHours,
    matches: (companyValue, conditionValue) =>
      companyValue === conditionValue
  },
  {
    key: "training",
    valueKey: "trainingValue",
    label: "研修期間",
    getCompanyValue: (company) => company.training,
    matches: (companyValue, conditionValue) => {
      const months = String(companyValue).match(/(\d+)\s*か月/);

      return months !== null &&
        Number(months[1]) >= Number(conditionValue);
    }
  },
  {
    key: "support",
    valueKey: null,
    label: "研修・サポート",
    getCompanyValue: (company) => company.support,
    matches: (companyValue) =>
      typeof companyValue === "string" &&
      companyValue.trim() !== ""
  }
];

function parseSalary(value) {
  if (typeof value !== "string") {
    return null;
  }

  const match = value.match(/月給\s*(\d+(?:\.\d+)?)\s*万円/);

  if (match) {
    return Number(match[1]) * 10000;
  }

  const yenMatch = value.match(/月給\s*([\d,]+)\s*円/);

  if (yenMatch) {
    return Number(yenMatch[1].replace(/,/g, ""));
  }

  return null;
}

function loadConditions() {
  const savedData = localStorage.getItem(STORAGE_KEY);

  if (!savedData) {
    return null;
  }

  try {
    return JSON.parse(savedData);
  } catch {
    return null;
  }
}

function isUnknown(value) {
  if (value === null || value === undefined) {
    return true;
  }

  const text = String(value).trim();

  return (
    text === "" ||
    text === "未回答" ||
    text === "未登録" ||
    text === "詳細未登録"
  );
}

function formatCompanyValue(definition, value) {
  if (isUnknown(value)) {
    return "要確認";
  }

  if (definition.key === "salary") {
    return value;
  }

  if (definition.key === "training") {
    return value;
  }

  return String(value);
}

function getComparisonStatus(definition, company, conditions) {
  const priority = conditions[definition.key];

  if (!priority || priority === "any") {
    return {
      label: "指定なし",
      className: "status-neutral"
    };
  }

  const companyValue = definition.getCompanyValue(company);

  if (isUnknown(companyValue)) {
    return {
      label: "要確認",
      className: "status-unknown"
    };
  }

  if (
    definition.key === "support" &&
    conditions.support === "required"
  ) {
    return {
      label: "要確認",
      className: "status-unknown"
    };
  }

  const conditionValue = definition.valueKey
    ? conditions[definition.valueKey]
    : null;

  if (definition.key === "support") {
    return {
      label: "情報あり・内容を確認",
      className: "status-neutral"
    };
  }

  if (isUnknown(conditionValue)) {
    return {
      label: "要確認",
      className: "status-unknown"
    };
  }

  const matched = definition.matches(companyValue, conditionValue);

  if (matched) {
    return {
      label: "一致",
      className: "status-match"
    };
  }

  if (priority === "required") {
    return {
      label: "不一致",
      className: "status-mismatch"
    };
  }

  return {
    label: "希望と異なる",
    className: "status-mismatch"
  };
}

function addTextCell(row, text, tagName = "td") {
  const cell = document.createElement(tagName);
  cell.textContent = text;
  row.appendChild(cell);
  return cell;
}

function displayCompanyChoices() {
  companyChoices.replaceChildren();

  companies.forEach((company) => {
    const label = document.createElement("label");
    label.className = "company-choice";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "compareCompany";
    checkbox.value = company.id;

    const name = document.createElement("span");
    name.textContent = company.name;

    label.append(checkbox, name);
    companyChoices.appendChild(label);

    checkbox.addEventListener("change", () => {
      const selected = getSelectedCompanies();

      if (selected.length > 3) {
        checkbox.checked = false;
        selectionMessage.textContent =
          "比較できる企業は最大3社です。";
        return;
      }

      selectionMessage.textContent =
        `選択中：${getSelectedCompanies().length}社`;
    });
  });
}

function getSelectedCompanies() {
  const selectedIds = [
    ...document.querySelectorAll(
      'input[name="compareCompany"]:checked'
    )
  ].map((checkbox) => checkbox.value);

  return companies.filter((company) =>
    selectedIds.includes(company.id)
  );
}

function displayComparison(selectedCompanies, conditions) {
  comparisonResult.replaceChildren();

  const table = document.createElement("table");
  table.className = "comparison-table";

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");

  addTextCell(headerRow, "比較項目", "th");

  selectedCompanies.forEach((company) => {
    addTextCell(headerRow, company.name, "th");
  });

  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");

  conditionDefinitions.forEach((definition) => {
    const row = document.createElement("tr");
    addTextCell(row, definition.label, "th");

    selectedCompanies.forEach((company) => {
      const companyValue = definition.getCompanyValue(company);
      const valueCell = document.createElement("td");

      const value = formatCompanyValue(definition, companyValue);
      const status = getComparisonStatus(
        definition,
        company,
        conditions
      );

      const valueText = document.createElement("p");
      valueText.className = "comparison-value";
      valueText.textContent = value;

      const statusText = document.createElement("span");
      statusText.className = `comparison-status ${status.className}`;
      statusText.textContent = status.label;

      valueCell.append(valueText, statusText);
      row.appendChild(valueCell);
    });

    tbody.appendChild(row);
  });

  table.appendChild(tbody);
  comparisonResult.appendChild(table);
}

compareButton.addEventListener("click", () => {
  const selectedCompanies = getSelectedCompanies();

  if (selectedCompanies.length === 0) {
    resultMessage.textContent =
      "比較する企業を1社以上選択してください。";
    comparisonResult.replaceChildren();
    return;
  }

  const conditions = loadConditions();

  if (!conditions) {
    resultMessage.textContent =
      "希望条件が保存されていません。先に希望条件を設定してください。";
    comparisonResult.replaceChildren();
    return;
  }

  resultMessage.textContent =
    `${selectedCompanies.length}社の比較結果を表示しています。`;

  displayComparison(selectedCompanies, conditions);
});

displayCompanyChoices();
