const fs = require("node:fs");
const path = require("node:path");
const Packager = require("@turbowarp/packager");

const root = path.resolve(__dirname, "..");
const outputDir = path.join(root, "app", "src", "main", "assets", "games");
const projects = [
  { source: "Amandi the Adventurer mobile ripoff V 1.7 DEMO (1).sb3", output: "tape1.html", title: "Amandi - Tape 1 Demo 1.7" },
  { source: "Amandi the Adventurer mobile ripoff tape 2 (1).sb3", output: "tape2.html", title: "Amandi - Tape 2" },
  { source: "Amandi the Adventurer mobile ripoff tape 3 (1).sb3", output: "tape3.html", title: "Amandi - Tape 3" }
];

async function packageProject(item) {
  const sourcePath = path.join(root, item.source);
  if (!fs.existsSync(sourcePath)) throw new Error("Project file not found: " + item.source);
  const sourceBytes = fs.readFileSync(sourcePath);
  console.log("Loading " + item.source + " (" + sourceBytes.length + " bytes)");
  const loadedProject = await Packager.loadProject(sourceBytes);
  const packager = new Packager.Packager();
  packager.project = loadedProject;
  packager.options.target = "html";
  packager.options.packagedRuntime = true;
  packager.options.app.windowTitle = item.title;
  packager.options.compiler.enabled = true;
  const result = await packager.package();
  if (result.type !== "text/html") {
    throw new Error("Unexpected package type for " + item.source + ": " + result.type);
  }
  fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, item.output);
  fs.writeFileSync(outputPath, Buffer.from(result.data));
  const bytes = fs.statSync(outputPath).size;
  if (bytes < 100000) throw new Error("Packaged player looks too small: " + item.output);
  console.log("PACKAGED " + item.output + ": " + bytes + " bytes");
}

(async () => {
  for (const project of projects) await packageProject(project);
  console.log("All three Scratch projects were packaged.");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
