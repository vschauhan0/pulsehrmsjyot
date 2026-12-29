import Link from "next/link";
import { Filter, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/** GET form wrapper: filters live in the URL so results are shareable and server-rendered. */
export function FilterBar({ action, children, resetHref }: { action: string; children: React.ReactNode; resetHref?: string }) {
  return (
    <form action={action} method="get" className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3 shadow-xs">
      {children}
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="h-8">
          <Filter className="size-3.5" /> Apply
        </Button>
        <Button asChild type="button" variant="outline" size="sm" className="h-8">
          <Link href={resetHref ?? action}><X className="size-3.5" /> Reset</Link>
        </Button>
      </div>
    </form>
  );
}
