import SwiftUI
import UniformTypeIdentifiers
import UIKit

@main
struct VaultoraApp: App {
    var body: some Scene {
        WindowGroup {
            VaultRoot()
                .preferredColorScheme(.dark)
        }
    }
}

struct VaultRoot: View {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var vault = VaultStore()

    var body: some View {
        Group {
            if vault.unlocked {
                VaultLibrary(vault: vault)
            } else {
                VaultAccess(vault: vault)
            }
        }
        .tint(.purple)
        .overlay {
            if scenePhase != .active { Color.black.ignoresSafeArea().accessibilityHidden(true) }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { vault.lock() }
        }
    }
}

struct BetaBadge: View {
    var body: some View {
        Text("Beta pre-release")
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 10).padding(.vertical, 5)
            .background(.purple.opacity(0.23), in: Capsule())
            .overlay(Capsule().strokeBorder(.purple.opacity(0.45)))
    }
}

struct VaultAccess: View {
    @ObservedObject var vault: VaultStore
    @State private var passphrase = ""
    @State private var pin = ""
    @State private var confirmation = ""
    @State private var repeatedPhrase = ""
    @State private var restore: Data?
    @State private var choosingFile = false

    private var creating: Bool { !vault.exists && restore == nil }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 19) {
                HStack {
                    Label("VAULTORA", systemImage: "lock.diamond")
                        .font(.headline).tracking(3)
                    Spacer(minLength: 14)
                    BetaBadge()
                }
                Text(vault.exists ? "Unlock your vault" : restore == nil ? "Create your vault" : "Open your backup")
                    .font(.largeTitle.bold())
                    .accessibilityAddTraits(.isHeader)
                Text(creating
                     ? "Choose a master passphrase and an 8–12 digit PIN. Both are required to reopen your vault."
                     : "Enter your master passphrase and PIN.")
                    .foregroundStyle(.secondary)
                SecureField("Master passphrase", text: $passphrase)
                    .textContentType(creating ? .newPassword : .password)
                if creating {
                    SecureField("Confirm master passphrase", text: $repeatedPhrase)
                        .textContentType(.newPassword)
                }
                SecureField("PIN", text: $pin)
                    .keyboardType(.numberPad)
                if creating {
                    SecureField("Confirm PIN", text: $confirmation)
                        .keyboardType(.numberPad)
                }
                if let message = vault.message {
                    Text(message).font(.footnote).foregroundStyle(.pink)
                }
                Button {
                    open()
                } label: {
                    HStack {
                        if vault.busy { ProgressView().tint(.white) }
                        Text(vault.busy ? "Opening…" : creating ? "Create encrypted vault" : "Unlock vault")
                        Spacer()
                        Image(systemName: "lock.open")
                    }.frame(minHeight: 34)
                }
                .buttonStyle(.borderedProminent)
                .disabled(vault.busy || passphrase.isEmpty || pin.isEmpty)
                if !vault.exists {
                    Button(restore == nil ? "Open an iPad backup" : "Start with a new vault") {
                        if restore == nil { choosingFile = true }
                        else { restore = nil; vault.message = nil }
                    }.disabled(vault.busy)
                }
                Text("Encrypted on this iPad").font(.footnote).foregroundStyle(.secondary)
            }
            .textFieldStyle(.roundedBorder)
            .padding(30)
            .frame(maxWidth: 490)
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 24))
            .padding(24)
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(alignment: .center) {
            GeometryReader { geometry in
                if let url = Bundle.module.url(forResource: "winter-alpine", withExtension: "jpg"),
                   let image = UIImage(contentsOfFile: url.path) {
                    Image(uiImage: image).resizable().scaledToFill()
                        .frame(width: geometry.size.width, height: geometry.size.height)
                        .clipped()
                } else {
                    LinearGradient(colors: [.indigo, .black], startPoint: .topLeading, endPoint: .bottomTrailing)
                }
            }.ignoresSafeArea().accessibilityHidden(true)
        }
        .fileImporter(isPresented: $choosingFile, allowedContentTypes: [.data]) { result in
            do {
                let url = try result.get()
                let accessed = url.startAccessingSecurityScopedResource()
                defer { if accessed { url.stopAccessingSecurityScopedResource() } }
                restore = try VaultStore.readEncrypted(url)
                vault.message = nil
            } catch {
                vault.message = error.localizedDescription
            }
        }
        .onDisappear {
            passphrase = ""; pin = ""; confirmation = ""; repeatedPhrase = ""
        }
    }

    private func open() {
        if creating && (passphrase != repeatedPhrase || pin != confirmation) {
            vault.message = "The passphrase or PIN confirmation doesn’t match."
            return
        }
        let secret = passphrase
        let localPIN = pin
        passphrase = ""; pin = ""; confirmation = ""; repeatedPhrase = ""
        Task { await vault.unlock(passphrase: secret, pin: localPIN, recovery: restore) }
    }
}

struct EncryptedBackup: FileDocument {
    static var readableContentTypes: [UTType] { [.data] }
    var bytes: Data

    init(bytes: Data) { self.bytes = bytes }

    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents else { throw VaultFailure.invalidFile }
        bytes = data
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: bytes)
    }
}
