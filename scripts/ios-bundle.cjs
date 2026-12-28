// Vite's single-chunk target is also the offline dashboard in the iOS app.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const root = path.resolve(__dirname, "../dist-artifact");
const read = f => fs.readFileSync(path.join(root,f), "utf8");
const version = require("../package.json").version.split(".").slice(0,2).join(".");
let html = read("index.html")
  .replace(/<link rel="(manifest|apple-touch-icon|icon)"[^>]*>/g,"")
  .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/,(_,f)=>'<script type="module">'+read(f).replace(/<\/script/gi,"<\\/script")+"</script>")
  .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/,(_,f)=>"<style>"+read(f)+"</style>");
if (/<(?:script|link)\b[^>]*(src|href)="/.test(html) || !html.includes("data:image/webp") || !html.includes("ardessaWidgets")) {
  throw Error("Incomplete single-file build");
}
const hashes = [...html.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/gi)].map(m =>
  "'sha256-" + crypto.createHash("sha256").update(m[1].replace(/\r\n?/g,"\n")).digest("base64") + "'");
if (hashes.length !== 2) throw Error("Check script tags in index.html");
const csp = "default-src 'none'; script-src " + hashes.join(" ") + "; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; media-src data: blob:; connect-src 'none'; worker-src blob:; base-uri 'none'; form-action 'none'";
html = html.replace("<title>Ardessa</title>", '<title>ARDESSA ' + version + ' · Локальная версия</title><meta http-equiv="Content-Security-Policy" content="' + csp + '">');
fs.writeFileSync(path.join(root,"Ardessa.html"),html);
console.log("Prepared dist-artifact/Ardessa.html", Buffer.byteLength(html), "bytes");
