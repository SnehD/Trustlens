# Sample Jira project: import it and see three real statuses

Created by Sneha Dalvi. This gives you a small project in **your own** Jira Cloud site so TrustLens can show a BLOCKED, a READY and a REVIEW REQUIRED release from real Jira data.

**Notes**
- The 20 issues are sample content written by the creator of TrustLens. They are fictional. They are not customer data.
- They are real Jira issues once you import them, and TrustLens reads them from Jira. The test, security and approval facts are **inferred from labels and links** (see [JIRA_CONVENTIONS.md](JIRA_CONVENTIONS.md)).
- The expected results below were **confirmed on a real Jira Cloud site on 18 Dec 2026** (and also match the automated test in `tests/integration/sample-project.test.ts`). Atlassian screens change; if a label differs from the steps below, look for the nearest match. Jira may call projects "spaces", and the new importer only creates new spaces, so choose "Switch to the old experience" to import into the existing PAY project.

## What you need

- A Jira Cloud site where you are a **site admin**, with **Confluence** on the same site (for the rollback pages).
- TrustLens installed on that site (see [SETUP.md](SETUP.md)). The Forge variable `TRUSTLENS_DEMO` must **not** be `true`, otherwise you will see demo data.

## 1. Create the project

1. Jira, then **Projects**, then **Create project**, then **Software**, then **Scrum** or **Kanban**.
2. Choose a **company-managed** project (recommended: it supports Fix versions, components and the CSV importer fully).
3. Name: **`payment-service`**. Key: **`PAY`**.

## 2. Add the `Test` issue type

The CSV has two issues of type `Test`.

1. Open the project, then **Project settings**, then **Issue types**.
2. Add an issue type named exactly **`Test`** (any icon).
3. Make sure the workflow has the statuses **To Do**, **In Progress** and **Done**.

(Alternative: delete the two rows with type `Test` from the CSV. The sample still works, because tests can also be recorded with the label `tested`.)

## 3. Import the CSV

File: [`sample-project-issues.csv`](sample-project-issues.csv).

1. Jira **Settings** (gear), then **System**, then **External system import**, then **CSV**.
2. Choose the CSV file, then **Next**.
3. Configure: import into the **existing project `PAY`**. Keep the delimiter as comma.
4. Field mapping:

   | CSV column | Jira field | Tick "Map field value"? |
   |---|---|---|
   | Summary | Summary | no |
   | Issue Type | Issue Type | yes |
   | Priority | Priority | yes |
   | Status | Status | yes |
   | Fix Version/s | Fix Version/s | yes (this creates the three versions) |
   | Component/s | Component/s | yes |
   | Labels (appears three times) | Labels, all three columns | no |
   | Description | Description | no |

5. Value mapping: map `To Do`, `In Progress`, `Done` to the matching statuses; map the issue types to Story, Bug, Task and Test; confirm the priorities.
6. Run the import and open the result.

## 4. Check the three releases exist

Open **PAY**, then **Releases**. You should see **2026.42**, **2026.41** and **2026.40**, all **unreleased** (TrustLens only lists unreleased versions). If a version is missing, create it with that exact name and set it as the Fix version on the right issues (the CSV column "Fix Version/s" says which).

## 5. Create the two Confluence rollback pages

In any Confluence space on the same site:

| Page title | Labels | Purpose |
|---|---|---|
| `Rollback runbook 2026.41` | `rollback`, `rollback-verified` | READY release: rollback exists and was rehearsed |
| `Rollback runbook 2026.40` | `rollback` | REVIEW REQUIRED release: rollback exists but is not marked verified |

Do **not** create a page for 2026.42. That absence is what makes the release BLOCKED.

Give each page a few lines of sample steps (for example "1. Stop the deploy. 2. Redeploy the previous image. 3. Check the payment health endpoint."). Do **not** put `payment-service` in the titles, because the title match also uses the project name and the page would then count for every release.

To add a label in Confluence: open the page, then the **Labels** (tag) control or the **...** menu, then **Add label**. Confluence search can take a few minutes to index new pages and labels.

## 6. Open TrustLens

Jira, then **Apps**, then **TrustLens**. You should see three releases. Expected, from the mocked run (your numbers should match if the import mapped as above):

| Release | Status | Risk score | Why |
|---|---|---|---|
| 2026.42 | **BLOCKED** | 75 (High), 13 findings | Open critical security issue (PAY-7), untested High/Highest work, no linked pull requests, security review not done, no release manager approval, no rollback page |
| 2026.41 | **READY** | 0 (Low), no findings | Config-only changes marked `no-code-change`, High priority work labelled `tested`, security issue Done, both approvals Done, verified rollback page. The screen shows "1 verified, plus 7 inferred from Jira labels and links" |
| 2026.40 | **REVIEW REQUIRED** | 18 (Low), 3 medium findings | Two stories with no linked pull request, rollback page exists but is not verified |

If a result differs, open the release and read the findings: they say exactly which issue or page they are about. The usual causes are an unmapped label, a missing Fix version, or Confluence search not yet indexed.

## 7. Things to try

- In 2026.42, set PAY-7 to Done and add a `tested` label to the High and Highest issues. Reload TrustLens. The score drops because the Jira data changed.
- Create a Jira remote link (a web link) on an issue pointing at a real pull request URL from your own repository. The R1 finding for that issue disappears. Do not invent pull request numbers.
- Use **Remediation** to create a Jira issue for a finding. It asks for confirmation and will not create a duplicate.

## 8. Freshness warning

Approval issues and the rollback page count as stale after **14 days** without an update (rule R10, low). A READY release then drops to REVIEW REQUIRED. Edit the page or issue to refresh it, or raise the threshold in TrustLens Settings. Do this check before recording a demo or submitting.

## 9. Clean up

Delete the `PAY` project and the two Confluence pages when you are done. Remediation issues created by TrustLens carry the label `trustlens`.
