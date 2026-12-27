import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Argument from "effect/cli/Argument";
import * as Command from "effect/cli/Command";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

const Autolinking = Schema.fromJsonString(
  Schema.Struct({
    modules: Schema.Array(
      Schema.Struct({
        debugOnly: Schema.optional(Schema.Boolean),
        modules: Schema.Array(Schema.Struct({ class: Schema.String })),
      }),
    ),
  }),
);

const decodeAutolinking = Schema.decodeEffect(Autolinking);

class InvalidIpa extends Schema.TaggedError<InvalidIpa>()("InvalidIpa", {
  message: Schema.String,
}) {}

export const verifyPlusIpa = Effect.fn("verifyPlusIpa")(function* (ipa: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const cwd = yield* path.fromFileUrl(new URL("../apps/mobile", import.meta.url));
  const manifest = yield* spawner.string(
    ChildProcess.make(
      "node_modules/.bin/expo-modules-autolinking",
      ["resolve", "--platform", "apple", "--json"],
      { cwd },
    ),
  );
  const { modules } = yield* decodeAutolinking(manifest);
  const required = modules
    .filter((m) => !m.debugOnly)
    .flatMap((m) => m.modules.map((c) => c.class));
  if (!required.length)
    return yield* new InvalidIpa({ message: "No release Expo modules resolved" });
  const stage = yield* fs.makeTempDirectoryScoped({ prefix: "tplus-verify-" });
  const entries = (yield* spawner.string(ChildProcess.make("unzip", ["-Z1", ipa]))).split("\n");
  const plists = entries.filter((entry) => /^Payload\/[^/]+\.app\/Info\.plist$/.test(entry));
  const plist = plists[0];
  if (plists.length !== 1 || !plist)
    return yield* new InvalidIpa({ message: "Expected one iOS app bundle" });
  const extract = Effect.fn("verifyPlusIpa.extract")(function* (entry: string) {
    const code = yield* spawner.exitCode(
      ChildProcess.make("unzip", ["-qj", ipa, entry, "-d", stage]),
    );
    if (code !== 0) return yield* new InvalidIpa({ message: `Cannot extract ${entry}` });
    return path.join(stage, path.basename(entry));
  });
  const info = yield* extract(plist);
  const executable = (yield* spawner.string(
    ChildProcess.make("plutil", ["-extract", "CFBundleExecutable", "raw", info]),
  )).trim();
  if (!executable || executable !== path.basename(executable))
    return yield* new InvalidIpa({ message: "Invalid app executable" });
  const binaries = [
    path.join(path.dirname(plist), executable),
    ...entries.filter((entry) =>
      /^Payload\/[^/]+\.app\/Frameworks\/([^/]+)\.framework\/\1$/.test(entry),
    ),
  ];
  const missing = new Set(required);
  for (const entry of binaries) {
    const binary = yield* extract(entry);
    const names = yield* spawner.string(ChildProcess.make("strings", [binary]));
    for (const name of names.split("\n")) missing.delete(name);
    if (!missing.size) break;
  }
  if (missing.size)
    return yield* new InvalidIpa({ message: `Missing Expo classes: ${[...missing].join(", ")}` });
  yield* Console.log(`Verified ${required.length} Expo classes in ${ipa}`);
});

if (import.meta.main) {
  const command = Command.make("verify-plus-ipa", { ipa: Argument.String("ipa") }, ({ ipa }) =>
    Effect.scoped(verifyPlusIpa(ipa)),
  );
  Command.run(command, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
