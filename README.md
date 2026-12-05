# V A U L T O R A

Your digital life. Secured.

**Beta pre-release 1.2.0-beta.1.** [Download the Windows x64 ZIP](https://github.com/printroutz-prog/vaultora/releases/tag/v1.2.0-beta.1), extract it, and open `Vaultora.exe`.

Choose **Set up a PIN** below the master passphrase button to enable quick unlock for your current Windows account. The app requires your master passphrase to set, change, or remove a PIN. After five incorrect entries, use your passphrase to unlock and set up a new PIN. Encrypted backups open with your master passphrase.

Open **Vaultora.lnk** in this folder, or run **release\Vaultora-win32-x64\Vaultora.exe**. The Windows x64 build runs directly from its release folder. Keep the files next to the executable together.

## Getting started

1. Choose a master passphrase of at least 14 characters. Keep a copy somewhere safe. Every named vault in your collection shares this passphrase.
2. Choose **New vault** to make a collection such as Google, Fortnite, or Work. Use a vault's settings button to rename or recolor it.
3. Choose **Add account** and select **Login** or **Gaming account**. The gaming card stores platform, skins, V-Bucks, rare skins, account health, and status. You maintain these details locally. Claiming an account changes its local status.
4. Search by account, username, website, or vault. Star frequently used accounts. Use **Edit account** to move one between vaults.

| Shortcut | Action |
| --- | --- |
| Ctrl + K | Search the current view |
| Ctrl + N | Add an account |
| Ctrl + L | Lock the collection |
| Escape | Close the current dialog |

## More ways to manage entries

- Choose **Add entry** for a login, gaming account, secure note, or recovery codes. Add tags and custom text or hidden fields in the editor.
- Combine filters for vault, entry type, tags, favorites, update date, password checks, and gaming status. Click a tag on an entry to filter by it.
- Use **Duplicate entry** to start from a copy, or **Import CSV** to map columns and preview a batch of logins. Vaultora skips duplicate and invalid rows by default. The preview displays row numbers and statuses.
- Vaultora reads backups from the previous beta. Once a collection saves extended entry fields, it requires this beta or newer. Keep a pre-upgrade backup if you need to reopen it in an earlier build.

## Storage and backups

Vaultora encrypts credentials, notes, vault names, game details, and account history together in `%APPDATA%\Vaultora\collection.vaultora`. Each save uses AES-256-GCM and a fresh random nonce. A 16-byte random salt and scrypt (N = 131072, r = 8, p = 1) derive the encryption key from your passphrase. The master passphrase cannot be reset. Account history records changes without retaining previous password values.

Choose **Encrypted backup** in the sidebar and save the file somewhere separate from this computer. On a fresh installation, choose **Restore an encrypted backup** on the setup screen and enter the backup's master passphrase. Vaultora verifies the backup before installing it. Machine-local storage means backups reflect the time you created them.

Vaultora locks after five minutes without app activity, when Windows locks or suspends, and when the app closes. Revealed credentials hide after 15 seconds or when the window loses focus. Copied credentials clear from the active clipboard after 30 seconds or on lock if the clipboard still contains the copied text. Windows clipboard history, cloud clipboard, and third-party clipboard managers can retain separate copies. Turn those features off if you want to avoid that.

The dashboard's short-password check flags accounts with fewer than 12 characters. The reuse check counts every account sharing the same password. Updating a password in Vaultora updates the saved credential. Use the account provider's password-change flow to change the actual password.

## Source

Use Node.js 24 and npm on Windows. Run `npm ci`, then `npm start` for development. Run `npm test` for the vault tests and `node tests/ui.cjs` for a desktop workflow test using temporary profiles. Run `npm run build` to rebuild the local Windows package.

The release uses a sandboxed renderer, context isolation, a local-only application protocol, and a validated IPC interface. The packaged Electron runtime verifies the app archive and disables Node debugging and RunAsNode. This is a custom, unsigned local build. It has not undergone an independent security audit.
