import Foundation

@main
struct VaultSmoke {
    static func main() throws {
        let passphrase = "test-only local passphrase"
        let pin = "01234567"
        let salt = VaultCrypto.newSalt()
        let key = try VaultCrypto.derive(passphrase: passphrase, pin: pin, salt: salt)
        let entry = Login(title: "Synthetic login", username: "tester", password: "never-a-real-credential")
        let encrypted = try VaultCrypto.encrypt([entry], using: key, salt: salt)
        let next = try VaultCrypto.encrypt([entry], using: key, salt: salt)
        let opened = try VaultCrypto.decrypt(encrypted, using: key)
        precondition(opened == [entry])
        precondition(encrypted != next)
        precondition(encrypted.range(of: Data(entry.password.utf8)) == nil)

        for (phrase, digits) in [(passphrase, "01234568"), ("different test passphrase", pin)] {
            let wrong = try VaultCrypto.derive(passphrase: phrase, pin: digits, salt: salt)
            precondition((try? VaultCrypto.decrypt(encrypted, using: wrong)) == nil)
        }
        var tampered = encrypted
        tampered[tampered.count - 1] ^= 1
        precondition((try? VaultCrypto.decrypt(tampered, using: key)) == nil)
        print("Native vault crypto round trip, nonce, wrong credentials, and tamper detection passed.")
    }
}
