
import { companies } from "./data.js";

const companyList = document.getElementById("companyList");
const searchInput = document.getElementById("searchInput");
const searchButton = document.getElementById("searchButton");

function displayCompanies(companyData) {
  companyList.replaceChildren();

  if (companyData.length === 0) {
    companyList.textContent =
      "該当する企業が見つかりませんでした。";
    return;
  }

  companyData.forEach((company) => {
    const card = document.createElement("article");
    card.className = "company-card";

    const title = document.createElement("h3");
    title.textContent = company.name;

    const job = document.createElement("p");
    job.textContent = `職種：${company.jobType}`;

    const location = document.createElement("p");
    location.textContent = `勤務地：${company.location}`;

    const salary = document.createElement("p");
    salary.textContent = `給与：${company.salary}`;

    const training = document.createElement("p");
    training.textContent = `研修：${company.training}`;

    const detailLink = document.createElement("a");
    detailLink.className = "detail-link";
    detailLink.href =
      `detail.html?id=${encodeURIComponent(company.id)}`;
    detailLink.textContent = "詳細を見る";

    card.append(
      title,
      job,
      location,
      salary,
      training,
      detailLink
    );

    companyList.appendChild(card);
  });
}

function searchCompanies() {
  const keyword = searchInput.value.trim().toLowerCase();

  const filteredCompanies = companies.filter((company) => {
    const searchableText =
      `${company.name} ${company.jobType} ${company.location}`
        .toLowerCase();

    return searchableText.includes(keyword);
  });

  displayCompanies(filteredCompanies);
}

searchButton.addEventListener("click", searchCompanies);

searchInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    searchCompanies();
  }
});

displayCompanies(companies);
