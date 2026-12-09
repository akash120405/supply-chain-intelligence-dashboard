# COAL-MINE GOVERNANCE AND COMPLIANCE MONITORING AGENT

An early demonstration of coal-mine evidence monitoring with four example ventilation checks. Rules reference the Indian Coal Mines Regulations, 2017, regulation 153. The application is a decision-support prototype: rules are incomplete, site-specific exceptions are not represented, and results require a qualified human reviewer.

The current interface now brings the richer MineGuard workflow into the deployable app: a command centre, mine portfolio, compliance analytics, inspection intake, violations, CAPA actions, live telemetry, AI risk studio, OCR digitizer, source-linked rules, audit history, team access, and the MineGuard agent. These modules are adapted from the public MineGuard reference architecture while keeping this deployment's existing server-side session, Postgres, evaluator, retrieval, and citation-checking services.
## AI agents used 
Compliance Monitor Agent: ontinuously monitors operational evidence against coal-mine governance requirements
Evidence Analyst Agent: Retrieves source-linked regulatory rules and persistent compliance history, evaluates evidence, and grounds responses while guarding against hallucinations.
Escalation Agent :Routes out-of-range observations and uncertain or high-risk cases into human-approval queues, CAPA/violation workflows, and audit trails.

## What works

- Sign-in with server-side password verification, signed session cookies, and admin, inspector, reviewer, and viewer roles.
- Record a measurement with its source, metric, scope, units, and observation time. Matching rules are evaluated and findings are stored in Postgres.
- Receive up to 25 readings per request through the protected inspection intake API. The demo feed uses the same endpoint and labels its records `DEMO`.
- Import an inspection CSV with `ruleId,value,observedAt,source,externalId` columns. The import uses the same validated intake API and creates persistent findings.
- Create an in-app escalation event as soon as an observation falls outside an example condition. Open escalations appear in their own view.
- Review findings with a reason; decisions and evidence events are written to an audit table.
- Retrieve short, source-linked rule document passages for each question, then ask Groq to answer from those passages and stored findings. The app checks cited IDs and a limited set of status conflicts; this is not a guarantee that all claims are correct.
- Administrators can add source-linked rule passages in the Rules library. These are persisted and become retrievable by the assistant without a new deployment.
- View database-backed telemetry counts for evidence, escalations, pending decisions, and AI answers withheld by the citation check.
- Chat commands: `/record CMR-153-O2 18.5 | Example shift inspection` and `/open review`.
- Administrators can create accounts. Each user can change their own password.
- The agent can create and update mine records, list stored mines, open a finding by ID or position, answer the human-review queue, create CAPA/violation actions, and record all agent mutations in the audit history.
- The analytics view exports evaluated findings as CSV; the risk studio provides transparent factor-by-factor scoring and a human-review warning.
- Ask MineGuard also supports ordinary general-knowledge questions (for example, “What is AI?” or “Who is the Prime Minister of India?”) through the configured server-side model, while clearly separating general answers from compliance-record answers.
- The interface includes a persistent light/black theme switch and an expanded illustrative portfolio with 15 mines, 12 priority sections, and 12 CAPA actions.

## Inspection intake API

Set `INGEST_TOKEN` as a server-side secret. A source system can send an authenticated request to `POST /api/index?action=ingest` with `Authorization: Bearer <INGEST_TOKEN>` and JSON like:

```json
{
  "sourceSystem": "shift-inspection-system",
  "observations": [
    {
      "ruleId": "CMR-153-O2",
      "value": 18.6,
      "observedAt": "2026-11-17T12:00:00Z",
      "source": "North workplace, shift A",
      "externalId": "inspection-123"
    }
  ]
}
```

1. Compliance Monitor Agent
Monitoring and evaluation
Its job is to check inspection readings against predefined compliance rules.
Tool / Function
Purpose
evaluateEvidence()
Checks inspection readings against rule thresholds
recordBatch()
Processes one or multiple inspection readings
PostgreSQL (pg)
Retrieves rules and stores inspection data
Node.js crypto
Generates unique IDs for records
CSV / API intake
Receives inspection data
Example: An inspector submits an oxygen reading. The evaluator compares it with the matching rule and creates a finding.
Main file: lib/evaluator.mjs

