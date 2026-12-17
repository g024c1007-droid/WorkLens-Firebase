
const form = document.getElementById("conditionsForm");
const saveMessage = document.getElementById("saveMessage");

const conditionFields = [
  "salary",
  "salaryValue",
  "holidays",
  "holidaysValue",
  "location",
  "locationValue",
  "workingHours",
  "workingHoursValue",
  "training",
  "trainingValue",
  "support"
];

const STORAGE_KEY = "jobSupportConditions";

function saveConditions(event) {
  event.preventDefault();

  const conditions = {};

  conditionFields.forEach((fieldName) => {
    const field = form.elements.namedItem(fieldName);
    conditions[fieldName] = field.value;
  });

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(conditions)
  );

  saveMessage.textContent = "希望条件を保存しました！";
}

function loadConditions() {
  const savedData = localStorage.getItem(STORAGE_KEY);

  if (!savedData) {
    return;
  }

  try {
    const conditions = JSON.parse(savedData);

    conditionFields.forEach((fieldName) => {
      const field = form.elements.namedItem(fieldName);

      if (
        Object.hasOwn(conditions, fieldName) &&
        [...field.options || []].length === 0
      ) {
        // 入力欄など、選択肢を持たない項目の値を復元
        field.value = conditions[fieldName];
      } else if (
        Object.hasOwn(conditions, fieldName) &&
        [...(field.options || [])].some(
          (option) => option.value === conditions[fieldName]
        )
      ) {
        field.value = conditions[fieldName];
      }
    });
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    saveMessage.textContent =
      "保存データを読み込めなかったため、初期状態に戻しました。";
  }
}

form.addEventListener("submit", saveConditions);

form.addEventListener("reset", () => {
  saveMessage.textContent = "";
  localStorage.removeItem(STORAGE_KEY);
});

loadConditions();
