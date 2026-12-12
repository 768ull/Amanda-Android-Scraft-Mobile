# Amandi Android

This repository builds one Android app containing the three original Scratch 3 projects.

- Kotlin Android activity with a three-game selection menu.
- Each original project is packaged at build time into a self-contained HTML player by the pinned TurboWarp Packager.
- The generated players are included in the APK and loaded from AndroidX WebViewAssetLoader. Project media and Scratch-compatible runtime files are local.
- The launcher icon uses the original Amandi logo embedded in all three Scratch projects.
- The Android activity is locked to landscape and uses immersive full-screen mode.
- The source projects have click/touch interactions and no keyboard movement hats. No artificial D-pad or joystick is added.
- Scratch ask-and-wait prompts use the Android soft keyboard.

## Network use

The Scratch project players and media are packaged locally. The projects use Scratch Text to Speech, which requests synthesized speech from Scratch's HTTPS synthesis service. Internet is required for those spoken lines. Other local project interactions and bundled media do not require a hosted game page.

## Release signing

The GitHub Actions workflow expects these repository secrets:
- RELEASE_KEYSTORE_BASE64
- RELEASE_STORE_PASSWORD
- RELEASE_KEY_ALIAS
- RELEASE_KEY_PASSWORD

The workflow decodes the keystore only on the temporary runner, validates the keystore and alias, aligns the unsigned APK, signs V1/V2/V3/V4, verifies the APK and uploads the APK plus its V4 idsig file as an artifact. Secret values and keystore material are not committed.

Version 1.0.1 increments versionCode to 2 and keeps the same applicationId and signing-key configuration as version 1.0.0, so it can update that installation when signed with the same keystore.

Keep the same keystore for every update to this app. Increment the Android versionCode for future releases. A different signing key cannot update an already-installed APK signed with the original key.
