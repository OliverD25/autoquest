import { createCipheriv, createDecipheriv, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { parseRecordId } from "./looks.js";

/**
 * The sealed pack of later looks. Each look is its own record, compressed and encrypted on its own, so the server opens only
 * the records a state has earned. The key sits in this file: the pack stops a look being read by accident or by browsing the
 * repo, not a person who sets out to open it.
 *
 * Layout: "AQLP", version byte, index length (uint32, big endian), index JSON, then the records. A record is IV (12 bytes),
 * tag (16 bytes), then the cipher text of the deflated JSON. The record id is bound to its bytes as extra authenticated data.
 */
const MAGIC = Buffer.from("AQLP", "ascii");
const VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY = createHash("sha256").update("autoquest sealed looks, version 1").digest();

type IndexEntry = { id: string; offset: number; length: number };

export class LooksPackError extends Error {}

export type LooksPack = { ids: string[]; open: (id: string) => unknown };

/** The pack the server reads: packs/looks.pack at the repo root, the same two folders up from src/core and dist/core. */
export function defaultPackPath(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "packs", "looks.pack");
}

/** The IV comes from the record itself, so the same looks give the same bytes and an unchanged pack shows no change in git. */
function seal(id: string, value: unknown): Buffer {
  const json = Buffer.from(JSON.stringify(value), "utf8");
  const iv = createHash("sha256").update(id).update("\0").update(json).digest().subarray(0, IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", KEY, iv);
  cipher.setAAD(Buffer.from(id, "utf8"));
  const body = Buffer.concat([cipher.update(deflateRawSync(json)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

/** Writes a pack. Ids must be record ids (figure:<id>:<n> and the like). */
export function writePack(records: Record<string, unknown>): Buffer {
  const index: IndexEntry[] = [];
  const parts: Buffer[] = [];
  let offset = 0;
  for (const id of Object.keys(records).sort()) {
    if (!parseRecordId(id)) throw new LooksPackError(`"${id}" is not a record id.`);
    const bytes = seal(id, records[id]);
    index.push({ id, offset, length: bytes.length });
    parts.push(bytes);
    offset += bytes.length;
  }
  const head = Buffer.from(JSON.stringify(index), "utf8");
  const size = Buffer.alloc(4);
  size.writeUInt32BE(head.length);
  return Buffer.concat([MAGIC, Buffer.from([VERSION]), size, head, ...parts]);
}

function readIndex(bytes: Buffer): { index: Map<string, IndexEntry>; start: number } {
  if (bytes.length < 9 || !bytes.subarray(0, 4).equals(MAGIC)) throw new LooksPackError("The looks pack is not a pack file.");
  if (bytes[4] !== VERSION) throw new LooksPackError(`The looks pack has version ${bytes[4]}; this engine reads version ${VERSION}.`);
  const size = bytes.readUInt32BE(5);
  const start = 9 + size;
  if (start > bytes.length) throw new LooksPackError("The looks pack index is cut short.");
  let entries: unknown;
  try {
    entries = JSON.parse(bytes.subarray(9, start).toString("utf8"));
  } catch {
    throw new LooksPackError("The looks pack index is damaged.");
  }
  if (!Array.isArray(entries)) throw new LooksPackError("The looks pack index is damaged.");
  const index = new Map<string, IndexEntry>();
  for (const e of entries as IndexEntry[]) {
    const ok = typeof e?.id === "string" && parseRecordId(e.id) && Number.isInteger(e.offset) && Number.isInteger(e.length) && e.offset >= 0 && e.length > IV_BYTES + TAG_BYTES && start + e.offset + e.length <= bytes.length;
    if (!ok) throw new LooksPackError("The looks pack index is damaged.");
    index.set(e.id, e);
  }
  return { index, start };
}

/** Reads a pack from bytes. Only the index is read here; `open` decrypts one record when it is asked for. */
export function parsePack(bytes: Buffer): LooksPack {
  const { index, start } = readIndex(bytes);
  return {
    ids: [...index.keys()],
    open(id) {
      const entry = index.get(id);
      if (!entry) throw new LooksPackError(`The looks pack has no record ${id}.`);
      const raw = bytes.subarray(start + entry.offset, start + entry.offset + entry.length);
      try {
        const decipher = createDecipheriv("aes-256-gcm", KEY, raw.subarray(0, IV_BYTES));
        decipher.setAAD(Buffer.from(id, "utf8"));
        decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
        const plain = Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]);
        return JSON.parse(inflateRawSync(plain).toString("utf8")) as unknown;
      } catch {
        throw new LooksPackError(`The looks pack record ${id} is damaged or was changed.`);
      }
    },
  };
}

export function readPack(file: string = defaultPackPath()): LooksPack {
  let bytes: Buffer;
  try {
    bytes = readFileSync(file);
  } catch (err) {
    const missing = (err as NodeJS.ErrnoException).code === "ENOENT";
    throw new LooksPackError(missing ? `No looks pack at ${file}.` : `The looks pack at ${file} could not be read.`, { cause: err });
  }
  return parsePack(bytes);
}
