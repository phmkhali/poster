/** Reads bits from an H.264 header, including its variable-length Exp-Golomb numbers. */
class BitReader {
  private position = 0;
  constructor(private readonly bytes: Uint8Array) {}

  bits(count: number): number {
    let value = 0;
    for (let i = 0; i < count; i++) {
      const byte = this.bytes[this.position >> 3];
      if (byte === undefined) throw new RangeError('The H.264 header ended early.');
      value = value * 2 + ((byte >> (7 - (this.position & 7))) & 1);
      this.position++;
    }
    return value;
  }

  flag(): boolean { return this.bits(1) === 1; }

  golomb(): number {
    let zeros = 0;
    while (!this.flag()) zeros++;
    return 2 ** zeros - 1 + this.bits(zeros);
  }

  signedGolomb(): number {
    const value = this.golomb();
    return value % 2 ? (value + 1) / 2 : -value / 2;
  }
}

/** Removes the padding bytes H.264 inserts so that header data never looks like a start code. */
function unescape(data: Uint8Array): Uint8Array {
  return data.filter((byte, i) => !(byte === 3 && i >= 2 && data[i - 1] === 0 && data[i - 2] === 0));
}

function skipScalingList(reader: BitReader, size: number): void {
  let last = 8;
  let next = 8;
  for (let i = 0; i < size; i++) {
    if (next !== 0) next = (last + reader.signedGolomb() + 256) % 256;
    if (next !== 0) last = next;
  }
}

const HIGH_PROFILES = [100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135];

/**
 * True if an encoded H.264 stream uses full range brightness (0 to 255), false for limited
 * range (16 to 235). `avcC` is the decoder description that WebCodecs supplies.
 *
 * Safari 26 reports full range in its metadata while encoding limited range. Players that trust
 * the MP4 over the stream would then show grey blacks, so the stream itself has to decide.
 */
export function isFullRange(avcC: Uint8Array): boolean {
  const length = ((avcC[6] ?? 0) << 8) | (avcC[7] ?? 0);
  // Skip the one-byte unit header in front of the sequence parameters.
  const reader = new BitReader(unescape(avcC.subarray(9, 8 + length)));
  const profile = reader.bits(8);
  reader.bits(16); // constraints and level
  reader.golomb(); // id
  if (HIGH_PROFILES.includes(profile)) {
    const chroma = reader.golomb();
    if (chroma === 3) reader.flag();
    reader.golomb(); reader.golomb(); // bit depths
    reader.flag();
    if (reader.flag()) {
      for (let i = 0; i < (chroma === 3 ? 12 : 8); i++) {
        if (reader.flag()) skipScalingList(reader, i < 6 ? 16 : 64);
      }
    }
  }
  reader.golomb(); // frame number length
  const orderType = reader.golomb();
  if (orderType === 0) {
    reader.golomb();
  } else if (orderType === 1) {
    reader.flag();
    reader.signedGolomb(); reader.signedGolomb();
    for (let count = reader.golomb(); count > 0; count--) reader.signedGolomb();
  }
  reader.golomb(); // reference frames
  reader.flag();
  reader.golomb(); reader.golomb(); // size
  if (!reader.flag()) reader.flag();
  reader.flag();
  if (reader.flag()) for (let i = 0; i < 4; i++) reader.golomb(); // cropping
  if (!reader.flag()) return false; // no display information: limited range by default
  if (reader.flag() && reader.bits(8) === 255) reader.bits(32); // pixel shape
  if (reader.flag()) reader.flag(); // overscan
  if (!reader.flag()) return false;
  reader.bits(3);
  return reader.flag();
}
