import { handler, ok } from "@/lib/api";
import { destroyLoginSession, getCurrentUser } from "@/lib/auth/session";
import { writeAudit } from "@/services/audit.service";

export const POST = handler(
  async ({ meta }) => {
    const user = await getCurrentUser();
    await destroyLoginSession();
    if (user) await writeAudit({ actorId: user.id, action: "LOGOUT", entityType: "User", entityId: user.id, meta });
    return ok({ loggedOut: true });
  },
  { auth: false },
);
