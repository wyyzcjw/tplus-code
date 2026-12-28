import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Schema from "effect/Schema";
import { DesktopEnvironment } from "../../app/DesktopEnvironment.ts";
import { ElectronShell } from "../../electron/ElectronShell.ts";
import { makeIpcMethod } from "../../ipc/DesktopIpc.ts";
import { CHROME_PAIR, CHROME_SHOW_EXTENSION } from "../../ipc/channels.ts";
import dom from "./extension/dom.js?raw";
import manifest from "./extension/manifest.json?raw";
import html from "./extension/popup.html?raw";
import popup from "./extension/popup.js?raw";
import share from "./extension/share.js?raw";
import { startChromeRelay } from "./relay.ts";

class ChromePairingError extends Schema.TaggedError<ChromePairingError>()("ChromePairingError", {
  cause: Schema.Defect(),
}) {}

const mac = Effect.gen(function* () {
  const env = yield* DesktopEnvironment;
  if (env.platform !== "darwin") return yield* new ChromePairingError({ cause: "Requires macOS" });
  return env;
});

export const pairChrome = makeIpcMethod({
  channel: CHROME_PAIR,
  payload: Schema.Void,
  result: Schema.Struct({ port: Schema.Number, viewer: Schema.String, code: Schema.String }),
  handler: Effect.fn("desktop.plus.pairChrome")(function* () {
    yield* mac;
    return yield* Effect.tryPromise({
      try: startChromeRelay,
      catch: (cause) => new ChromePairingError({ cause }),
    });
  }),
});

export const showChromeExtension = makeIpcMethod({
  channel: CHROME_SHOW_EXTENSION,
  payload: Schema.Void,
  result: Schema.Void,
  handler: Effect.fn("desktop.plus.showChromeExtension")(function* () {
    const env = yield* mac;
    const fs = yield* FileSystem.FileSystem;
    const shell = yield* ElectronShell;
    const folder = env.path.join(env.stateDir, "plus", "TPlus Chrome");
    yield* fs.makeDirectory(folder, { recursive: true });
    for (const [name, content] of Object.entries({
      "manifest.json": manifest,
      "popup.html": html,
      "popup.js": popup,
      "share.js": share,
      "dom.js": dom,
    })) {
      yield* fs.writeFileString(env.path.join(folder, name), content);
    }
    yield* shell.showItemInFolder(folder);
  }),
});
