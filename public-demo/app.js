const examples = [
  {
    name: "Fictional Cedar Labs — security review",
    stage: "Evaluation",
    outcomeType: "success",
    stakeholder: "Synthetic role: security lead",
    objection: "Synthetic: approval requires SSO, documented data residency, and a completed security review.",
    alternative: "Synthetic alternative: keep the current vendor",
    pricing: "Synthetic: pilot scope discussed; no amount recorded",
    response: "Synthetic: shared the security packet, mapped SSO and residency controls, and proposed a sandbox using no production data.",
    outcome: "Synthetic success — security approved the limited sandbox; the fictional deal advanced to pilot review.",
  },
  {
    name: "Fictional Mariner Health — annual plan",
    stage: "Negotiation",
    outcomeType: "failure",
    stakeholder: "Synthetic role: finance partner",
    objection: "Synthetic: the annual commitment is above the remaining Q4 budget.",
    alternative: "Synthetic alternative: defer the purchase",
    pricing: "Synthetic: annual plan; no amount recorded",
    response: "Synthetic: offered a phased start, but did not change the buyer's budget timing.",
    outcome: "Synthetic failure — no purchase before the budget freeze; the fictional buyer deferred to the next cycle.",
  },
  {
    name: "Fictional Brightpath — analytics pilot",
    stage: "Proposal",
    outcomeType: "success",
    stakeholder: "Synthetic role: revenue operations lead",
    objection: "Synthetic: seasonal seat counts make per-seat pricing hard to forecast.",
    alternative: "Synthetic alternative: an internal spreadsheet",
    pricing: "Synthetic: fixed base plus a capped seasonal seat band; no amount recorded",
    response: "Synthetic: modeled a low and peak season using the buyer's own seat ranges, then documented the cap.",
    outcome: "Synthetic success — the buyer agreed to evaluate the capped structure in a pilot.",
  },
  {
    name: "Fictional Tern Systems — workflow rollout",
    stage: "Evaluation",
    outcomeType: "failure",
    stakeholder: "Synthetic role: IT program manager",
    objection: "Synthetic: the rollout requires an on-premises export format not supported by the product.",
    alternative: "Synthetic alternative: a fictional competitor with the required export",
    pricing: "Synthetic: not discussed",
    response: "Synthetic: acknowledged the gap, explained a manual export option, and checked whether it met the audit requirement.",
    outcome: "Synthetic failure — the manual option did not meet the stated audit need; the fictional buyer chose the alternative.",
  },
];

const list = document.querySelector("#example-list");
const search = document.querySelector("#search");
const count = document.querySelector("#example-count");
const emptyState = document.querySelector("#empty-state");
let activeFilter = "all";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function fact(label, value) {
  return `<div class="fact"><strong>${label}</strong><span>${escapeHtml(value)}</span></div>`;
}

function renderExamples() {
  const query = search.value.trim().toLocaleLowerCase();
  const visible = examples.filter((example) => {
    const matchesOutcome = activeFilter === "all" || example.outcomeType === activeFilter;
    const searchable = [
      example.name,
      example.stage,
      example.stakeholder,
      example.objection,
      example.alternative,
      example.pricing,
      example.response,
      example.outcome,
    ].join(" ").toLocaleLowerCase();
    return matchesOutcome && searchable.includes(query);
  });

  list.innerHTML = visible.map((example) => `
    <article class="example-card">
      <div class="card-head">
        <div>
          <h3>${escapeHtml(example.name)}</h3>
          <span class="stage">SYNTHETIC · ${escapeHtml(example.stage)}</span>
        </div>
        <span class="sample-tag">FICTIONAL</span>
      </div>
      <p class="objection">
        <span class="objection-label">SYNTHETIC OBJECTION</span>
        ${escapeHtml(example.objection)}
      </p>
      <div class="outcome${example.outcomeType === "failure" ? " failure" : ""}">
        <span class="outcome-label">${example.outcomeType === "success" ? "SYNTHETIC SUCCESS" : "SYNTHETIC FAILURE"}</span>
        <span>${escapeHtml(example.outcome)}</span>
      </div>
      <details class="details">
        <summary>Browse response and deal context</summary>
        <div class="facts">
          ${fact("Synthetic response", example.response)}
          ${fact("Synthetic stakeholder", example.stakeholder)}
          ${fact("Synthetic alternative", example.alternative)}
          ${fact("Synthetic pricing", example.pricing)}
        </div>
      </details>
    </article>
  `).join("");

  count.textContent = `${visible.length} ${visible.length === 1 ? "example" : "examples"}`;
  emptyState.hidden = visible.length > 0;
}

document.querySelectorAll(".filter-button").forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll(".filter-button").forEach((filterButton) => {
      filterButton.setAttribute("aria-pressed", String(filterButton === button));
    });
    renderExamples();
  });
});

search.addEventListener("input", renderExamples);
renderExamples();
