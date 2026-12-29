"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client-api";

export function useLogout() {
  return useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      toast.error("Logout failed. Please try again.");
      return;
    }
    window.location.href = "/login";
  }, []);
}
