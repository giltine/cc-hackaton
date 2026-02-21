import { cronJobs } from "convex/server";
import { api } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "pull daemon health status",
  { minutes: 10 },
  api.serviceHealth.pullDaemonStatus,
);

export default crons;
