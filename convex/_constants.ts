// Seeded once via `systemUsers:seedAutoDeployUser`. Used by the webhook
// handler in giltine/cc#182 as `requestedBy` for system-initiated
// `batchRuns` rows. Filled in via a follow-up commit on this PR after
// the seed is run on the deployed Convex instance.
// TODO: replace with the id returned by `systemUsers:seedAutoDeployUser`
const _AUTO_DEPLOY_USER_ID = "";

export function getAutoDeployUserId(): string {
  if (!_AUTO_DEPLOY_USER_ID) {
    throw new Error(
      "AUTO_DEPLOY_USER_ID is unset. Run `bunx convex run systemUsers:seedAutoDeployUser` and commit the returned id.",
    );
  }
  return _AUTO_DEPLOY_USER_ID;
}
