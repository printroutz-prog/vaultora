// swift-tools-version: 5.9
import PackageDescription
import AppleProductTypes

let package = Package(
    name: "Vaultora",
    platforms: [.iOS("17.0")],
    products: [
        .iOSApplication(
            name: "Vaultora",
            targets: ["VaultoraApp"],
            bundleIdentifier: "com.vaultoravault.ipadbeta",
            displayVersion: "0.1.0",
            bundleVersion: "1",
            appIcon: .asset("AppIcon"),
            accentColor: .presetColor(.purple),
            supportedDeviceFamilies: [.pad],
            supportedInterfaceOrientations: [.portrait, .landscapeLeft, .landscapeRight, .portraitUpsideDown(.when(deviceFamilies: [.pad]))]
        )
    ],
    targets: [
        .executableTarget(name: "VaultoraApp", path: "Sources", resources: [.process("Media")])
    ]
)
