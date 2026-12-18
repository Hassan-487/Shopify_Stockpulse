import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (specifier.startsWith(".") || specifier.startsWith("/")) {
      const parentDir = context.parentURL
        ? path.dirname(fileURLToPath(context.parentURL))
        : process.cwd();
      const candidateBase = path.resolve(parentDir, specifier);
      for (const ext of [".ts", ".tsx", ".js", "/index.ts", "/index.tsx"]) {
        const fullCandidate = candidateBase + ext;
        if (fs.existsSync(fullCandidate)) {
          return nextResolve(pathToFileURL(fullCandidate).href, context);
        }
      }
    }
    throw err;
  }
}
