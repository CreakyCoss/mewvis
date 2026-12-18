#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { runKnowledgeCLI } from "@mewvis/knowledge-service/cli";
await runKnowledgeCLI(fileURLToPath(new URL("../client/", import.meta.url)));
