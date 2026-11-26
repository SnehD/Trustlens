/**
 * Bitbucket adapter: INTENTIONALLY NOT CONNECTED.
 *
 * `requestBitbucket` exists in @forge/api (8.5.1) and the docs say it calls the Bitbucket Cloud REST API
 * (https://developer.atlassian.com/platform/forge/apis-reference/fetch-api-product.requestbitbucket/),
 * but the docs address apps installed in a Bitbucket WORKSPACE (route needs a workspaceId and `asUser`
 * is limited to UI Kit modules). TrustLens is installed on a Jira site, so a workspace id is not
 * available and no verified path exists. Rather than guess, this adapter reports "not-configured" and
 * pull request links come only from Jira remote links (see adapters/jira). No Bitbucket call is made.
 */
export type BitbucketCapability = "not-configured";

export function bitbucketCapability(): BitbucketCapability {
  return "not-configured";
}
