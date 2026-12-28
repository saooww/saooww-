// Run each additional feature suite in a fresh process, including its own store.
import { build } from "esbuild";
import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
for (const file of readdirSync("tests").filter(f=>f.endsWith(".test.ts") && f!=="logic.test.ts" && f!=="finance.test.ts" && f!=="statement.test.ts").sort()) {
  const outfile="node_modules/.cache/"+file.replace(/\.ts$/, ".mjs");
  await build({entryPoints:["tests/"+file],bundle:true,format:"esm",platform:"node",outfile,logLevel:"warning"});
  execFileSync(process.execPath,[outfile],{stdio:"inherit"});
}
