const HEX = '0123456789abcdef';

function randomHex(length: number): string {
  let value = '';

  for (let index = 0; index < length; index += 1) {
    value += HEX[Math.floor(Math.random() * 16)];
  }

  return value;
}

export function newUuid(): string {
  const variant = HEX[8 + Math.floor(Math.random() * 4)];

  return [
    randomHex(8),
    randomHex(4),
    `4${randomHex(3)}`,
    `${variant}${randomHex(3)}`,
    randomHex(12),
  ].join('-');
}

export function newIdempotencyKey(prefix = 'req'): string {
  return `${prefix}_${Date.now().toString(36)}_${newUuid()}`;
}
