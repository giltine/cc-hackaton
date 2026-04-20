import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "reconcile pullRequests",
  { minutes: 10 },
  internal.pullRequests.backfillAll,
);

export default crons;
