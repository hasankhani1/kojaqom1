/**
 * Pure Node.js Media Validator & EXIF/GPS Metadata Stripper (cPanel-compatible, zero native binaries).
 * - Strips EXIF/GPS/XMP/COM segments from JPEG buffers.
 * - Strips eXIf/tEXt/zTXt/iTXt/tIME metadata chunks from PNG buffers.
 * - Strips EXIF/XMP chunks from extended WebP containers.
 * - Validates audio guide magic bytes (MP3/OGG/M4A) for knowledge audio tours.
 */

export type SanitizedImageResult =
  | {
      ok: true;
      buffer: Buffer;
      ext: 'jpg' | 'png' | 'webp';
      mime: 'image/jpeg' | 'image/png' | 'image/webp';
      exifStripped: boolean;
      removedBytes: number;
    }
  | { ok: false; error: string };

export type ValidatedAudioResult =
  | {
      ok: true;
      buffer: Buffer;
      ext: 'mp3' | 'ogg' | 'm4a';
      mime: 'audio/mpeg' | 'audio/ogg' | 'audio/mp4';
    }
  | { ok: false; error: string };

/**
 * Strips all APP1 (EXIF/XMP/GPS), APP2..APP15, and COM (0xFE) segments from a JPEG buffer
 * while keeping SOI, APP0 (JFIF), DQT, DHT, DRI, SOF*, and SOS entropy-coded scan data intact.
 */
export function stripJpegMetadata(buf: Buffer): { buffer: Buffer; removedBytes: number } {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return { buffer: buf, removedBytes: 0 };
  }

  const out: Buffer[] = [buf.subarray(0, 2)]; // SOI
  let offset = 2;
  let removedBytes = 0;

  while (offset < buf.length) {
    if (buf[offset] !== 0xff) {
      // Malformed padding or scan data; append remainder safely
      out.push(buf.subarray(offset));
      break;
    }

    // Skip fill bytes (0xFF 0xFF ...)
    while (offset + 1 < buf.length && buf[offset + 1] === 0xff) {
      offset++;
    }
    if (offset + 1 >= buf.length) break;

    const marker = buf[offset + 1];

    // EOI (0xD9) or standalone RSTn (0xD0..0xD7) or TEM (0x01)
    if (marker === 0xd9) {
      out.push(buf.subarray(offset, offset + 2));
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(buf.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }

    // SOS (Start of Scan, 0xDA): remainder up to EOI is image entropy data
    if (marker === 0xda) {
      out.push(buf.subarray(offset));
      break;
    }

    if (offset + 4 > buf.length) {
      out.push(buf.subarray(offset));
      break;
    }

    const segLength = buf.readUInt16BE(offset + 2);
    if (segLength < 2 || offset + 2 + segLength > buf.length) {
      out.push(buf.subarray(offset));
      break;
    }

    const segEnd = offset + 2 + segLength;

    // Strip APP1 (0xE1 EXIF/GPS/XMP), APP2-APP15 (0xE2..0xEF), and COM (0xFE)
    const isMetadataSegment = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (isMetadataSegment) {
      removedBytes += segEnd - offset;
    } else {
      out.push(buf.subarray(offset, segEnd));
    }

    offset = segEnd;
  }

  return { buffer: Buffer.concat(out), removedBytes };
}

/**
 * Strips eXIf, tEXt, zTXt, iTXt, and tIME metadata chunks from a PNG buffer
 * while keeping IHDR, PLTE, IDAT, IEND, and color/gamma/alpha chunks intact.
 */
export function stripPngMetadata(buf: Buffer): { buffer: Buffer; removedBytes: number } {
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    return { buffer: buf, removedBytes: 0 };
  }

  const STRIP_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);
  const out: Buffer[] = [buf.subarray(0, 8)];
  let offset = 8;
  let removedBytes = 0;

  while (offset + 12 <= buf.length) {
    const chunkLen = buf.readUInt32BE(offset);
    const chunkType = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const totalLen = 12 + chunkLen;
    if (offset + totalLen > buf.length) {
      out.push(buf.subarray(offset));
      break;
    }

    if (STRIP_CHUNKS.has(chunkType)) {
      removedBytes += totalLen;
    } else {
      out.push(buf.subarray(offset, offset + totalLen));
    }

    offset += totalLen;
    if (chunkType === 'IEND') break;
  }

  return { buffer: Buffer.concat(out), removedBytes };
}

