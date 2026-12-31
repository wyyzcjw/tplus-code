import { describe, expect, it } from "vite-plus/test";

import {
  parseCodesignIdentityHash,
  resolveLocalCodesignKeychainPath,
} from "./local-mac-codesign.ts";

describe("local-mac-codesign", () => {
  it("resolves keychain path inside ~/.tplus", () => {
    expect(resolveLocalCodesignKeychainPath("/Users/alice", (...parts) => parts.join("/"))).toBe(
      "/Users/alice/.tplus/local-codesign.keychain-db",
    );
  });

  it("parses the 40-character SHA-1 hash for the local certificate", () => {
    const output = [
      '  1) 0123456789ABCDEF0123456789ABCDEF01234567 "Apple Development: Other"',
      '  2) abcdef0123456789abcdef0123456789abcdef01 "TPlus Code Local Dev"',
      "     2 valid identities found",
    ].join("\n");
    expect(parseCodesignIdentityHash(output)).toBe("ABCDEF0123456789ABCDEF0123456789ABCDEF01");
    expect(parseCodesignIdentityHash("0 valid identities found")).toBeNull();
  });
});
