import { z } from "zod";
import { readers } from "../../readers/index.js";
import { makeReaderContext } from "../../readers/outside.js";
import { defineAction } from "../action.js";

export const readerList = defineAction({
  name: "reader.list",
  description: "List the sources the sync reads, what each needs, and whether it is on",
  input: z.object({}),
  risk: "low",
  changesData: false,
  async handler(_input, ctx) {
    const readerCtx = makeReaderContext(ctx.now, null);
    const out = [];
    for (const reader of readers) {
      let on = false;
      let reason: string | undefined;
      try {
        ({ on, reason } = await reader.available(readerCtx));
      } catch (err) {
        reason = err instanceof Error ? err.message.split("\n")[0]?.slice(0, 160) : "could not check";
      }
      out.push({ id: reader.id, title: reader.title, needs: reader.needs, on, ...(on ? {} : { reason: reason ?? "not available" }) });
    }
    return { changes: [], data: { readers: out } };
  },
});
