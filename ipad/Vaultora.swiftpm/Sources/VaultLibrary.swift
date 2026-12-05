import SwiftUI
import UIKit
import UniformTypeIdentifiers

struct VaultLibrary: View {
    @ObservedObject var vault: VaultStore
    @State private var selection: UUID?
    @State private var search = ""
    @State private var editor: Login?
    @State private var pendingDelete: Login?
    @State private var backup: EncryptedBackup?
    @State private var exporting = false

    private var visible: [Login] {
        let query = search.trimmingCharacters(in: .whitespacesAndNewlines)
        let sorted = vault.entries.sorted { $0.updated > $1.updated }
        guard !query.isEmpty else { return sorted }
        return sorted.filter {
            [$0.title, $0.username, $0.website].contains { $0.localizedCaseInsensitiveContains(query) }
        }
    }

    var body: some View {
        NavigationSplitView {
            List(visible, selection: $selection) { entry in
                NavigationLink(value: entry.id) {
                    Label {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(entry.title).lineLimit(1)
                            if !entry.username.isEmpty {
                                Text(entry.username).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                            }
                        }
                    } icon: {
                        Image(systemName: "key").foregroundStyle(.purple)
                    }
                }
            }
            .overlay {
                if visible.isEmpty {
                    ContentUnavailableView(
                        search.isEmpty ? "No passwords saved" : "No matching passwords",
                        systemImage: search.isEmpty ? "lock" : "magnifyingglass",
                        description: Text(search.isEmpty ? "Use Add password to save your first login." : "Try another search.")
                    )
                    .allowsHitTesting(false)
                }
            }
            .searchable(text: $search, prompt: "Find a login")
            .navigationTitle("Your vault")
            .safeAreaInset(edge: .bottom) {
                HStack {
                    Text("VAULTORA").font(.caption.weight(.semibold)).tracking(2)
                    Spacer()
                    BetaBadge()
                }
                .padding()
                .background(.bar)
            }
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button { editor = Login() } label: {
                        Label("Add password", systemImage: "plus")
                    }
                    Menu {
                        Button("Save encrypted backup", systemImage: "square.and.arrow.up", action: beginExport)
                        Button("Lock vault", systemImage: "lock", action: vault.lock)
                    } label: { Label("Vault options", systemImage: "ellipsis.circle") }
                }
            }
        } detail: {
            if let entry = vault.entries.first(where: { $0.id == selection }) {
                LoginDetail(entry: entry, edit: { editor = entry }, delete: { pendingDelete = entry })
                    .id(entry.id)
            } else {
                ContentUnavailableView(
                    "Vaultora",
                    systemImage: "lock.shield",
                    description: Text("Select a saved login or add a password.")
                )
            }
        }
        .sheet(item: $editor) { entry in
            LoginEditor(entry: entry, isNew: !vault.entries.contains(where: { $0.id == entry.id }), save: vault.save)
        }
        .confirmationDialog(
            "Delete this login?",
            isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
            titleVisibility: .visible,
            presenting: pendingDelete
        ) { entry in
            Button("Delete login", role: .destructive) {
                vault.delete(id: entry.id)
                if selection == entry.id { selection = nil }
                pendingDelete = nil
            }
        } message: { entry in
            Text("“\(entry.title)” will be removed from this vault.")
        }
        .alert("Vaultora", isPresented: Binding(
            get: { vault.message != nil },
            set: { if !$0 { vault.message = nil } }
        )) {
            Button("OK") { vault.message = nil }
        } message: {
            Text(vault.message ?? "")
        }
        .fileExporter(
            isPresented: $exporting,
            document: backup,
            contentType: .data,
            defaultFilename: "Vaultora-iPad-Backup.vaultoraipad"
        ) { result in
            backup = nil
            if case let .failure(error) = result { vault.message = error.localizedDescription }
        }
    }

    private func beginExport() {
        do {
            backup = EncryptedBackup(bytes: try vault.encryptedBackup())
            exporting = true
        } catch { vault.message = error.localizedDescription }
    }
}

struct LoginDetail: View {
    @Environment(\.scenePhase) private var scenePhase
    let entry: Login
    let edit: () -> Void
    let delete: () -> Void
    @State private var revealed = false
    @State private var copyStatus = ""
    @State private var hideTask: Task<Void, Never>?

    var body: some View {
        Form {
            Section("Credentials") {
                if !entry.username.isEmpty {
                    LabeledContent("Username", value: entry.username)
                    Button("Copy username", systemImage: "document.on.document") { copy(entry.username) }
                }
                LabeledContent("Password") {
                    Text(revealed ? entry.password : "••••••••••••")
                        .fontDesign(.monospaced)
                }
                Button(revealed ? "Hide password" : "Show password", systemImage: revealed ? "eye.slash" : "eye") {
                    toggleReveal()
                }
                Button("Copy password", systemImage: "document.on.document") { copy(entry.password) }
                if !copyStatus.isEmpty { Text(copyStatus).font(.footnote).foregroundStyle(.secondary) }
            }
            if !entry.website.isEmpty || !entry.notes.isEmpty {
                Section("Details") {
                    if !entry.website.isEmpty { LabeledContent("Website", value: entry.website) }
                    if !entry.notes.isEmpty { Text(entry.notes) }
                }
            }
            Section {
                Button("Delete login", systemImage: "trash", role: .destructive, action: delete)
            }
        }
        .navigationTitle(entry.title)
        .toolbar { Button("Edit", systemImage: "pencil", action: edit) }
        .onDisappear(perform: hide)
        .onChange(of: scenePhase) { _, phase in if phase != .active { hide() } }
    }

    private func toggleReveal() {
        if revealed { hide(); return }
        revealed = true
        hideTask = Task { @MainActor in
            do { try await Task.sleep(for: .seconds(15)) }
            catch { return }
            hide()
        }
    }

    private func hide() {
        hideTask?.cancel()
        hideTask = nil
        revealed = false
    }

    private func copy(_ value: String) {
        UIPasteboard.general.setItems(
            [[UTType.utf8PlainText.identifier: value]],
            options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(30)]
        )
        copyStatus = "Copied for 30 seconds"
    }
}

struct LoginEditor: View {
    @Environment(\.dismiss) private var dismiss
    @State var entry: Login
    let isNew: Bool
    let save: (Login) -> Bool
    @State private var error = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Login") {
                    TextField("Account name", text: $entry.title)
                    TextField("Username or email", text: $entry.username)
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                    SecureField("Password", text: $entry.password)
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                    TextField("Website", text: $entry.website)
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                }
                Section("Notes") {
                    TextEditor(text: $entry.notes).frame(minHeight: 100)
                }
                if !error.isEmpty { Text(error).foregroundStyle(.pink) }
            }
            .navigationTitle(isNew ? "Add password" : "Edit login")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        if save(entry) { dismiss() }
                        else { error = "Couldn’t save this login. Check the title, password, and available space." }
                    }.disabled(entry.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || entry.password.isEmpty)
                }
            }
        }
    }
}
