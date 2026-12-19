const form = document.querySelector("#deal-form");
const formMessage = document.querySelector("#form-message");
const dealList = document.querySelector("#deal-list");
const demoToggle = document.querySelector("#demo-toggle");
const shareCheckbox = document.querySelector("#share-hindsight");
const reflectForm = document.querySelector("#reflect-form");
const reflectResult = document.querySelector("#reflect-result");
const reflectHint = document.querySelector("#reflect-title").closest(".panel").querySelector(".panel-hint");
const formFields = ["deal_name", "stage", "stakeholder", "objection", "competitor", "pricing", "response", "outcome"];
const liveReflectHint = reflectHint.textContent;
const liveReflectPlaceholder = document.querySelector("#reflect-question").placeholder;

let demoMode = false;
let demoDeals = [];
let localDeals = [];
let hindsightConfigured = false;

const syntheticRecords = [
  {
    id: "demo-01",
    deal_name: "Fictional Cedar Labs — security review",
    stage: "Evaluation",
    stakeholder: "Synthetic role: security lead",
    objection: "Synthetic: approval requires SSO, documented data residency, and a completed security review.",
    competitor: "Synthetic alternative: keep the current vendor",
    pricing: "Synthetic: pilot scope discussed; no amount recorded",
    response: "Synthetic: shared the security packet, mapped SSO and residency controls, and proposed a sandbox using no production data.",
    outcome: "SYNTHETIC SUCCESS — security approved the limited sandbox; the fictional deal advanced to pilot review.",
  },
  {
    id: "demo-02",
    deal_name: "Fictional Mariner Health — annual plan",
    stage: "Negotiation",
    stakeholder: "Synthetic role: finance partner",
    objection: "Synthetic: the annual commitment is above the remaining Q4 budget.",
    competitor: "Synthetic alternative: defer the purchase",
    pricing: "Synthetic: annual plan; no amount recorded",
    response: "Synthetic: offered a phased start, but did not change the buyer's budget timing.",
    outcome: "SYNTHETIC FAILURE — no purchase before the budget freeze; the fictional buyer deferred to the next cycle.",
  },
  {
    id: "demo-03",
    deal_name: "Fictional Brightpath — analytics pilot",
    stage: "Proposal",
    stakeholder: "Synthetic role: revenue operations lead",
    objection: "Synthetic: seasonal seat counts make per-seat pricing hard to forecast.",
    competitor: "Synthetic alternative: an internal spreadsheet",
    pricing: "Synthetic: fixed base plus a capped seasonal seat band; no amount recorded",
    response: "Synthetic: modeled a low and peak season using the buyer's own seat ranges, then documented the cap.",
    outcome: "SYNTHETIC SUCCESS — the buyer agreed to evaluate the capped structure in a pilot.",
  },
  {
    id: "demo-04",
    deal_name: "Fictional Tern Systems — workflow rollout",
    stage: "Evaluation",
    stakeholder: "Synthetic role: IT program manager",
    objection: "Synthetic: the rollout requires an on-premises export format not supported by the product.",
    competitor: "Synthetic alternative: a fictional competitor with the required export",
    pricing: "Synthetic: not discussed",
    response: "Synthetic: acknowledged the gap, explained a manual export option, and checked whether it met the audit requirement.",
    outcome: "SYNTHETIC FAILURE — the manual option did not meet the stated audit need; the fictional buyer chose the alternative.",
  },
];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Unexpected server response (${response.status}).`);
  }
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status}).`);
  return payload;
}

function getVisibleDeals() {
  return demoMode ? demoDeals : localDeals;
}

function fieldMarkup(label, value, missing = false) {
  const text = value || (missing ? "Not recorded" : "");
  if (!text) return "";
  return `<div class="deal-fact"><strong>${label}</strong><span${missing && !value ? ' class="outcome-missing"' : ""}>${escapeHtml(text)}</span></div>`;
}

