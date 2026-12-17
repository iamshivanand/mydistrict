/**
 * Blocks phone numbers, email addresses, and external messaging handles/links
 * inside in-app chat so customer and provider contact info stays private.
 */
export function containsContactInfo(text: string): { blocked: boolean; reason?: string } {
  const cleaned = text.trim();
  if (!cleaned) return { blocked: false };

  // Indian 10-digit mobile numbers (even with spaces, dashes, dots, or +91/0 prefix)
  const indianPhoneRe = /(?:\+?91[\s.-]?|0)?[6-9](?:[\s.-]?\d){9}\b/;
  if (indianPhoneRe.test(cleaned)) {
    return { blocked: true, reason: "Phone numbers cannot be shared in chat." };
  }

  // Any 10+ digit sequence (landlines or international numbers)
  const digitsOnly = cleaned.replace(/[\s().-]/g, "");
  if (/\d{10,}/.test(digitsOnly)) {
    return { blocked: true, reason: "Phone numbers cannot be shared in chat." };
  }

  // Email addresses
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(cleaned)) {
    return { blocked: true, reason: "Email addresses cannot be shared in chat." };
  }

  // External messaging handles / call solicitations
  if (/\b(wa\.me|whatsapp|whats\s*app|t\.me|telegram|call\s+me\s+on|ping\s+me\s+on|insta(?:gram)?\s*id)\b/i.test(cleaned)) {
    return { blocked: true, reason: "External contact links or messaging handles are not allowed." };
  }

  return { blocked: false };
}