2. Evidence Analyst Agent
Research and analysis
Its job is to retrieve relevant regulatory information and provide evidence-based explanations.
Tool / Function
Purpose
retrieveDocuments()
Searches relevant regulatory documents
checkCitations()
Checks whether cited document and finding IDs are valid
Groq API
Generates AI-based explanations
Gemini API
Alternative AI provider
PostgreSQL (pg)
Retrieves findings and compliance records
JavaScript fetch()
Connects to AI APIs

Example: When a violation is identified, the analyst retrieves relevant Coal Mines Regulations information and uses an LLM to explain the finding.

Main file: lib/rag.mjs

Note: The RAG implementation uses keyword-based document retrieval, not a vector database or embedding model.

3. Escalation Agent
Action management
Its job is to help users manage violations, corrective actions and review workflows.
Tool / Function
Purpose
isActionCreation()
Detects requests to create compliance actions
parseAction()
Extracts action details from user messages
PostgreSQL (pg)
Stores CAPA actions and findings
Audit logging
Records action creation and review events
Human review workflow
Supports approval or rejection of findings

The response contains accepted evidence and finding IDs. The batch is validated and saved in one transaction; an invalid reading rejects the whole batch. `externalId` is recorded for traceability but does not currently prevent duplicate submissions. Never put the token in browser code or GitHub.

## Scope and limitations

No real mine inspection system is connected because no source endpoint or credentials were supplied. Users can import CSV records or connect a source system to the intake API. Escalations appear in the application and audit log; no email or SMS delivery is configured. Rule-document retrieval starts with six curated paraphrases from the official PDF and includes administrator-added passages; it is not a complete regulatory corpus or PDF extraction pipeline. The risk studio is a transparent decision-support score, not a certified prediction model. This prototype needs further security review, monitoring, rule validation, and production hardening before operational use.

## Deployment configuration

Vercel needs `DATABASE_URL`, `SESSION_SECRET`, `GROQ_API_KEY`, and `INGEST_TOKEN` as server-side environment variables. Use PostgreSQL and initialize the schema in `schema.sql`; validate and seed site-specific rules before operational use. Never commit actual secrets. `node --test lib/*.test.mjs` exercises the rule evaluator, document retrieval, and citation checks.

The example source is [DGMS Coal Mines Regulations, 2017](https://www.dgms.gov.in/writereaddata/UploadFile/CoalMinesRegulation2017.pdf). The rule set does not cover all provisions or approved variations and must not be treated as a certification.

                  MineGuard
                      │
                      ▼
              Mine Inspection Data
           (Inspector / CSV / API)
                      │
                      ▼
               Data Validation
          (recordBatch + PostgreSQL)
                      │
                      ▼
             Compliance Evaluator
             (evaluateEvidence)
                      │
                      ▼
               Finding Generated
                      │
                      ▼
             Compliance Monitor
                      │
                      ▼
              Violation Detected?
                      │
                ┌─────┴─────┐
                ▼           ▼
              YES           NO
                │           │
                ▼           ▼
         Evidence Analyst  Store Finding
                │           │
                ▼           ▼
          RAG Retrieval   Compliance
       (retrieveDocuments) Recorded
                │
                ▼
           LLM Analysis
        (Groq / Gemini API)
                │
                ▼
         Citation Validation
         (checkCitations)
                │
                ▼
         Escalation Handling
                │
          ┌─────┴──────┐
          ▼            ▼
      Create CAPA   Human Review
          │            │
          ▼            ▼
      Audit Log    Approve / Reject
          │            │
          └─────┬──────┘
                ▼
          PostgreSQL
                │
                ▼
          Final Response
                │
                ▼
         MineGuard Dashboard
