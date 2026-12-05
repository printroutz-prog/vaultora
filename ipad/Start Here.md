# Vaultora for iPad · Native beta

Create an independent encrypted vault on iPad and save, edit, search, and copy passwords offline. Choose a master passphrase and an 8–12 digit PIN. Both credentials are required to open the vault and its iPad backups.

## Run on iPad for free

1. Install Apple’s free [Swift Playground](https://developer.apple.com/swift-playground/) app on an iPad running iPadOS 17 or later.
2. Extract the ZIP in Files. Open Swift Playground, tap **Browse**, and select **Vaultora.swiftpm**.
3. Tap **Run**. Create a vault and choose **Add password**. For a local test, use sample credentials until you have checked that locking, relaunching, and exporting a backup all work on your device.
4. Keep the playground project. Open it and tap **Run** again to return to your vault.

This package is a Swift Playground project running a native SwiftUI app. To install a separate Home Screen app from a Mac, open the project in Xcode and run it on a connected iPad using your Apple Account’s Personal Team. Free personal provisioning expires after seven days and requires rebuilding and reinstalling. Apple’s developer membership is required for its normal distribution routes such as TestFlight.

## Encrypted storage

Vaultora encrypts the local vault with AES-256-GCM and a key derived from both credentials with PBKDF2-SHA-256. The local file also uses iPadOS file protection. Vaultora locks when sent to the background. The native beta stores its own vault and uses a separate encrypted iPad backup format.

Use **Vault options** → **Save encrypted backup** to save a copy in Files. On a fresh install, choose **Open an iPad backup**. Keep a backup before deleting or moving the playground, and keep both credentials somewhere safe. This beta stores logins locally on each iPad.

[Apple’s Swift Playground guide](https://developer.apple.com/documentation/swift-playgrounds) · [Personal Team device testing](https://developer.apple.com/help/account/basics/about-your-developer-account)
