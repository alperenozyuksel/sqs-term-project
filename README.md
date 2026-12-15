# TestDesk — CENG413 term project

TestDesk helps software teams track requirements, sprints, and manual tests in a single project tree. In the library demo, for example, a student borrows a fourth book despite a three-book limit. The team can trace the failure to an acceptance criterion, see who reported it, and compare the result with the next attempt. The tester performs each step in the system under test and records the outcome in TestDesk. TestDesk calculates the test and requirement statuses and updates the sprint board.

[Live application](https://ceng413-210212032.okan-uni.atptech.services/) · [GitHub repository](https://github.com/alperenozyuksel/sqs-term-project) · [Course slides](https://github.com/mehmet-kahraman/okan-uni-ceng413/blob/main/Term%20Project/TermProject.pptx) · [AI usage log](docs/AI-KULLANIM-GUNLUGU.md)

**English interface.** Select **EN** on the sign-in page or in the workspace. Turkish is the default. Your language preference applies to the interface. Project names and user-entered content stay in their original language.

**Verification history.** The [language support update](https://github.com/alperenozyuksel/sqs-term-project/commit/d721e5b) passed [GitHub Actions](https://github.com/alperenozyuksel/sqs-term-project/actions/runs/49311585581) with 28 unit tests and 51 PostgreSQL integration checks. The earlier VibeHub release `20261212.5` ([commit 61e0865](https://github.com/alperenozyuksel/sqs-term-project/commit/61e0865)) passed [CI on December 12, 2026](https://github.com/alperenozyuksel/sqs-term-project/actions/runs/49002499872) with 25 unit tests and 51 integration checks.

## Review guide

The supporting documents are in Turkish.

| What to review                                                           | Document                                     |
| ------------------------------------------------------------------------ | -------------------------------------------- |
| The five feature groups and engineering requirements in the assignment   | [Scope and evidence](docs/KAPSAM.md)         |
| Test results, security scans, and live deployment checks                 | [Verification record](docs/DOGRULAMA.md)     |
| How a request travels from the browser to the database                   | [Code and architecture](docs/KODU-ANLAMA.md) |
| How AI contributed, what went wrong, and how the issues were fixed       | [AI usage log](docs/AI-KULLANIM-GUNLUGU.md)  |
| How to demonstrate a failed test and compare it with a successful retest | [Live demo walkthrough](docs/SUNUM.md)       |

## Access the live demo

[Sign in](https://ceng413-210212032.okan-uni.atptech.services/login) and select **Üniversite Kütüphane Otomasyon Sistemi · Demo** (University Library Automation System). Public registration closed when the first administrator account was created. Reviewers without an account can ask the project manager for a screen-sharing walkthrough. If individual access is needed, the workspace administrator can create an account and assign a project role. Keep passwords out of the repository.

At the time of import, the demo contained 9 epics, 22 requirements, 5 sprints, 61 test cases, 200 steps, 40 runs, and one PNG attachment. Of the 61 fictional library test cases, 32 had passed, 3 had failed, and 26 were pending. TestDesk’s own automated checks are listed in the verification history above.

## Run locally

Install Git, Node.js 24, and Docker Compose v2. Start Docker Desktop. The commands below use PowerShell. On Linux and macOS, use `npm` and `curl` in place of `npm.cmd` and `curl.exe`.

### 1. Prepare the repository and configuration

```powershell
git clone https://github.com/alperenozyuksel/sqs-term-project.git
Set-Location sqs-term-project
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

If you already have a checkout, open the project directory and skip the clone. Before the first run, set `POSTGRES_PASSWORD` in `.env` to a local password. If the PostgreSQL volume already exists, keep its current password. Never use a production `DATABASE_URL` for local tests.

### 2. Start PostgreSQL and Node.js

```powershell
npm.cmd ci
docker compose up -d --wait db
npm.cmd run db:init
npm.cmd start
```

Open the [local sign-in page](http://127.0.0.1:3000/login). If the database is empty, create the first administrator account. Leave `npm.cmd start` running and check both endpoints in a second PowerShell window.

```powershell
curl.exe -i http://127.0.0.1:3000/healthz
curl.exe -i http://127.0.0.1:3000/readyz
```

Both endpoints should return HTTP 200. If `/readyz` returns 503, check the database with `docker compose ps`, then verify the connection settings.

### 3. Run the application in Docker (optional)

Create the first account using the local Node.js process above. The Compose application runs in production mode, which disables first-time registration by default. Stop the Node.js process with Ctrl+C, then start the application container against the same local database.

```powershell
docker compose --profile app up -d --build --wait app
```

Use the same account on the [Docker sign-in page](http://127.0.0.1:3001/login). To stop the services, run `docker compose --profile app stop`. The database persists in the `postgres_data` volume. **Running `down -v` deletes that data.**

### Load sample data locally (optional)

Use a separate development database with a single active administrator. Run `node --env-file=.env scripts/library-demo.mjs` to create the sample project and four demo accounts. The local script creates 37 runs. The live import includes three additional runs and one screenshot.

The script writes a private password file to the local user’s `Documents` directory. Never share or commit this file. If a project with the same name already exists, the script skips it.

## Workflow

1. Create or select a project in the top bar. Group the project tree by sprint or epic. Select a card for details or a count above the tree to open the corresponding list.
2. In **Project and epics**, create an epic and set its priority.
3. In **Requirements**, select the parent epic and enter the description and acceptance criteria.
4. In **Test cases**, link a test to a requirement. Add the steps in order and specify the expected result for each one. You can reorder steps or copy a test case.
5. In **Sprints**, set the dates, select the requirements in scope, and set the status to **Active**.
6. Start a test run. Mark each step **Passed** or **Failed** and record the actual result.
7. Check the **Sprint board**. Other visible board windows check for changes about every two seconds.
8. Select **Finish run** to lock the record. A retest creates a separate run. In **History**, compare two completed runs of the same test.

## Test evidence

A QA analyst or administrator can attach up to three files per step while a run is open. TestDesk accepts PNG, JPEG, PDF, and UTF-8 TXT files up to 5 MiB each. Uploads start when you select a file.

The server checks the file name, type, size, and either the file signature or text encoding, depending on the format. These checks do not include antivirus scanning. Project members and administrators can download evidence from the run details. Completed runs no longer accept attachments.

## Status rules

- A single failed step fails the test. The test passes as soon as all steps pass.
- A requirement fails if any current test fails. It is verified when it has at least one test and all current tests pass. It remains pending if there are no tests or if results are incomplete and none have failed.
- For each test, TestDesk uses the latest run in the selected sprint that matches the current versions of both the test and the requirement. Changes to acceptance criteria or test steps require a retest.
- **Finish run** locks the record. An open run prevents the team from closing the sprint or removing the associated requirement from its scope.

## First sign-in and team access

1. On an empty local database, create the first administrator account with a name, email address, and a password of 12–128 characters.
2. Create a project. Open **Team** and select **Create user** to add a teammate. Use **Manage members and roles** to assign a role for this project.
3. Each user signs in with their own account and can hold different roles across projects. Removing a membership revokes access to that project. Deactivating an account also revokes its active sessions.

| Role                    | Permissions                                                                     |
| ----------------------- | ------------------------------------------------------------------------------- |
| Workspace administrator | Manages users and all projects.                                                 |
| Project manager (PM)    | Creates projects and manages epics, sprints, and memberships in their projects. |
| Business analyst (BA)   | Edits requirements and acceptance criteria in assigned projects.                |
| QA analyst (QA)         | Manages test cases, steps, runs, and evidence in assigned projects.             |

The server checks permissions on every write and identifies the tester from the signed-in session. TestDesk uses its own sign-in system. It does not support email invitations, password resets, single sign-on, or multi-factor authentication. Share initial passwords through a secure channel.

## Automated checks

With local PostgreSQL running, execute these commands from the project directory.

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run test:integration
npm.cmd run security
npm.cmd audit --audit-level=high
```

The integration script creates a temporary PostgreSQL schema with the prefix `sqs_test_` and drops it during cleanup. Ports 4313 and 4314 must be free by default. Set `TEST_PORT` to change the first port. The [CI workflow](.github/workflows/ci.yml) runs these checks and builds the Docker image.

## Configuration and deployment

| Setting                                                                               | Purpose                                                                                                                                 |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                        | VibeHub provides the connection URL through the linked PostgreSQL service. It takes precedence over the individual connection settings. |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Local database settings. Node.js uses `127.0.0.1` on the host and `db` on the Compose network.                                          |
| `HOST`, `PORT`                                                                        | The local Node.js process defaults to `127.0.0.1:3000`. The container uses `0.0.0.0:3000`.                                              |
| `DB_POOL_SIZE`                                                                        | Maximum database connections per process. Defaults to 5.                                                                                |
| `PUBLIC_ORIGIN`                                                                       | Public HTTPS URL without a trailing slash. It must match the origin of browser write requests.                                          |
| `SETUP_CODE_SHA256`                                                                   | SHA-256 digest of the first administrator setup code for a new production environment. Store it as a secret environment variable.       |

For a new production environment, configure the HTTPS origin and generate a cryptographically random 32-byte setup code. Hash the exact text you will enter in the setup form with SHA-256. Store the digest as 64 lowercase hexadecimal characters in `SETUP_CODE_SHA256`. Enter the original code in the form. Once the first account exists, the form closes and you can remove the digest. The live instance has already completed setup.

VibeHub builds the image from the [Dockerfile](Dockerfile) on `main`. Review the security scan results before deploying a successful build. After deployment, confirm that both [liveness](https://ceng413-210212032.okan-uni.atptech.services/healthz) and [database readiness](https://ceng413-210212032.okan-uni.atptech.services/readyz) return HTTP 200. The [verification record](docs/DOGRULAMA.md) documents production resource limits and release checks.

### Import the library demo

At startup, the [import module](library-import.mjs) looks for an optional file at `/config/library.json.gz`. Only mount a trusted package as a read-only sensitive file in VibeHub. Keep the package out of Git. The application runs without it.

The import runs only when there are no projects and the only user is an active administrator. A single PostgreSQL transaction saves the project, team members, roles, history, and PNG evidence while preserving the administrator account. Subsequent startups skip the import if a project exists. You can remove the file mount after verification. Rolling back the application version leaves the imported database records in place.

## Technical references

- [Parameterized PostgreSQL queries](https://node-postgres.com/features/queries) and [transactions](https://node-postgres.com/features/transactions)
- [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [Node.js Docker best practices](https://github.com/nodejs/docker-node/blob/main/docs/BestPractices.md)
