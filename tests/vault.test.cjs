const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Vault, passwordFrom } = require("../app/vault.cjs");
const pass = "test-only passphrase 184!";
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vaultora-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return new Vault(path.join(dir, "file.vaultora"));
}
test("encrypted named vaults, gaming fields, history, quality checks and restore", async (t) => {
  const v = fixture(t),
    restored = fixture(t);
  const initial = await v.open(pass, "create"),
    personal = initial.vaults[0].id;
  const gaming = v.change("saveVault", { name: "Fortnite", color: "lilac" })
    .vaults[1].id;
  const game = {
    platform: "PC",
    status: "Available",
    skins: 5,
    vbucks: 1400,
    rare: "Test skin",
    health: "Healthy",
    pwStatus: "Valid",
  };
  const short = "test-pw";
  const input = {
    title: "Example account",
    username: "synthetic@example.invalid",
    password: short,
    vaultId: gaming,
    game,
  };
  const row = v.change("saveItem", input).items[0];
  assert.equal(row.short, true);
  const second = v.change("saveItem", {
    ...input,
    title: "Another login",
    vaultId: personal,
    game: null,
  }).items[1];
  assert.equal(second.reused, true);
  assert.equal(v.change("favorite", { id: row.id }).items[0].favorite, true);
  v.change("claim", { id: row.id });
  assert.equal(v.item(row.id).game.status, "Claimed");
  v.change("password", {
    id: row.id,
    password: "replacement-only-test-secret",
  });
  assert.equal(v.item(row.id).game.pwStatus, "Unchecked");
  assert.equal(
    v.list().items.some((i) => i.reused),
    false,
  );
  assert.throws(() => v.change("deleteVault", { id: gaming }));
  v.change("saveItem", { ...v.item(row.id), vaultId: personal });
  v.change("deleteVault", { id: gaming });
  const backup = path.join(path.dirname(v.file), "backup.vaultora");
  v.backup(backup);
  const raw = fs.readFileSync(backup);
  for (const secret of [
    "Example account",
    "synthetic@example.invalid",
    "replacement-only-test-secret",
    "Test skin",
    pass,
  ])
    assert.equal(raw.includes(Buffer.from(secret)), false);
  assert.equal(JSON.stringify(v.item(row.id).history).includes(short), false);
  v.lock();
  assert.throws(() => v.item(row.id));
  await assert.rejects(v.open("wrong test passphrase"));
  assert.equal(v.key, null);
  await v.open(pass);
  await restored.open(pass, "restore", backup);
  assert.deepEqual(restored.item(row.id), v.item(row.id));
  const before = fs.readFileSync(v.file);
  v.change("deleteItem", { id: second.id });
  assert.notDeepEqual(fs.readFileSync(v.file), before);
  restored.lock();
  v.lock();
  raw[raw.length - 1] ^= 1;
  fs.writeFileSync(backup, raw);
  const spare = fixture(t);
  await assert.rejects(spare.open(pass, "restore", backup));
  assert.equal(spare.exists, false);
});
test("locking during authentication cancels creation and short passphrases are rejected", async (t) => {
  const v = fixture(t);
  await assert.rejects(v.open("too short", "create"));
  const pending = v.open(pass, "create");
  v.lock();
  await assert.rejects(pending);
  assert.equal(v.exists, false);
});
test("generator respects length and character preferences", () => {
  for (const symbols of [true, false])
    for (const length of [12, 24, 96]) {
      const p = passwordFrom({ length, symbols });
      assert.equal(p.length, length);
      for (const rule of [/[a-z]/, /[A-Z]/, /[0-9]/]) assert.match(p, rule);
      assert.equal(/[^a-z0-9]/i.test(p), symbols);
    }
  assert.throws(() => passwordFrom({ length: 1000 }));
});

test("a failed CSV batch save keeps both disk and the open vault unchanged", async (t) => {
  const vault = fixture(t);
  const { vaults } = await vault.open(pass, "create");
  const prior = fs.readFileSync(vault.file);
  const rename = t.mock.method(fs, "renameSync", () => {
    throw new Error("Simulated write failure");
  });
  const logins = ["First", "Second"].map((title) => ({
    title,
    password: "test-only-password",
  }));
  assert.throws(() => vault.importLogins(logins, vaults[0].id), /write failure/);
  assert.deepEqual(vault.list().items, []);
  assert.deepEqual(fs.readFileSync(vault.file), prior);
  rename.mock.restore();
  assert.equal(vault.importLogins(logins, vaults[0].id).items.length, 2);
  vault.lock();
});
