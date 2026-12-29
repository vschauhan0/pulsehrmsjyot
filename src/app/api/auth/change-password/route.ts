import { handler, ok, parseBody } from "@/lib/api";
import { changePasswordSchema } from "@/lib/validation/schemas";
import { changePassword } from "@/services/auth.service";

export const POST = handler(async ({ req, user, meta }) => {
  const body = await parseBody(req, changePasswordSchema);
  await changePassword(user, body.currentPassword, body.newPassword, meta);
  return ok({ changed: true });
});
