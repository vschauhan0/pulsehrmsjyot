import { requirePageUser } from "@/lib/auth/session";

/** Server-side role gate for every page under /employee. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requirePageUser(["EMPLOYEE"]);
  return <>{children}</>;
}
