"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron } = require("playwright-core");
const { Vault } = require("../app/vault.cjs");
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "vaultora-entries-"));
  const file = path.join(profile, "collection.vaultora");
  const passphrase = "isolated entry test passphrase";
  const original = new Vault(file);
  const initial = await original.open(passphrase, "create");
  const vaultId = initial.vaults[0].id;
  original.change("saveItem", {
    title: "Old login",
    username: "test",
    website: "https://example.invalid",
    password: "old-test-password",
    vaultId,
  });
  original.lock();
  assert.equal(fs.readFileSync(file)[8], 1);
  let app;
  const open = () =>
    _electron.launch({
      executablePath: require("electron"),
      args: ["--user-data-dir=" + profile, "."],
      cwd: path.resolve(__dirname, ".."),
    });
  try {
    app = await open();
    let page = await app.firstWindow();
    page.setDefaultTimeout(6000);
    const action = (name) =>
      page
        .locator('button[data-act="' + name + '"]:visible')
        .first()
        .click();
    const modal = () => page.locator("#modalForm");
    const submit = () =>
      modal().locator(".dialog-foot button:not([type=button])").click();
    const field = (name) => modal().locator('[name="' + name + '"]');
    const pin = "093452";
    await page.getByText("Beta pre-release", { exact: true }).waitFor();
    await action("pinSetup");
    await field("master").fill(passphrase);
    await page.locator("#newPin").fill(pin);
    await page.locator("#repeatPin").fill(pin);
    await submit();
    const unlock = async () => {
      await page.locator("#unlockPin").fill(pin);
      await page
        .getByRole("button", { name: "Unlock with PIN", exact: true })
        .click();
      await page.getByRole("heading", { name: "Vault dashboard" }).waitFor();
    };
    await unlock();
    await page.getByText("Beta pre-release", { exact: true }).waitFor();
    await action("newItem");
    await field("kind").selectOption("Secure note");
    await field("title").fill("Test secure note");
    await field("secret").fill("synthetic private text");
    await field("tags").fill("Work, Shared");
    await action("addField");
    await field("fieldName").fill("Test hidden field");
    await field("fieldType").selectOption("Hidden");
    await field("fieldValue").fill("synthetic hidden field");
    await submit();
    await page
      .locator("#detail h2")
      .filter({ hasText: "Test secure note" })
      .waitFor();
    assert.equal(fs.readFileSync(file)[8], 2);
    assert.equal(
      await page.getByText("synthetic private text", { exact: true }).count(),
      0,
    );
    assert.equal(
      await page.getByText("synthetic hidden field", { exact: true }).count(),
      0,
    );
    await page
      .getByRole("button", { name: "Show secure note", exact: true })
      .click();
    await page.getByText("synthetic private text", { exact: true }).waitFor();
    await action("duplicate");
    assert.equal(await field("title").inputValue(), "Test secure note (copy)");
    await field("kind").selectOption("Recovery codes");
    await field("secret").fill("1111\n2222");
    await submit();
    await page.locator("#detail h2").filter({ hasText: "(copy)" }).waitFor();
    await action("filters");
    await field("kind").selectOption("Recovery codes");
    await field("tag").selectOption("work");
    await submit();
    assert.equal(await page.locator(".row").count(), 1);
    await action("clearFilters");
    assert.equal(await page.locator(".row").count(), 3);
    await page.locator("#search").fill("synthetic private text");
    await page.getByRole("heading", { name: "No matches" }).waitFor();
    await action("clearSearch");

    const csv = path.join(profile, "fixture.csv");
    fs.writeFileSync(
      csv,
      'name,url,username,password,notes\r\nOld login,https://example.invalid,test,duplicate-password,old\r\n"New, account",https://new.invalid,user,synthetic-secret,"Line 1\nLine ""2"""\r\nBad,,test,,missing',
    );
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [file],
      });
    }, csv);
    await action("importCSV");
    await submit();
    await page.getByText("1 ready · 1 duplicate · 1 invalid").waitFor();
    assert.equal(
      await page.getByText("synthetic-secret", { exact: true }).count(),
      0,
    );
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    assert.equal(await page.locator(".row").count(), 3);
    await action("importCSV");
    await submit();
    await submit();
    await page.getByText("1 login imported", { exact: true }).waitFor();
    assert.equal(await page.locator(".row").count(), 4);
    await page.keyboard.press("Control+l");
    await page
      .getByRole("button", { name: "Unlock with PIN", exact: true })
      .waitFor();
    await app.close();
    app = await open();
    page = await app.firstWindow();
    await action("pinMode");
    await unlock();
    assert.equal(await page.locator(".row").count(), 4);
    await app.close();
    app = null;
    const updated = new Vault(file);
    await updated.open(passphrase);
    const note = updated.state.items.find((i) => i.kind === "Secure note");
    assert.equal(note.secret, "synthetic private text");
    assert.equal(note.custom[0].value, "synthetic hidden field");
    const imported = updated.state.items.find(
      (i) => i.title === "New, account",
    );
    assert.equal(imported.notes, 'Line 1\nLine "2"');
    const backup = path.join(profile, "backup.vaultora");
    updated.backup(backup);
    const restored = new Vault(path.join(profile, "restored.vaultora"));
    await restored.open(passphrase, "restore", backup);
    assert.deepEqual(updated.list(), restored.list());
    for (const i of [updated, restored]) i.lock();
    console.log(
      "Verified older vault upgrade, beta labels, secure notes, recovery codes, custom fields, filters, CSV mapping and cancellation, PIN restart, and backup restore.",
    );
  } finally {
    if (app) await app.close();
    fs.rmSync(profile, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 150,
    });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
