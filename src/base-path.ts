// Path the app is served from, such as "/" or "/posteval/". The router uses
// it, and so does any hand-built URL to a public/ asset: Vite rewrites
// imported assets but not plain string literals.
//
// The path is this module's URL minus one directory and one file name. In
// the build, every module is bundled into dist/assets/, one level below the
// deploy root. In dev, Vite serves this file at /src/base-path.ts, also one
// level down. Keep this file directly in src/: from a subfolder such as
// src/lib/, dev would compute "/src/" instead of "/".
//
// Don't use `new URL("..", import.meta.url)`. Vite treats that two-argument
// form as an asset import and rewrites ".." to a /@fs/ path in dev
// (https://vite.dev/guide/assets.html#new-url-url-import-meta-url).
// @vite-ignore keeps the bundler from resolving the URL at build time.
export const basePath = new URL(
  /* @vite-ignore */ import.meta.url
).pathname.replace(/[^/]+\/[^/]+$/, "");
