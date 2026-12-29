"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-rose-50 text-rose-600"><AlertTriangle className="size-6" /></div>
      <h2 className="text-lg font-semibold">Something went wrong</h2>
      <p className="mt-1 text-sm text-muted-foreground">The page could not be loaded. {error.digest ? `Reference: ${error.digest}` : ""}</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
