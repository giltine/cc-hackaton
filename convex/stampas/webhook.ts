/**
 * Contentless "kick" webhook fired after every batchRuns pending insert or
 * transition-to-pending. Cuts enqueue-to-dispatch latency from each worker's
 * 3–30s poll interval to sub-second. See docs/stampas-http-api.md Section 7.
 *
 * Fans out to every URL in `WEBHOOK_URLS` (comma-separated) in parallel via
 * `Promise.allSettled` so one slow or down worker never stalls the others.
 * All workers share `STAMPAS_API_SECRET` as the `X-CC-Secret` header.
 *
 * Errors and non-2xx statuses are swallowed: each worker's poll loop is the
 * safety net, and a failed kick must not fail the enqueue mutation that
 * scheduled it.
 */

import { v } from "convex/values";
import { internalAction } from "../_generated/server";
import { STAMPAS_SECRET_HEADER } from "./auth";

let disabledLogged = false;

export const kick = internalAction({
  args: {},
  returns: v.null(),
  handler: async () => {
    const urls = (process.env.WEBHOOK_URLS ?? "")
      .split(",")
      .map((u) => u.trim())
      .filter((u) => u.length > 0);
    const secret = process.env.STAMPAS_API_SECRET;
    if (urls.length === 0 || !secret) {
      if (!disabledLogged) {
        const missing = urls.length === 0 ? "WEBHOOK_URLS" : "STAMPAS_API_SECRET";
        console.info(`stampas webhook disabled: ${missing} unset`);
        disabledLogged = true;
      }
      return null;
    }

    await Promise.allSettled(
      urls.map((url) =>
        fetch(url, {
          method: "POST",
          headers: { [STAMPAS_SECRET_HEADER]: secret },
          signal: AbortSignal.timeout(5000),
        }).catch((err) => console.warn("stampas webhook failed:", url, err)),
      ),
    );
    return null;
  },
});
