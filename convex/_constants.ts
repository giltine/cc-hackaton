// Seeded once via `systemUsers:seedAutoDeployUser`. Used by the webhook
// handler in giltine/cc#182 as `requestedBy` for system-initiated
// `batchRuns` rows. Filled in via a follow-up commit on this PR after
// the seed is run on the deployed Convex instance.
// TODO: replace with the id returned by `systemUsers:seedAutoDeployUser`
export const AUTO_DEPLOY_USER_ID: string = "";
