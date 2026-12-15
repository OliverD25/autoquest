import type { Reader } from "./contract.js";
import { githubPrReader } from "./github-prs.js";
import { gitReader } from "./git-reader.js";
import { notionReader } from "./notion.js";
import { recordsReader } from "./records-reader.js";

/** Every source the sync reads, in order. A new source is one line here. */
export const readers: Reader[] = [gitReader, recordsReader, githubPrReader, notionReader];
