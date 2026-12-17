const { buildSync } = require("esbuild");
const fs = require("node:fs"),
  path = require("node:path");
const root = path.join(__dirname, "..");
fs.mkdirSync(path.join(root, "public"), { recursive: true });
buildSync({
  entryPoints: [path.join(root, "src/app.js")],
  bundle: true,
  format: "esm",
  outfile: path.join(root, "public/app.js"),
  logLevel: "info",
});
for (const file of ["index.html", "style.css"])
  fs.copyFileSync(
    path.join(root, "src", file),
    path.join(root, "public", file),
  );
