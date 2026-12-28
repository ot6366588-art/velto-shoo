import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync("public/storefront.html", "utf8");
const scripts = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
if (!scripts.length) throw new Error("No inline scripts found in public/storefront.html");
for (let i = 0; i < scripts.length; i++) {
  new vm.Script(scripts[i][1], { filename: `public/storefront.html:inline-script-${i + 1}` });
}
console.log(`Validated ${scripts.length} inline script(s) in public/storefront.html.`);
