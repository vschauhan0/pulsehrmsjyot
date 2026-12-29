import { handler, ok, parseBody } from "@/lib/api";
import { loginSchema } from "@/lib/validation/schemas";
import { authenticate } from "@/services/auth.service";
import { createLoginSession, homeFor } from "@/lib/auth/session";

export const POST = handler(
  async ({ req, meta }) => {
    const body = await parseBody(req, loginSchema);
    const user = await authenticate(body.identifier, body.password, meta);
    await createLoginSession(user.id, body.remember ?? false, meta);
    return ok({
      user: { id: user.id, name: user.name, role: user.role, employeeCode: user.employeeCode },
      redirectTo: homeFor(user.role),
    });
  },
  { auth: false },
);
