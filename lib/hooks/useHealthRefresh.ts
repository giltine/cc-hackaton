"use client";

import { useEffect, useRef } from "react";
import { useAction } from "convex/react";
import { api } from "@/convex/_generated/api";

export function useHealthRefresh() {
  const pullDaemonStatus = useAction(api.serviceHealth.pullDaemonStatus);
  const called = useRef(false);

  useEffect(() => {
    if (called.current) return;
    called.current = true;
    pullDaemonStatus().catch((err) => {
      console.warn("useHealthRefresh: pull failed", err);
    });
  }, [pullDaemonStatus]);
}
