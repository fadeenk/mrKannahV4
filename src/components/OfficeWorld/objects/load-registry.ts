import { existsSync, readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { fileURLToPath } from "node:url";
import type { WorldObject } from "./types";

/** For tests: the real files of the world, in Node, which knows neither the alias @site nor imports without an ending. */

type Next<T> = (url: string, context: { parentURL?: string }) => T;
type Hook = (url: string, context: { parentURL?: string }, next: Next<object>) => object;
/** Newer than the types of Node in this Repo. */
const { registerHooks, stripTypeScriptTypes } = nodeModule as unknown as {
  registerHooks: (hooks: { resolve: Hook; load: Hook }) => { deregister: () => void };
  stripTypeScriptTypes: (code: string, options: { mode: "transform" }) => string;
};

const ROOT = new URL("../../../../", import.meta.url);
const ENDINGS = ["", ".ts", ".tsx", "/index.ts"];
/** The panels stay unloaded, so nothing else of React is needed. */
const REACT = "data:text/javascript,export const lazy = (load) => load; export const useSyncExternalStore = () => null";

/** Node alone only takes types away, and some files use more of the language. */
function toJavaScript(url: string): string {
  return stripTypeScriptTypes(readFileSync(fileURLToPath(url), "utf8"), { mode: "transform" });
}

/** `file` is a path from src/components/OfficeWorld/. */
export async function loadFile<T>(file: string): Promise<T> {
  const hooks = registerHooks({
    resolve: (name, context, next) => {
      if (name === "react") return { url: REACT, shortCircuit: true };
      const path = name.startsWith("@site/") ? new URL(name.slice("@site/".length), ROOT).href : name;
      if (!/^(\.|file:)/.test(path)) return next(name, context);
      const found = ENDINGS.map((ending) => new URL(path + ending, context.parentURL).href).find(
        (url) => /\.\w+$/.test(url) && existsSync(fileURLToPath(url)),
      );
      return next(found ?? name, context);
    },
    load: (url, context, next) =>
      /\.tsx?$/.test(url) ? { format: "module", source: toJavaScript(url), shortCircuit: true } : next(url, context),
  });
  try {
    return (await import(new URL(`../${file}`, import.meta.url).href)) as T;
  } finally {
    hooks.deregister();
  }
}

export const loadObjects = async (): Promise<readonly WorldObject[]> =>
  (await loadFile<{ OBJECTS: readonly WorldObject[] }>("objects/registry.ts")).OBJECTS;
