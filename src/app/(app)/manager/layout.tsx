import { requirePageUser } from "@/lib/auth/session";

/** Server-side role gate for every page under /manager. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requirePageUser(["MANAGER"]);
  return <>{children}</>;
}