function renderDeals() {
  const deals = getVisibleDeals();
  document.querySelector("#deal-count").textContent = String(deals.length);
  if (!deals.length) {
    dealList.innerHTML = '<div class="empty-state"><strong>No fieldnotes yet.</strong>Capture the context behind a conversation to make future reflection more useful.</div>';
    return;
  }
  dealList.innerHTML = deals.map((deal) => `
    <article class="deal-card">
      <div class="deal-card-head">
        <div>
          <h3>${escapeHtml(deal.deal_name)}${demoMode ? '<span class="demo-record-label">SYNTHETIC SAMPLE</span>' : ""}</h3>
          <span class="deal-stage">${escapeHtml(deal.stage || "Stage not set")}</span>
        </div>
        ${demoMode ? "" : `<div class="card-actions">
          <button type="button" data-edit="${escapeHtml(deal.id)}" aria-label="Edit ${escapeHtml(deal.deal_name)}">Edit</button>
          <button class="delete-button" type="button" data-delete="${escapeHtml(deal.id)}" aria-label="Delete ${escapeHtml(deal.deal_name)}">Delete</button>
        </div>`}
      </div>
      <div class="deal-facts">
        ${fieldMarkup("Stakeholder", deal.stakeholder)}
        ${fieldMarkup("Objection", deal.objection)}
        ${fieldMarkup("Alternative", deal.competitor)}
        ${fieldMarkup("Pricing", deal.pricing)}
        ${fieldMarkup("Response", deal.response)}
        ${fieldMarkup("Outcome", deal.outcome, true)}
      </div>
    </article>
  `).join("");
}

function setDemoMode(enabled) {
  demoMode = enabled;
  demoToggle.setAttribute("aria-pressed", String(enabled));
  demoToggle.textContent = enabled ? "Exit synthetic demo" : "Try synthetic demo";
  document.querySelector("#demo-banner").hidden = !enabled;
  form.querySelectorAll("input:not([type=hidden]), select, textarea, button[type=submit]").forEach((element) => {
    element.disabled = enabled;
  });
  document.querySelector("#new-deal").disabled = enabled;
  shareCheckbox.checked = false;
  shareCheckbox.disabled = enabled || !hindsightConfigured;
  document.querySelector("#reflect-question").disabled = enabled || !hindsightConfigured;
  document.querySelector("#reflect-button").disabled = enabled || !hindsightConfigured;
  reflectHint.textContent = enabled
    ? "Synthetic examples only. Reflection is disabled in demo mode; no Hindsight response is generated."
    : liveReflectHint;
  document.querySelector("#reflect-question").placeholder = enabled
    ? "Exit demo mode to ask your configured Hindsight bank"
    : hindsightConfigured
      ? liveReflectPlaceholder
      : "Configure Hindsight to reflect across your bank";
  if (enabled) {
    demoDeals = structuredClone(syntheticRecords);
  }
  renderDeals();
}

function resetForm() {
  form.reset();
  document.querySelector("#deal-id").value = "";
  document.querySelector("#form-title").textContent = "Record a deal";
  document.querySelector("#save-deal").querySelector("span").textContent = "Save fieldnote";
  document.querySelector("#cancel-edit").hidden = true;
  formMessage.textContent = "";
  formMessage.classList.remove("error");
  shareCheckbox.disabled = !hindsightConfigured;
  document.querySelector("#deal-name").focus();
}

async function loadDeals() {
  const data = await request("/api/deals");
  localDeals = data.deals;
  renderDeals();
}

