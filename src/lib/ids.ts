import crypto from "node:crypto";

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function slugifyBase(text: string, fallback: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 28) || fallback
  );
}

/** Cryptographically random slug suffix (8 hex chars = 4.3B space). */
export function generateSecurePotSlug(title: string): string {
  const base = slugifyBase(title, "rumi-pot");
  const rand = crypto.randomBytes(4).toString("hex");
  return `${base}-${rand}`;
}

export function generateSecureHouseholdSlug(name: string): string {
  const base = slugifyBase(name, "flat");
  const rand = crypto.randomBytes(4).toString("hex");
  return `${base}-${rand}`;
}

/** Cryptographically random 8-character invite code using unambiguous characters. */
export function generateSecureInviteCode(length = 8): string {
  const bytes = crypto.randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return code;
}
