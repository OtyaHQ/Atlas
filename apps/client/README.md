# Retained legacy Atlas Android source

Atlas is now a web-only private company workspace. This Flutter project is retained for historical compatibility, source regression tests and recovery evidence; it is not a current APK release target. Otya Client is the sole planned new Android application, separate from this package and the retired Omy Play product.

Do not generate, sign, publish or distribute a new Atlas APK. Do not remove source, existing installation identifiers, secure-storage compatibility or historical release records before verified migration and recovery acceptance. The canonical browser workspace and private OPoint API continue to use the same OID and server-side membership/branch checks.

For retained code checks only (Flutter 3.50.0):

```sh
cd apps/client
flutter pub get --enforce-lockfile
dart format --output=none --set-exit-if-changed lib test
flutter analyze --fatal-infos
flutter test
```

See [Atlas transition](../../docs/ATLAS_TRANSITION.md).
