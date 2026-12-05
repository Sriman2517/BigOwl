# Batch 2 local gateway API

Base URL: `http://127.0.0.1:48183`. The process binds loopback only. Requests require `Authorization: Bearer <64-character pairing token>` and exact Host `127.0.0.1:48183`. A supplied Origin must match the configured `chrome-extension://<id>`; privileged Chrome extension fetches can omit Origin. JSON bodies are limited to 96 KiB. The gateway does not log request or response bodies.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/health` | none | `{status:"ready",version:1}` |
| GET | `/v1/providers` | none | `{configured:boolean}`; no provider call |
| PUT | `/v1/providers/gemini/credentials` | `{key:string}` | `{configured:true}`; key never returned |
| DELETE | `/v1/providers/gemini/credentials` | none | `{configured:false}` |
| POST | `/v1/providers/gemini/validate` | none | `{models:string[]}` from Gemini model list; no generation |
| POST | `/v1/analysis` | `{request:AnalysisRequest}` | `{review:AIResponse,inputTokens?,outputTokens?}` |

Error responses use `{code,message}` with relevant HTTP status. Codes include `forbidden`, `unauthorized`, `invalid_request`, `invalid_key`, `invalid_credentials`, `model_unavailable`, `rate_limited`, `network`, `timeout`, `bad_schema`, `provider_unavailable` and `gateway_error`. The route set is deliberately fixed; there is no generic fetch proxy. All review content is validated again in the extension before rendering. A failed request returns no substitute review. Cancellation of an upstream request and durable job state are deferred to Batch 3.
