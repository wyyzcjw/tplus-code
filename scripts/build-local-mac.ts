#!/usr/bin/env node

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Config from "effect/Config";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Command from "effect/cli/Command";
import * as Flag from "effect/cli/Flag";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import { BuildCommandFailedError } from "./build-desktop-artifact.ts";
import { signLocalMacAppBundle } from "./lib/local-mac-codesign.ts";
import { resolveLocalPlusVersion } from "./lib/plus-version.ts";

class LocalBuildError extends Schema.TaggedError<LocalBuildError>()("LocalBuildError", {
  message: Schema.String,
}) {}

export const buildLocalMac = Effect.fn("buildLocalMac")(function* (options?: {
  readonly localSign?: boolean | undefined;
}) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const homeDir = yield* Config.String("HOME");
  const downloads = path.join(homeDir, "Downloads");
  const output = yield* fs.makeTempDirectoryScoped({ prefix: "tplus-code-mac-" });
  const { version } = yield* resolveLocalPlusVersion();
  const localSign = options?.localSign === true;
  const run = Effect.fn("buildLocalMac.run")(function* (command: string, args: string[]) {
    const child = yield* spawner.spawn(
      ChildProcess.make(command, args, {
        env: { APP_VERSION: version, CSC_IDENTITY_AUTO_DISCOVERY: "false" },
        extendEnv: true,
        stdout: "inherit",
        stderr: "inherit",
      }),
    );
    const exitCode = Number(yield* child.exitCode);
    if (exitCode !== 0) {
      return yield* new BuildCommandFailedError({
        command: [command, ...args].join(" "),
        exitCode,
      });
    }
  });

  yield* Console.log(
    `Building TPlus Code ${version} for macOS arm64${localSign ? " (persistent local codesign)" : ""}`,
  );
  yield* run("pnpm", ["--filter", "@t3tools/web", "build"]);
  yield* run("pnpm", ["--filter", "t3", "build:bundle"]);
  yield* run("pnpm", ["build:desktop"]);

  let source: string;
  let image: string;
  if (localSign) {
    yield* run("pnpm", [
      "dist:desktop:artifact",
      "--platform",
      "mac",
      "--target",
      "dir",
      "--arch",
      "arm64",
      "--build-version",
      version,
      "--skip-build",
      "--output-dir",
      output,
    ]);
    const unpackedDir = path.join(output, "mac-arm64");
    const appName = (yield* fs.readDirectory(unpackedDir)).find((name) => name.endsWith(".app"));
    if (!appName) {
      return yield* new LocalBuildError({ message: "Expected a macOS .app bundle in mac-arm64." });
    }
    const appPath = path.join(unpackedDir, appName);
    const identity = yield* signLocalMacAppBundle({ appPath, homeDir });
    yield* Console.log(
      `Signed ${appName} with ${identity.certificateName} (${identity.identityHash})`,
    );
    const dmgStage = yield* fs.makeTempDirectoryScoped({ prefix: "tplus-code-dmg-stage-" });
    yield* run("ditto", [appPath, path.join(dmgStage, appName)]);
    yield* fs.symlink("/Applications", path.join(dmgStage, "Applications"));
    image = `TPlus-Code-${version}-arm64.dmg`;
    source = path.join(output, image);
    yield* run("hdiutil", [
      "create",
      "-volname",
      "TPlus Code",
      "-srcfolder",
      dmgStage,
      "-ov",
      "-format",
      "UDZO",
      source,
    ]);
  } else {
    yield* run("pnpm", [
      "dist:desktop:dmg:arm64",
      "--build-version",
      version,
      "--skip-build",
      "--output-dir",
      output,
    ]);
    const images = (yield* fs.readDirectory(output)).filter((name) => name.endsWith(".dmg"));
    const [foundImage] = images;
    if (!foundImage || images.length !== 1) {
      return yield* new LocalBuildError({ message: "Expected one macOS disk image." });
    }
    image = foundImage;
    source = path.join(output, image);
  }
  const destination = path.join(downloads, image);
  yield* run("hdiutil", ["verify", source]);
  yield* fs.makeDirectory(downloads, { recursive: true });
  yield* fs.copyFile(source, destination);
  yield* Console.log(`Saved ${destination}`);
  yield* run("open", ["-R", destination]);
});

if (import.meta.main) {
  const command = Command.make(
    "build-local-mac",
    {
      localSign: Flag.Boolean("local-sign").pipe(
        Flag.withDefault(false),
        Flag.withDescription(
          "Sign the local .app with a persistent self-signed certificate in ~/.tplus/local-codesign.keychain-db.",
        ),
      ),
    },
    ({ localSign }) => buildLocalMac({ localSign }).pipe(Effect.scoped),
  );
  Command.run(command, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
