import Foundation
import CryptoKit
import CommonCrypto

struct Login: Codable, Equatable, Identifiable, Sendable {
    var id = UUID()
    var title = ""
    var username = ""
    var password = ""
    var website = ""
    var notes = ""
    var updated = Date()
}

enum VaultFailure: LocalizedError {
    case invalidCredentials, invalidFile, incorrectUnlock, cannotDerive, tooLarge

    var errorDescription: String? {
        switch self {
        case .invalidCredentials: return "Use a master passphrase of at least 14 characters and a PIN of 8–12 digits."
        case .invalidFile: return "Choose a valid Vaultora for iPad backup."
        case .incorrectUnlock: return "Couldn't unlock. Check your master passphrase and PIN."
        case .cannotDerive: return "This device couldn't prepare the vault key."
        case .tooLarge: return "The vault exceeds its 16 MB storage limit."
        }
    }
}

enum VaultCrypto {
    static let maximumSize = 16 * 1024 * 1024
    private static let header = Data("VAULTORA-IPAD-1".utf8)
    private static let saltSize = 16
    private static let iterations: UInt32 = 600_000

    static func newSalt() -> Data {
        var random = SystemRandomNumberGenerator()
        return Data((0..<saltSize).map { _ in UInt8.random(in: .min ... .max, using: &random) })
    }

    static func derive(passphrase: String, pin: String, salt: Data) throws -> SymmetricKey {
        guard (14...1024).contains(passphrase.count),
              !passphrase.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              (8...12).contains(pin.utf8.count),
              pin.utf8.allSatisfy({ (48...57).contains($0) }),
              salt.count == saltSize else {
            throw VaultFailure.invalidCredentials
        }
        var input = try JSONEncoder().encode(["vaultora-ipad-v1", passphrase, pin])
        defer { input.resetBytes(in: input.startIndex..<input.endIndex) }
        var output = Data(count: 32)
        defer { output.resetBytes(in: output.startIndex..<output.endIndex) }
        let inputLength = input.count
        let outputLength = output.count
        let result = input.withUnsafeBytes { password in
            salt.withUnsafeBytes { saltBytes in
                output.withUnsafeMutableBytes { key in
                    CCKeyDerivationPBKDF(
                        CCPBKDFAlgorithm(kCCPBKDF2),
                        password.bindMemory(to: Int8.self).baseAddress, inputLength,
                        saltBytes.bindMemory(to: UInt8.self).baseAddress, salt.count,
                        CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), iterations,
                        key.bindMemory(to: UInt8.self).baseAddress, outputLength
                    )
                }
            }
        }
        guard result == kCCSuccess else { throw VaultFailure.cannotDerive }
        return SymmetricKey(data: output)
    }

    static func salt(in file: Data) throws -> Data {
        guard file.count <= maximumSize, file.count > header.count + saltSize + 28,
              file.prefix(header.count) == header else { throw VaultFailure.invalidFile }
        return Data(file.dropFirst(header.count).prefix(saltSize))
    }

    static func encrypt(_ entries: [Login], using key: SymmetricKey, salt: Data) throws -> Data {
        var clear = try JSONEncoder().encode(entries)
        defer { clear.resetBytes(in: clear.startIndex..<clear.endIndex) }
        let prefix = header + salt
        let sealed = try AES.GCM.seal(clear, using: key, authenticating: prefix)
        guard let bytes = sealed.combined else { throw VaultFailure.invalidFile }
        let file = prefix + bytes
        guard file.count <= maximumSize else { throw VaultFailure.tooLarge }
        return file
    }

    static func decrypt(_ file: Data, using key: SymmetricKey) throws -> [Login] {
        let offset = header.count + (try salt(in: file)).count
        do {
            let box = try AES.GCM.SealedBox(combined: file.dropFirst(offset))
            var clear = try AES.GCM.open(box, using: key, authenticating: file.prefix(offset))
            defer { clear.resetBytes(in: clear.startIndex..<clear.endIndex) }
            let entries = try JSONDecoder().decode([Login].self, from: clear)
            guard Set(entries.map(\.id)).count == entries.count, entries.allSatisfy(isValid) else {
                throw VaultFailure.invalidFile
            }
            return entries
        } catch { throw VaultFailure.incorrectUnlock }
    }

    static func isValid(_ item: Login) -> Bool {
        !item.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty &&
        !item.password.isEmpty && item.title.count <= 160 && item.username.count <= 1024 &&
        item.password.count <= 4096 && item.website.count <= 2048 && item.notes.count <= 8192
    }
}
