export const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const FRIEND_CODE_PATTERN = /^PONG-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

export function normalizeFriendCode(value) {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

export function generateFriendCode(usedCodes, getRandomBytes) {
  let code;
  do {
    const randomPart = [...getRandomBytes(8)]
      .map((byte) => FRIEND_CODE_ALPHABET[byte % FRIEND_CODE_ALPHABET.length])
      .join('');
    code = `PONG-${randomPart.slice(0, 4)}-${randomPart.slice(4)}`;
  } while (usedCodes.has(code));
  return code;
}
