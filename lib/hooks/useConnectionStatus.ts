import { useState, useEffect } from "react";
import { useConvex } from "convex/react";

export function useConnectionStatus(pollInterval = 1000) {
  const convex = useConvex();
  const [status, setStatus] = useState(convex.connectionState());

  useEffect(() => {
    const interval = setInterval(() => {
      setStatus(convex.connectionState());
    }, pollInterval);

    return () => clearInterval(interval);
  }, [convex, pollInterval]);

  return status;
}
