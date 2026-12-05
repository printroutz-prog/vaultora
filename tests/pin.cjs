"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron } = require("playwright-core");
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "vaultora-pin-test-"));
  const pass = "temporary vault for PIN tests";
  const pin = "01234567",
    replacement = "87503196";
  let app, page;
  async function launch() {
    app = await _electron.launch({
      executablePath: require("electron"),
      args: ["--user-data-dir=" + profile, "."],
      cwd: path.resolve(__dirname, ".."),
    });
    page = await app.firstWindow();
    page.setDefaultTimeout(6500);
    await page.locator("#authform").waitFor();
  }
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = (name, value) => page.locator(name).fill(value);
  const dashboard = () =>
    page.getByRole("heading", { name: "Vault dashboard" }).waitFor();
  const lock = async () => {
    await page.keyboard.press("Control+l");
    await page.locator("#authform").waitFor();
  };
  const enterPin = async (value) => {
    await fill("#unlockPin", value);
    await click("Unlock with PIN");
  };
  const settings = async (credential, number) => {
    await fill('[name="master"]', credential);
    await fill("#newPin", number);
    await fill("#repeatPin", number);
    await click("Save PIN");
  };
  try {
    await launch();
    await fill("#pass", pass);
    await fill("#confirmPass", pass);
    await page.locator("#withPin").check();
    await fill("#newPin", pin);
    await fill("#repeatPin", pin);
    await click("Create my vault");
    await dashboard();
    const sidecar = path.join(profile, "collection.vaultora.pin");
    const bytes = fs.readFileSync(sidecar);
    assert.equal(bytes.includes(Buffer.from(pin)), false);
    assert.equal(bytes.includes(Buffer.from(pass)), false);
    await lock();
    await click("Unlock with PIN");
    await enterPin("000000");
    await page.getByText("Incorrect PIN. 4 attempts remain.").waitFor();
    await app.close();
    app = null;
    await launch();
    await click("Unlock with PIN");
    await enterPin("000000");
    await page.getByText("Incorrect PIN. 3 attempts remain.").waitFor();
    await enterPin(pin);
    await dashboard();
    await click("PIN settings");
    await settings("incorrect master", replacement);
    await page
      .getByRole("alert")
      .filter({ hasText: "Could not unlock" })
      .waitFor();
    await settings(pass, replacement);
    await page.locator("dialog").waitFor({ state: "hidden" });
    await lock();
    await click("Unlock with PIN");
    for (let count = 4; count > 0; count--) {
      await enterPin(pin);
      await page
        .getByRole("alert")
        .filter({ hasText: "Incorrect PIN. " + count })
        .waitFor();
    }
    await enterPin(pin);
    await page
      .getByRole("alert")
      .filter({ hasText: "five incorrect attempts" })
      .waitFor();
    assert.equal(fs.existsSync(sidecar), false);
    await fill("#pass", pass);
    await click("Unlock collection");
    await dashboard();
    await lock();
    await click("Set up a PIN");
    await settings(pass, replacement);
    await enterPin(replacement);
    await dashboard();
    await click("PIN settings");
    await click("Remove PIN");
    await fill('[name="master"]', pass);
    await click("Remove PIN");
    await page.locator("dialog").waitFor({ state: "hidden" });
    assert.equal(fs.existsSync(sidecar), false);
    await lock();
    await page.getByRole("button", { name: "Set up a PIN" }).waitFor();
    console.log(
      "Windows PIN checks passed for creation, restart, retries, correct PIN, change, lockout, master recovery, existing-vault setup and removal.",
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
  console.error(error.message);
  process.exitCode = 1;
});
