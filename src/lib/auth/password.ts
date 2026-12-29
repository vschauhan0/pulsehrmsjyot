import bcrypt from "bcryptjs";

const ROUNDS = 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** A bcrypt hash of a random value, compared against when the user does not exist
 *  so that response timing does not reveal which accounts exist. */
export const DUMMY_HASH = "$2b$12$A6w.UD.5kMPuZzehTeh3JewazJ5hXNPR91SzvqpSj.hDOi29KoolW";
