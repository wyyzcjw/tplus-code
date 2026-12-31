import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

export const LOCAL_CODESIGN_CERT_NAME = "TPlus Code Local Dev";
const LOCAL_CODESIGN_KEYCHAIN_FILE = "local-codesign.keychain-db";
const LOCAL_CODESIGN_KEYCHAIN_PASSWORD = "tplus-code-local-dev";

export class LocalCodesignError extends Schema.TaggedError<LocalCodesignError>()(
  "LocalCodesignError",
  {
    message: Schema.String,
  },
) {}

export function resolveLocalCodesignKeychainPath(
  homeDir: string,
  pathJoin: (...parts: string[]) => string,
): string {
  return pathJoin(homeDir, ".tplus", LOCAL_CODESIGN_KEYCHAIN_FILE);
}

/** Extracts the 40-char SHA-1 identity hash from `security find-identity -p codesigning` output. */
export function parseCodesignIdentityHash(
  output: string,
  certName = LOCAL_CODESIGN_CERT_NAME,
): string | null {
  for (const line of output.split(/\r?\n/u)) {
    if (!line.includes(`"${certName}"`)) continue;
    const match = /\b([0-9A-Fa-f]{40})\b/u.exec(line);
    if (match?.[1]) return match[1].toUpperCase();
  }
  return null;
}

const runChecked = Effect.fn("localMacCodesign.runChecked")(function* (
  command: string,
  args: ReadonlyArray<string>,
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const child = yield* spawner.spawn(
    ChildProcess.make(command, [...args], {
      stdout: "pipe",
      stderr: "pipe",
    }),
  );
  const [stdout, stderr, exitCode] = yield* Effect.all(
    [
      Stream.mkString(Stream.decodeText(child.stdout)),
      Stream.mkString(Stream.decodeText(child.stderr)),
      child.exitCode,
    ],
    { concurrency: "unbounded" },
  );
  if (Number(exitCode) !== 0) {
    return yield* new LocalCodesignError({
      message: `${command} ${args.join(" ")} failed (${exitCode}): ${stderr.trim() || stdout.trim()}`,
    });
  }
  return stdout;
});

/**
 * Ensures a stable per-machine self-signed code signing identity in an isolated keychain
 * (`~/.tplus/local-codesign.keychain-db`) so macOS preserves permissions across local rebuilds.
 */
export const ensureLocalMacSigningIdentity = Effect.fn("ensureLocalMacSigningIdentity")(function* (
  homeDir: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const tplusDir = path.join(homeDir, ".tplus");
  const keychainPath = resolveLocalCodesignKeychainPath(homeDir, (...parts) => path.join(...parts));
  const exists = yield* fs.exists(keychainPath);

  if (!exists) {
    yield* fs.makeDirectory(tplusDir, { recursive: true });
    const tempDir = yield* fs.makeTempDirectoryScoped({ prefix: "tplus-local-cert-" });
    const configPath = path.join(tempDir, "cert.cnf");
    const keyPath = path.join(tempDir, "key.pem");
    const certPath = path.join(tempDir, "cert.pem");
    const p12Path = path.join(tempDir, "identity.p12");
    yield* fs.writeFileString(
      configPath,
      [
        "[req]",
        "distinguished_name=dn",
        "x509_extensions=v3",
        "prompt=no",
        "[dn]",
        `CN=${LOCAL_CODESIGN_CERT_NAME}`,
        "[v3]",
        "basicConstraints=critical,CA:false",
        "keyUsage=critical,digitalSignature",
        "extendedKeyUsage=critical,codeSigning",
        "",
      ].join("\n"),
    );
    yield* runChecked("/usr/bin/openssl", [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "3650",
      "-config",
      configPath,
      "-keyout",
      keyPath,
      "-out",
      certPath,
    ]);
    yield* runChecked("/usr/bin/openssl", [
      "pkcs12",
      "-export",
      "-name",
      LOCAL_CODESIGN_CERT_NAME,
      "-inkey",
      keyPath,
      "-in",
      certPath,
      "-out",
      p12Path,
      "-passout",
      `pass:${LOCAL_CODESIGN_KEYCHAIN_PASSWORD}`,
    ]);
    yield* runChecked("security", [
      "create-keychain",
      "-p",
      LOCAL_CODESIGN_KEYCHAIN_PASSWORD,
      keychainPath,
    ]);
    yield* runChecked("security", [
      "unlock-keychain",
      "-p",
      LOCAL_CODESIGN_KEYCHAIN_PASSWORD,
      keychainPath,
    ]);
    yield* runChecked("security", [
      "import",
      p12Path,
      "-k",
      keychainPath,
      "-P",
      LOCAL_CODESIGN_KEYCHAIN_PASSWORD,
      "-T",
      "/usr/bin/codesign",
    ]);
    yield* runChecked("security", [
      "set-key-partition-list",
      "-S",
      "apple-tool:,apple:,codesign:",
      "-s",
      "-k",
      LOCAL_CODESIGN_KEYCHAIN_PASSWORD,
      keychainPath,
    ]).pipe(Effect.ignore);
    yield* fs.chmod(keychainPath, 0o600);
  }

  yield* runChecked("security", [
    "unlock-keychain",
    "-p",
    LOCAL_CODESIGN_KEYCHAIN_PASSWORD,
    keychainPath,
  ]);
  const identities = yield* runChecked("security", [
    "find-identity",
    "-p",
    "codesigning",
    keychainPath,
  ]);
  const identityHash = parseCodesignIdentityHash(identities);
  if (!identityHash) {
    return yield* new LocalCodesignError({
      message: `Could not find ${LOCAL_CODESIGN_CERT_NAME} in ${keychainPath}.`,
    });
  }
  return {
    keychainPath,
    identityHash,
    certificateName: LOCAL_CODESIGN_CERT_NAME,
  };
});

export const signLocalMacAppBundle = Effect.fn("signLocalMacAppBundle")(function* (input: {
  readonly appPath: string;
  readonly homeDir: string;
}) {
  const identity = yield* ensureLocalMacSigningIdentity(input.homeDir);
  yield* runChecked("codesign", [
    "--force",
    "--deep",
    "--keychain",
    identity.keychainPath,
    "--sign",
    identity.identityHash,
    input.appPath,
  ]);
  yield* runChecked("codesign", ["--verify", "--deep", input.appPath]);
  return identity;
});
