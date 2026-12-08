/**
 * A small ZIP writer for workspace exports, with no dependencies, usable on the server and in the browser.
 * Entries are stored (not compressed): exports are mostly photos, videos and PDFs, which do not shrink.
 * Each entry's size and checksum are known before its header is written, so the archive has no data
 * descriptors and opens in every common tool, including Windows Explorer and macOS Archive Utility.
 * Limited to 4 GB in total and 65,535 entries (no ZIP64), far beyond a free-tier workspace.
 */
const encoder = new TextEncoder();
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** Running CRC-32: start with crc32(bytes), continue with crc32(more, previous). */
export function crc32(bytes: Uint8Array, previous = 0) {
  let crc = ~previous >>> 0;
  for (let index = 0; index < bytes.length; index += 1) crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  return ~crc >>> 0;
}

function dosTime(date: Date) {
  const year = Math.max(1980, date.getFullYear());
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

/** Archive paths: forward slashes, no leading slash or "..", nothing a file system would refuse. */
export function safeName(value: string, fallback = 'file') {
  const cleaned = value
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 120);
  return cleaned || fallback;
}

type Sink = (chunk: Uint8Array) => void | Promise<void>;
interface Entry {
  name: Uint8Array;
  crc: number;
  size: number;
  offset: number;
  time: number;
  date: number;
}

export class ZipWriter {
  private entries: Entry[] = [];
  private offset = 0;
  private names = new Set<string>();
  constructor(private sink: Sink) {}

  private async write(chunk: Uint8Array) {
    this.offset += chunk.length;
    await this.sink(chunk);
  }
  /** A unique path inside the archive: a second "notes.txt" becomes "notes (2).txt". */
  uniquePath(path: string) {
    let candidate = path;
    for (let copy = 2; this.names.has(candidate.toLowerCase()); copy += 1) {
      const dot = path.lastIndexOf('.');
      candidate = dot > path.lastIndexOf('/') + 1 ? `${path.slice(0, dot)} (${copy})${path.slice(dot)}` : `${path} (${copy})`;
    }
    this.names.add(candidate.toLowerCase());
    return candidate;
  }
  /** Adds an entry whose size and CRC-32 are already known; chunks must add up to exactly that. */
  async addStream(path: string, size: number, crc: number, chunks: AsyncIterable<Uint8Array> | Iterable<Uint8Array>, modified = new Date()) {
    if (this.entries.length >= 65535 || this.offset + size > 0xfffffff0) throw new Error('The export is too large for one archive.');
    const name = encoder.encode(this.uniquePath(path));
    const { time, date } = dosTime(modified);
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 0x0800, true); // UTF-8 names
    header.setUint16(8, 0, true); // stored
    header.setUint16(10, time, true);
    header.setUint16(12, date, true);
    header.setUint32(14, crc, true);
    header.setUint32(18, size, true);
    header.setUint32(22, size, true);
    header.setUint16(26, name.length, true);
    header.setUint16(28, 0, true);
    const offset = this.offset;
    await this.write(new Uint8Array(header.buffer));
    await this.write(name);
    let written = 0;
    for await (const chunk of chunks) {
      written += chunk.length;
      await this.write(chunk);
    }
    if (written !== size) throw new Error(`An exported file changed while it was being read (${path}).`);
    this.entries.push({ name, crc, size, offset, time, date });
  }
  async addBytes(path: string, bytes: Uint8Array, modified?: Date) {
    await this.addStream(path, bytes.length, crc32(bytes), [bytes], modified);
  }
  async addText(path: string, text: string, modified?: Date) {
    await this.addBytes(path, encoder.encode(text), modified);
  }
  async addJson(path: string, value: unknown, modified?: Date) {
    await this.addText(path, `${JSON.stringify(value, null, 2)}\n`, modified);
  }
  /** Writes the central directory. Nothing can be added afterwards. */
  async finish() {
    const start = this.offset;
    for (const entry of this.entries) {
      const header = new DataView(new ArrayBuffer(46));
      header.setUint32(0, 0x02014b50, true);
      header.setUint16(4, 20, true);
      header.setUint16(6, 20, true);
      header.setUint16(8, 0x0800, true);
      header.setUint16(10, 0, true);
      header.setUint16(12, entry.time, true);
      header.setUint16(14, entry.date, true);
      header.setUint32(16, entry.crc, true);
      header.setUint32(20, entry.size, true);
      header.setUint32(24, entry.size, true);
      header.setUint16(28, entry.name.length, true);
      header.setUint32(42, entry.offset, true);
      await this.write(new Uint8Array(header.buffer));
      await this.write(entry.name);
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, this.entries.length, true);
    end.setUint16(10, this.entries.length, true);
    end.setUint32(12, this.offset - start, true);
    end.setUint32(16, start, true);
    await this.write(new Uint8Array(end.buffer));
  }
}
