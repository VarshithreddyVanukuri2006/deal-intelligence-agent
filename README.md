# Fieldnotes · Deal Intelligence Agent

A polished, local-first deal journal for capturing deal context and asking Hindsight to reflect over a configured memory bank. It uses only Python's standard library at runtime and binds to loopback by default.

## What it records

Each fieldnote can include a deal name, stage, stakeholder, objection, competitor or alternative, pricing, response, and outcome. Outcomes are optional: an unknown result stays blank and is displayed as **Not recorded**. The app does not infer a win, loss, or reason from incomplete notes.

## Setup

The local journal requires Python 3.10 or later and no extra packages. Hindsight retention and reflection require a separately running Hindsight API service with a configured LLM provider. See the [Hindsight Quick Start](https://hindsight.ai/oss/developer/api/quickstart) and configuration below.

1. Open a terminal in this folder.
2. Start the server with `python server.py`.
3. Open `http://127.0.0.1:8000` in your browser.
4. Stop the server with Ctrl+C.

The service binds only to `127.0.0.1`. `DEAL_INTEL_PORT` can select another local port. `DEAL_INTEL_HOST` is accepted only when set to `127.0.0.1`. Local deal data is written to `data/deals.json` on the first save. To choose another data-file location, set `DEAL_INTEL_DATA` to a path you control before starting the server.

## Hindsight configuration and API assumptions

Hindsight is optional. Without configuration, notes remain local; reflect and Hindsight retention are unavailable. Configure the following environment variables before starting the app:

- `HINDSIGHT_BASE_URL` — Hindsight API origin, for example `http://127.0.0.1:8888`.
- `HINDSIGHT_BANK_ID` — the existing bank identifier to use.
- `HINDSIGHT_API_KEY` — optional bearer token. Use HTTPS for a non-local Hindsight host when setting a key.

The adapter assumes the Hindsight API provides:

- `POST /v1/default/banks/{bank_id}/memories` with `{ "items": [{ "content": "..." }] }` for retain.
- `POST /v1/default/banks/{bank_id}/reflect` with `{ "query": "..." }` for reflect.

The retain request follows Hindsight's documented `items` envelope and sends only the note content; it does not add metadata fields whose support has not been confirmed. The bank path is URL-escaped. The app expects JSON responses, passes a retain response back without interpreting it, and displays a reflection's `text`, `response`, or `answer` property when present (otherwise it displays the JSON). Confirm endpoint paths, request fields, authentication, and response format against the Hindsight version you run; adapt `HindsightClient` in `server.py` if your version differs. This application does not create, provision, or migrate banks.

Retention is opt-in per save or update: check **Retain this note in my configured Hindsight bank** before saving. Only the displayed deal fields are sent. A retain error is shown even though the local save is preserved. The reflect button sends the question to the configured bank when explicitly submitted; reflections may incorporate other memories in that bank, not only records in this app.

## Privacy and limitations

- The local JSON file contains your deal notes in plaintext. Protect and back up that file as appropriate for your organization; deleting a note removes it from this app's local file, not from Hindsight.
- No deal fields are sent to Hindsight unless the per-save checkbox is selected. Reflect sends the submitted question to Hindsight. Review the configured Hindsight service's storage, access, retention, and processing policies before sharing sensitive business information.
- There is no authentication, encryption-at-rest, multi-user access control, cloud sync, or cross-device backup. This is a trusted single-user local tool, not a production or internet-facing service. Keep it bound to loopback and do not expose the port.
- Use a private browser profile/device as appropriate. Other local processes and people with access to the data file can read its contents.
- Hindsight API behavior can vary by version. Endpoint assumptions are listed above; errors are surfaced rather than silently treated as successful reflections.
- Reflection depends on what Hindsight has retained and on that service's retrieval/generation behavior. It is not proof of causation, a forecast, or a substitute for checking source notes.

## Synthetic demo

Select **Try synthetic demo** in the top bar. The banner and every demo card label the examples as synthetic; all names, roles, objections, responses, pricing context, and outcomes are fictional. The examples include both synthetic successes and failures so you can explore how concrete responses and deal context might inform questions such as “What worked?” These are illustrative scenarios, not real customer history or evidence of product performance.

Demo mode is browser-only and uses separate in-memory sample records. It does not save or edit local deals, send data to Hindsight, or return a simulated reflection; the reflection prompt is disabled with an explanation. Exit demo mode to return to your local workspace and, if configured, submit a real question to Hindsight. Live mode behavior is unchanged.

## Public static showcase

The separate [`public-demo/`](./public-demo/) folder is a static-only showcase using the same four fictional deal scenarios. Open `public-demo/index.html` directly in a browser, or configure a static host to serve **that folder as its document root**. It needs no Python server, build step, API, credentials, or Hindsight configuration. Its local search and outcome filters run in the browser.

The showcase has no API calls, external assets, or live AI reflection. The sample names, deal context, responses, and outcomes are synthetic illustrations, not real memory or evidence. Keep it separate from the private loopback app: do not point the static host at the project root, include local deal data, or add a Hindsight key to the showcase.

To verify manually, open the static page and use search plus the success/failure filters; the displayed examples should update without a server-side component. In browser developer tools, the Network panel should show no API or external asset requests from the page. A static host will still serve the page files themselves.

## Tests

Run the standard-library tests with `python -m unittest discover -s tests`. Hindsight calls are mocked with fake responses; the tests do not contact a Hindsight service or require credentials.