/**
 * Strips EXIF and XMP chunks from WebP RIFF containers while updating RIFF length & VP8X flags.
 */
export function stripWebpMetadata(buf: Buffer): { buffer: Buffer; removedBytes: number } {
  if (
    buf.length < 16 ||
    buf.subarray(0, 4).toString('ascii') !== 'RIFF' ||
    buf.subarray(8, 12).toString('ascii') !== 'WEBP'
  ) {
    return { buffer: buf, removedBytes: 0 };
  }

  const chunks: Buffer[] = [];
  let offset = 12;
  let removedBytes = 0;

  while (offset + 8 <= buf.length) {
    const fourcc = buf.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(offset + 4);
    const paddedSize = chunkSize + (chunkSize % 2);
    const chunkEnd = Math.min(buf.length, offset + 8 + paddedSize);

    if (fourcc === 'EXIF' || fourcc === 'XMP ') {
      removedBytes += chunkEnd - offset;
    } else if (fourcc === 'VP8X' && chunkSize >= 10 && offset + 18 <= buf.length) {
      // Clear EXIF (bit 3 = 0x08) and XMP (bit 2 = 0x04) flags in VP8X header
      const copy = Buffer.from(buf.subarray(offset, chunkEnd));
      copy[8] = copy[8] & ~0x0c;
      chunks.push(copy);
    } else {
      chunks.push(buf.subarray(offset, chunkEnd));
    }

    offset = chunkEnd;
  }

  if (removedBytes === 0) {
    return { buffer: buf, removedBytes: 0 };
  }

  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'ascii');
  return { buffer: Buffer.concat([header, body]), removedBytes };
}

/**
 * Validates image magic bytes, size <= 5MB, and strips all EXIF/GPS/XMP/text metadata.
 */
export function sanitizeUploadedImage(buf: Buffer, maxBytes = 5 * 1024 * 1024): SanitizedImageResult {
  if (buf.length === 0 || buf.length > maxBytes) {
    return { ok: false, error: `حجم تصویر باید بین ۱ بایت تا ${Math.round(maxBytes / (1024 * 1024))} مگابایت باشد.` };
  }

  // PNG
  if (buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width < 20 || height < 20 || width > 6000 || height > 6000) {
      return { ok: false, error: 'ابعاد تصویر PNG باید بین ۲۰ تا ۶۰۰۰ پیکسل باشد.' };
    }
    const stripped = stripPngMetadata(buf);
    return {
      ok: true,
      buffer: stripped.buffer,
      ext: 'png',
      mime: 'image/png',
      exifStripped: true,
      removedBytes: stripped.removedBytes,
    };
  }

  // JPEG
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    const stripped = stripJpegMetadata(buf);
    return {
      ok: true,
      buffer: stripped.buffer,
      ext: 'jpg',
      mime: 'image/jpeg',
      exifStripped: true,
      removedBytes: stripped.removedBytes,
    };
  }

  // WebP
  if (
    buf.length > 16 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    const stripped = stripWebpMetadata(buf);
    return {
      ok: true,
      buffer: stripped.buffer,
      ext: 'webp',
      mime: 'image/webp',
      exifStripped: true,
      removedBytes: stripped.removedBytes,
    };
  }

  return { ok: false, error: 'فرمت فایل مجاز نیست؛ فقط تصاویر معتبر JPEG، PNG یا WebP پذیرفته می‌شوند.' };
}

/**
 * Validates audio guide magic bytes (MP3 ID3/frame sync, OGG OggS, M4A ftyp) up to 10MB.
 */
export function validateUploadedAudio(buf: Buffer, maxBytes = 10 * 1024 * 1024): ValidatedAudioResult {
  if (buf.length < 12 || buf.length > maxBytes) {
    return { ok: false, error: 'حجم فایل صوتی باید کمتر از ۱۰ مگابایت باشد.' };
  }

  // MP3: ID3 tag or MPEG frame sync
  if (
    (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) ||
    (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
  ) {
    return { ok: true, buffer: buf, ext: 'mp3', mime: 'audio/mpeg' };
  }

  // OGG: OggS
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') {
    return { ok: true, buffer: buf, ext: 'ogg', mime: 'audio/ogg' };
  }

  // M4A / MP4 audio: ftyp box at offset 4
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { ok: true, buffer: buf, ext: 'm4a', mime: 'audio/mp4' };
  }

  return { ok: false, error: 'فرمت فایل صوتی مجاز نیست؛ فقط MP3، OGG یا M4A پذیرفته می‌شود.' };
}
