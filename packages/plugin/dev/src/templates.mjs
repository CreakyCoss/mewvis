import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import {
  authoringPaths,
  projectTemplates,
  renderProject,
} from "./scaffold.mjs";

export { projectTemplates, renderProject };
const root = fileURLToPath(new URL("../", import.meta.url));

// Links resolve next to AGENTS.md in plugin-dev, and under docs/mewvis in a project.
export async function readAuthoringFiles() {
  const files = {};
  for (const path of authoringPaths) {
    files[path] = await readFile(
      join(root, "authoring", basename(path)),
      "utf8",
    );
  }
  for (const path of authoringPaths) {
    if (path !== basename(path)) {
      files["AGENTS.md"] = files["AGENTS.md"].replaceAll(
        `](./${basename(path)})`,
        `](./${path})`,
      );
    }
  }
  return files;
}

export async function readProjectTemplate(
  template,
  { includeAuthoring = true } = {},
) {
  if (!projectTemplates.includes(template)) throw new Error("未知应用模板。");
  const files = {};
  const read = async (base, path = "") => {
    for (const entry of await readdir(join(base, path), {
      withFileTypes: true,
    })) {
      const name = path + entry.name;
      if (entry.isDirectory()) await read(base, name + "/");
      else if (entry.isFile())
        files[name === "gitignore" ? ".gitignore" : name] = await readFile(
          join(base, name),
          "utf8",
        );
    }
  };
  await read(join(root, "templates/shared"));
  await read(join(root, "templates", template));
  return includeAuthoring
    ? { ...files, ...(await readAuthoringFiles()) }
    : files;
}

async function writeFiles(destination, files) {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(destination, path)), { recursive: true });
    await writeFile(join(destination, path), content, { flag: "wx" });
  }
}

export async function writeAuthoringFiles(destination) {
  await writeFiles(destination, await readAuthoringFiles());
}

export async function createProjectTemplate({
  destination,
  template,
  name,
  local,
}) {
  const files = renderProject(await readProjectTemplate(template), {
    name,
    displayName: name,
  });
  if (local) {
    const resolve = createRequire(import.meta.url).resolve;
    const pkg = JSON.parse(files["package.json"]);
    pkg.dependencies["@mewvis/plugin-sdk"] =
      "link:" + dirname(resolve("@mewvis/plugin-sdk"));
    pkg.dependencies["design-system"] =
      "link:" + dirname(resolve("design-system/tokens.css"));
    pkg.devDependencies["@mewvis/plugin-dev"] = "link:" + root;
    // Linked components and the app must see the same React instance and nominal ref types.
    for (const id of ["react", "react-dom"]) {
      pkg.dependencies[id] = "link:" + dirname(resolve(id + "/package.json"));
      pkg.devDependencies["@types/" + id] =
        "link:" + dirname(resolve("@types/" + id + "/package.json"));
    }
    files["package.json"] = JSON.stringify(pkg, null, 2) + "\n";
  }
  await mkdir(dirname(destination), { recursive: true });
  await mkdir(destination);
  await writeFiles(destination, files);
  return { root: destination, name };
}