async function initialize() {
  try {
    const status = await request("/api/status");
    hindsightConfigured = status.hindsight_configured;
    document.querySelector("#hindsight-status").textContent = hindsightConfigured
      ? "Hindsight ready"
      : "Hindsight not configured";
    document.querySelector(".status-dot").classList.toggle("ready", hindsightConfigured);
    shareCheckbox.disabled = !hindsightConfigured;
    document.querySelector("#reflect-button").disabled = !hindsightConfigured;
    document.querySelector("#reflect-question").disabled = !hindsightConfigured;
    if (!hindsightConfigured && !demoMode) {
      document.querySelector("#reflect-question").placeholder = "Configure Hindsight to reflect across your bank";
    }
    await loadDeals();
  } catch (error) {
    document.querySelector("#hindsight-status").textContent = "Local server unavailable";
    dealList.innerHTML = `<div class="empty-state"><strong>Could not load your workspace.</strong>${escapeHtml(error.message)}</div>`;
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (demoMode) return;
  const deal = Object.fromEntries(formFields.map((field) => [
    field,
    form.elements.namedItem(field).value.trim(),
  ]));
  const id = document.querySelector("#deal-id").value;
  const headers = shareCheckbox.checked ? { "X-Share-With-Hindsight": "true" } : {};
  const saveButton = document.querySelector("#save-deal");
  saveButton.disabled = true;
  formMessage.classList.remove("error");
  formMessage.textContent = "Saving locally…";
  try {
    const result = await request(id ? `/api/deals/${encodeURIComponent(id)}` : "/api/deals", {
      method: id ? "PUT" : "POST",
      headers,
      body: JSON.stringify(deal),
    });
    formMessage.textContent = result.hindsight_warning
      ? `Saved locally. Hindsight retain failed: ${result.hindsight_warning}`
      : shareCheckbox.checked ? "Saved locally and retained in Hindsight." : "Saved on this device.";
    if (result.hindsight_warning) formMessage.classList.add("error");
    await loadDeals();
    resetForm();
    formMessage.textContent = result.hindsight_warning
      ? `Saved locally. Hindsight retain failed: ${result.hindsight_warning}`
      : shareCheckbox.checked ? "Saved locally and retained in Hindsight." : "Saved on this device.";
    if (result.hindsight_warning) formMessage.classList.add("error");
  } catch (error) {
    formMessage.textContent = error.message;
    formMessage.classList.add("error");
  } finally {
    saveButton.disabled = false;
  }
});

dealList.addEventListener("click", async (event) => {
  const editId = event.target.closest("[data-edit]")?.dataset.edit;
  const deleteId = event.target.closest("[data-delete]")?.dataset.delete;
  if (editId) {
    const deal = localDeals.find((item) => item.id === editId);
    if (!deal) return;
    document.querySelector("#deal-id").value = deal.id;
    formFields.forEach((field) => { form.elements.namedItem(field).value = deal[field] || ""; });
    document.querySelector("#form-title").textContent = "Edit fieldnote";
    document.querySelector("#save-deal").querySelector("span").textContent = "Update fieldnote";
    document.querySelector("#cancel-edit").hidden = false;
    document.querySelector("#deal-name").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (deleteId) {
    const deal = localDeals.find((item) => item.id === deleteId);
    if (!deal || !window.confirm(`Delete "${deal.deal_name}" from this device?`)) return;
    try {
      await request(`/api/deals/${encodeURIComponent(deleteId)}`, { method: "DELETE" });
      await loadDeals();
      formMessage.textContent = "Fieldnote deleted from this device.";
      formMessage.classList.remove("error");
    } catch (error) {
      formMessage.textContent = error.message;
      formMessage.classList.add("error");
    }
  }
});

reflectForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (demoMode || !hindsightConfigured) return;
  const button = document.querySelector("#reflect-button");
  const question = document.querySelector("#reflect-question").value.trim();
  if (!question) return;
  button.disabled = true;
  reflectResult.hidden = false;
  reflectResult.classList.remove("error");
  reflectResult.textContent = "Reflecting over the configured Hindsight bank…";
  try {
    const data = await request("/api/reflect", { method: "POST", body: JSON.stringify({ question }) });
    reflectResult.textContent = formatReflection(data.result);
  } catch (error) {
    reflectResult.classList.add("error");
    reflectResult.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

function formatReflection(result) {
  if (typeof result === "string") return result;
  if (result && typeof result === "object") {
    return result.text || result.response || result.answer || JSON.stringify(result, null, 2);
  }
  return String(result ?? "Hindsight returned an empty reflection.");
}

demoToggle.addEventListener("click", () => setDemoMode(!demoMode));
document.querySelector("#new-deal").addEventListener("click", resetForm);
document.querySelector("#cancel-edit").addEventListener("click", resetForm);
initialize();
