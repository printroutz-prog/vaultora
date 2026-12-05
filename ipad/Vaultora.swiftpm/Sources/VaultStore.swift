import SwiftUI
import Foundation
import CryptoKit

@MainActor
final class VaultStore: ObservableObject {
    @Published private(set) var entries: [Login] = []
    @Published private(set) var unlocked = false
    @Published private(set) var busy = false
    @Published private(set) var exists = false
    @Published var message: String?

    private let file: URL
    private var key: SymmetricKey?
    private var salt: Data?
    private var attempt = UUID()

    init() {
        file = URL.applicationSupportDirectory.appending(path: "Vaultora").appending(path: "Encrypted.vaultoraipad")
        exists = FileManager.default.fileExists(atPath: file.path)
    }

    func lock() {
        attempt = UUID()
        busy = false
        entries = []
        key = nil
        salt = nil
        unlocked = false
    }

    func unlock(passphrase: String, pin: String, recovery: Data? = nil) async {
        guard !busy, !unlocked else { return }
        message = nil
        busy = true
        let request = attempt
        let isNew = !exists
        let location = file
        let result = await Task.detached(priority: .userInitiated) {
            Result {
                let stored: Data?
                if let recovery { stored = recovery }
                else if isNew { stored = nil }
                else { stored = try Self.readEncrypted(location) }
                let salt = try stored.map { try VaultCrypto.salt(in: $0) } ?? VaultCrypto.newSalt()
                let key = try VaultCrypto.derive(passphrase: passphrase, pin: pin, salt: salt)
                let entries = try stored.map { try VaultCrypto.decrypt($0, using: key) } ?? []
                let initialFile = isNew ? try VaultCrypto.encrypt(entries, using: key, salt: salt) : nil
                return (entries, salt, key, initialFile)
            }
        }.value
        guard attempt == request else { return }
        busy = false
        do {
            let (opened, salt, key, initialFile) = try result.get()
            if let initialFile {
                guard !FileManager.default.fileExists(atPath: file.path) else { throw VaultFailure.invalidFile }
                try write(initialFile)
            }
            self.salt = salt
            self.key = key
            self.entries = opened
            exists = true
            unlocked = true
        } catch {
            message = error.localizedDescription
        }
    }

    func save(_ draft: Login) -> Bool {
        var draft = draft
        draft.title = draft.title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard VaultCrypto.isValid(draft) else {
            message = "Enter a title and password. Check the field lengths."
            return false
        }
        draft.updated = .now
        var replacement = entries
        if let index = replacement.firstIndex(where: { $0.id == draft.id }) {
            replacement[index] = draft
        } else {
            replacement.insert(draft, at: 0)
        }
        return persist(replacement)
    }

    func delete(id: UUID) { _ = persist(entries.filter { $0.id != id }) }

    private func persist(_ replacement: [Login]) -> Bool {
        guard unlocked, let key, let salt else { return false }
        do {
            try write(VaultCrypto.encrypt(replacement, using: key, salt: salt))
            entries = replacement
            return true
        } catch {
            message = error.localizedDescription
            return false
        }
    }

    func encryptedBackup() throws -> Data {
        guard unlocked else { throw VaultFailure.invalidFile }
        return try Self.readEncrypted(file)
    }

    nonisolated static func readEncrypted(_ source: URL) throws -> Data {
        let handle = try FileHandle(forReadingFrom: source)
        defer { try? handle.close() }
        let bytes = try handle.read(upToCount: VaultCrypto.maximumSize + 1) ?? Data()
        _ = try VaultCrypto.salt(in: bytes)
        return bytes
    }

    private func write(_ ciphertext: Data) throws {
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try ciphertext.write(to: file, options: [.atomic, .completeFileProtection])
    }
}
