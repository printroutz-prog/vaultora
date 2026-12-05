"use strict";

const form = document.querySelector("#report-form");
const kind = document.querySelector("#report-kind");
const title = document.querySelector("#report-title");
const details = document.querySelector("#report-details");
const version = document.querySelector("#report-version");
const hint = document.querySelector("#details-hint");

kind.addEventListener("change", () => {
  hint.textContent =
    kind.value === "bug"
      ? "Describe what happened, what you expected, and how to reproduce it."
      : "Describe what you’d like Vaultora to do and how it would help.";
});

for (const field of [title, details]) {
  field.addEventListener("input", () => field.setCustomValidity(""));
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  for (const field of [title, details]) {
    field.setCustomValidity(
      field.value.trim() ? "" : "Please fill out this field.",
    );
  }
  if (!form.reportValidity()) return;

  const type = kind.value === "bug" ? "Bug report" : "Feature request";
  const body = [
    "### " + type,
    details.value.trim(),
    ...(version.value.trim()
      ? ["### Vaultora version", version.value.trim()]
      : []),
  ].join("\n\n");
  const issue = new URL(
    "https://github.com/printroutz-prog/vaultora/issues/new",
  );
  issue.searchParams.set(
    "title",
    "[" +
      (kind.value === "bug" ? "Bug" : "Feature") +
      "] " +
      title.value.trim(),
  );
  issue.searchParams.set("body", body);
  window.location.assign(issue);
});

form.hidden = false;
