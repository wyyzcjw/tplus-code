# TPlus Code brand icons

All channels use [the supplied glossy T+ artwork](codeplus/source.png). Keep its transparent canvas for Linux and web. macOS, iOS and Apple touch icons use the tile without the transparent margin. Finder can shrink padded ICNS artwork onto a second rounded background. The [matching vector mark](codeplus/logo.svg) supplies the silhouette for Android and monochrome surfaces.

Run `vp run icons:export` to regenerate the tracked renditions, including the desktop launcher copies, public web assets, mobile launch screens and Icon Composer PNG layers. Run `vp run icons:export:android` for just the Android images. The scripts use the workspace version of Sharp.

If the source artwork changes, review the tile and glyph bounds in [the exporter](../scripts/export-brand-icons.ts) against the new image. Keep the mobile welcome animation and splash frame aligned. Mirror changes to the vector path in the template icons and wordmark components checked by the branding guard.

Run `vp run icons:check` for a read-only comparison of generated files and `vp run plus:check-branding` for brand references and wordmarks.

## macOS 26+ asset catalog (`Assets.car`)

Desktop builds bundle `codeplus/Assets.car` (mirrored to `prod/Assets.car` and `nightly/Assets.car`), which macOS 26 and newer prefer over `icon.icns` in the Dock. After changing `codeplus/app-icon.icon`, recompile it with Xcode 26+ and mirror the catalog:

```sh
TMP=$(mktemp -d)
xcrun actool assets/codeplus/app-icon.icon --compile "$TMP" --app-icon app-icon \
  --output-partial-info-plist /dev/null --target-device mac --platform macosx \
  --minimum-deployment-target 26.0
cp "$TMP/Assets.car" assets/codeplus/Assets.car
cp "$TMP/Assets.car" assets/prod/Assets.car
cp "$TMP/Assets.car" assets/nightly/Assets.car
rm -rf "$TMP"
```
