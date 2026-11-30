/** "Staff 1", "Ravi" ... the name a phone picks when accepting. Letters, numbers, spaces, - _ . only, max 30. */
export function cleanLabel(input?: string): string | undefined {
  const s = (input ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 30);
  return s || undefined;
}