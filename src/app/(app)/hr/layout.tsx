import { requirePageUser } from "@/lib/auth/session";

/** Server-side role gate for every page under /hr. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requirePageUser(["HR_ADMIN"]);
  return <>{children}</>;
}
