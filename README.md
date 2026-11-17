# MineGuard compliance monitor

An early demonstration of coal-mine evidence monitoring with four example ventilation checks. Rules reference the Indian Coal Mines Regulations, 2017, regulation 153. The application is a decision-support prototype: rules are incomplete, site-specific exceptions are not represented, and results require a qualified human reviewer.

## What works

- Sign-in with server-side password verification, signed session cookies, and admin, inspector, reviewer, and viewer roles.
- Record a measurement with its source, metric, scope, units, and observation time. Matching rules are evaluated and findings are stored in Postgres.
- Review findings with a reason; decisions and evidence events are written to an audit table.
- Ask Groq about stored rules and recent findings. The app checks cited IDs and a limited set of status conflicts; this is not a guarantee that all claims are correct.
- Chat commands: `/record CMR-153-O2 18.5 | Example shift inspection` and `/open review`.
- Administrators can create accounts. Each user can change their own password.

## What is not integrated

No external inspection or sensor API, scheduled job, alert delivery, document ingestion, or full regulatory corpus is connected. The three named functions are application workflows rather than independent autonomous services. Rule retrieval uses the small stored rule set, not semantic search over uploaded documents. The data entry form and chat command are the current inputs. This prototype needs further security review, monitoring, rule validation, and production hardening before operational use.

## Deployment configuration

Vercel needs `DATABASE_URL`, `SESSION_SECRET`, and `GROQ_API_KEY` as server-side environment variables. Use PostgreSQL and initialize the schema in `schema.sql`; seed reviewed rules before use. Never commit actual secrets. `npm test` exercises the rule evaluator.

The example source is [DGMS Coal Mines Regulations, 2017](https://www.dgms.gov.in/writereaddata/UploadFile/CoalMinesRegulation2017.pdf). The rule set does not cover all provisions or approved variations and must not be treated as a certification.
