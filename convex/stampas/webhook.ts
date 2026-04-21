/**
 * Contentless "kick" webhook fired after every batchRuns pending insert or
 * transition-to-pending. Cuts enqueue-to-dispatch latency from stampas's
 * 3–30s poll interval to sub-second. See docs/stampas-http-api.md Section 7.
 *
 * Errors and non-2xx statuses are swallowed: stampas's poll loop is the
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
    const url = process.env.STAMPAS_WEBHOOK_URL;
    const secret = process.env.STAMPAS_API_SECRET;
    if (!url || !secret) {
      if (!disabledLogged) {
        const missing = !url ? "STAMPAS_WEBHOOK_URL" : "STAMPAS_API_SECRET";
        console.info(`stampas webhook disabled: ${missing} unset`);
        disabledLogged = true;
      }
      return null;
    }

    try {
      await fetch(url, {
        method: "POST",
        headers: { [STAMPAS_SECRET_HEADER]: secret },
        signal: AbortSignal.timeout(5000),
      });
    } catch (err) {
      console.warn("stampas webhook failed:", err);
    }
    return null;
  },
});
