# TrustLens privacy policy

Effective 18 December 2026. TrustLens is an independent Atlassian Forge app created by Sneha Dalvi.

## What TrustLens reads

When a signed-in user opens TrustLens inside Jira, the app reads, with that user's own permissions:

- Jira release (version) and issue metadata for the project: issue keys, summaries, types, priorities, statuses, labels, components, fix versions and links.
- Confluence page titles and labels (not page bodies), to find rollback documentation.

## What TrustLens stores

- TrustLens does **not** copy or store this data in any system outside Atlassian. It has no database and no server of its own.
- When a user confirms the creation of a remediation issue, the app writes that Jira issue and an audit record (an issue property) inside the user's own Jira site.
- Nothing is cached for longer than 24 hours outside the user's Atlassian site.

## What TrustLens sends elsewhere

- The app declares no external network egress and makes no calls to third-party services.
- No data is sold, shared, or used for advertising or analytics.
- Scoring and readiness are computed by deterministic rules in the app. No language model is used to decide anything. The optional Release Detective phrasing feature, if a site enables it, uses an Atlassian-hosted model through Forge, so the data stays within Atlassian's platform.

## Personal data

TrustLens does not store personal data. Jira user references that appear in Jira data are used only to show the page the user asked for.

## Your choices

Uninstall the app from your Atlassian site at any time. Data created by the app inside your site (remediation issues and audit properties) stays in your site until you delete it.

## Contact

Questions: open an issue at https://github.com/SnehD/Trustlens/issues
