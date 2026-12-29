import { handler, ok } from "@/lib/api";
import { dashboardStats } from "@/services/dashboard.service";

export const GET = handler(async ({ user }) => ok(await dashboardStats(user)), { roles: ["HR_ADMIN"] });
