const { _electron } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "vaultora-ui-"));
  const pass = "ui test passphrase only";
  const output = process.argv[2];
  let desktop;
  try {
    desktop = await _electron.launch({
      args: ["--user-data-dir=" + profile, "."],
      executablePath: require("electron"),
      cwd: path.resolve(__dirname, ".."),
    });
    const page = await desktop.firstWindow();
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const act = (a) =>
      page
        .locator('[data-act="' + a + '"]:visible')
        .first()
        .click();
    const form = page.locator("#modalForm");
    const submit = () =>
      form.locator(".dialog-foot button:not([type=button])").click();
    const field = (name) => form.locator('[name="' + name + '"]');
    await page.locator("#authform").waitFor();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.getByRole("button", { name: "Pause snowfall" }).click();
    const snow = page.locator(".snowfall i").first();
    assert.equal(
      await snow.evaluate((x) => getComputedStyle(x).animationPlayState),
      "paused",
    );
    await page.getByRole("button", { name: "Resume snowfall" }).click();
    assert.equal(
      await snow.evaluate((x) => getComputedStyle(x).animationPlayState),
      "running",
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(
      await snow.evaluate((x) => getComputedStyle(x).animationName),
      "none",
    );
    await page.locator('[data-act="toggleConfirm"]').click();
    assert.equal(
      await page.locator("#confirmPass").getAttribute("type"),
      "text",
    );
    await page.locator('[data-act="toggleConfirm"]').click();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    if (output)
      await page.screenshot({
        path: path.join(output, "setup.png"),
        animations: "disabled",
      });
    await page.locator("#pass").fill(pass);
    await page.locator("#confirmPass").fill(pass);
    await page.getByRole("button", { name: "Create my vault" }).click();
    await page.getByRole("heading", { name: "Vault dashboard" }).waitFor();
    await act("newVault");
    await field("name").fill("Fortnite");
    await submit();
    await page
      .getByRole("heading", { name: "Fortnite", exact: true })
      .waitFor();
    await act("newItem");
    await field("kind").selectOption("Gaming account");
    await field("title").fill("Gaming account test");
    await field("username").fill("demo@example.invalid");
    await act("generate");
    const generated = await field("password").inputValue();
    assert.equal(generated.length, 24);
    await field("vbucks").fill("1250");
    await field("rare").fill("Test outfit");
    await submit();
    await page.locator("#detail h2").waitFor();
    assert.equal(
      await page.locator("#detail h2").innerText(),
      "Gaming account test",
    );
    await act("claim");
    await page.getByText("Claimed", { exact: true }).waitFor();
    await act("favorite");
    await page.locator(".favorited").waitFor();
    await act("history");
    await page.getByText("Account claimed", { exact: true }).waitFor();
    await act("close");
    await act("reveal");
    assert.equal(await page.locator("#revealed").innerText(), generated);
    await act("reveal");
    // Isolate clipboard verification from the Windows user's clipboard.
    await desktop.evaluate(({ clipboard }) => {
      let local = "";
      clipboard.writeText = (x) => {
        local = x;
      };
      clipboard.readText = () => local;
      clipboard.clear = () => {
        local = "";
      };
    });
    await act("copyPassword");
    assert.equal(
      await desktop.evaluate(({ clipboard }) => clipboard.readText()),
      generated,
    );
    await act("changePass");
    await field("password").fill("changed-test-password");
    await submit();
    await act("editItem");
    await field("vaultId").selectOption({ label: "Personal" });
    await submit();
    await page
      .locator("#detail .item-kind")
      .filter({ hasText: "Personal" })
      .waitFor();
    await page.locator("[data-scope=all]").first().click();
    await page.locator("#detail h2").waitFor();
    if (output)
      await page.screenshot({
        path: path.join(output, "dashboard.png"),
        animations: "disabled",
      });
    await page.keyboard.press("Control+k");
    await page.locator("#search").fill("unknown .invalid");
    await page.getByText("No matches", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Clear search" }).click();
    assert.equal(await page.locator("#search").inputValue(), "");
    await page.locator("#search").fill("Gaming");
    await page.locator("#detail h2").waitFor();
    await page.keyboard.press("Control+l");
    await page.getByRole("button", { name: "Unlock collection" }).waitFor();
    assert.equal(
      await desktop.evaluate(({ clipboard }) => clipboard.readText()),
      "",
    );
    if (output)
      await page.screenshot({
        path: path.join(output, "login.png"),
        animations: "disabled",
      });
    await desktop.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setSize(820, 600),
    );
    assert.equal(
      await page
        .locator(".access-submit")
        .evaluate((b) => b.getBoundingClientRect().bottom <= innerHeight),
      true,
    );
    await desktop.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setSize(1190, 800),
    );
    await page.locator("#pass").fill("wrong passphrase");
    await page.getByRole("button", { name: "Unlock collection" }).click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Could not unlock" })
      .waitFor();
    await page.locator("#pass").fill(pass);
    await page.getByRole("button", { name: "Unlock collection" }).click();
    await page.locator("#detail h2").waitFor();
    const backupPath = path.join(profile, "encrypted-backup.vaultora");
    await desktop.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ filePath: file, canceled: false });
    }, backupPath);
    await act("backup");
    await page.getByText("Encrypted backup saved", { exact: true }).waitFor();
    assert.ok(fs.existsSync(backupPath));
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(
      await page
        .locator(".metric")
        .first()
        .evaluate((x) => getComputedStyle(x).animationName),
      "none",
    );
    await desktop.evaluate(({ powerMonitor }) =>
      powerMonitor.emit("lock-screen"),
    );
    await page.getByRole("button", { name: "Unlock collection" }).waitFor();
    const pathUsed = await desktop.evaluate(({ app }) =>
      app.getPath("userData"),
    );
    assert.equal(path.resolve(pathUsed), path.resolve(profile));
    assert.deepEqual(errors, []);
    await page.locator("#pass").fill(pass);
    await page.getByRole("button", { name: "Unlock collection" }).click();
    await page.locator("#detail h2").waitFor();
    await desktop.evaluate(() => {
      const now = Date.now.bind(Date);
      Date.now = () => now() + 301000;
    });
    await page.evaluate(() => window.vaultora.activity());
    await page.getByRole("button", { name: "Unlock collection" }).waitFor();
    await desktop.close();
    desktop = null;
    const restoreProfile = path.join(profile, "fresh");
    desktop = await _electron.launch({
      args: ["--user-data-dir=" + restoreProfile, "."],
      executablePath: require("electron"),
      cwd: path.resolve(__dirname, ".."),
    });
    const restored = await desktop.firstWindow();
    restored.setDefaultTimeout(6000);
    await desktop.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({
        filePaths: [file],
        canceled: false,
      });
    }, backupPath);
    await restored
      .getByRole("button", { name: "Restore an encrypted backup" })
      .click();
    await restored.locator("#pass").fill(pass);
    await restored.getByRole("button", { name: "Choose backup file" }).click();
    await restored
      .locator("#detail h2")
      .filter({ hasText: "Gaming account test" })
      .waitFor();
    console.log(
      "Desktop backup, fresh-profile restore, idle timeout and reduced-motion checks passed.",
    );
    console.log(
      "Desktop UI passed: setup, vaults, gaming account, changes, generator, search, clipboard actions, manual lock, screen lock and unlock.",
    );
  } finally {
    if (desktop) await desktop.close();
    fs.rmSync(profile, {
      recursive: true,
      force: true,
      maxRetries: 4,
      retryDelay: 150,
    });
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
