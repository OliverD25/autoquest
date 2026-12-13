import { mkdirSync, writeFileSync } from "node:fs";
import { stateJsonSchemaText } from "../src/core/state-schema.js";

mkdirSync("schema", { recursive: true });
writeFileSync("schema/state.schema.json", stateJsonSchemaText());
