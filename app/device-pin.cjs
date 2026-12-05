"use strict";
const fs = require("node:fs");
const crypto = require("node:crypto");
const {
  Vault,
  deriveKey,
  encode,
  decode,
  fileSalt,
  persist,
} = require("./vault.cjs");
const LIMIT = 5;
const LOCKOUT =
  "PIN unlock is disabled after five incorrect attempts. Unlock with your master passphrase and set up a new PIN.";
function checkPin(pin) {
  if (typeof pin !== "string" || !/^\d{6,12}$/.test(pin))
    throw new Error("Use a PIN of 6 to 12 digits.");
}

class DevicePin {
  constructor(vault, storage) {
    this.vault = vault;
    this.storage = storage;
    this.file = vault.file + ".pin";
    this.busy = false;
  }
  get enabled() {
    return fs.existsSync(this.file);
  }
  async available() {
    if (process.platform !== "win32") return false;
    try {
      return await this.storage.isAsyncEncryptionAvailable();
    } catch {
      return false;
    }
  }
  async run(operation) {
    if (this.busy || this.vault.busy)
      throw new Error("Another unlock operation is in progress.");
    this.busy = true;
    const epoch = this.vault.epoch;
    const current = () => {
      if (epoch !== this.vault.epoch)
        throw new Error("Operation cancelled because the vault locked.");
    };
    try {
      if (!(await this.available()))
        throw new Error(
          "Windows PIN storage is unavailable. Use your master passphrase.",
        );
      current();
      return await operation(current);
    } finally {
      this.busy = false;
    }
  }
  async save(record, current) {
    const protectedBytes = await this.storage.encryptStringAsync(
      JSON.stringify(record),
    );
    current();
    persist(this.file, protectedBytes);
  }
  configure(pass, pin) {
    return this.run(async (current) => {
      if (pin !== null) checkPin(pin);
      // Always verify the master passphrase, including when the UI is already unlocked.
      const verified = new Vault(this.vault.file);
      let wrappingKey;
      try {
        await verified.open(pass);
        current();
        if (pin === null) {
          fs.rmSync(this.file, { force: true });
          return false;
        }
        const salt = crypto.randomBytes(16);
        wrappingKey = await deriveKey(pin, salt);
        current();
        const payload = encode(
          {
            type: "device-pin-1",
            key: verified.key.toString("hex"),
            vaultSalt: verified.salt.toString("hex"),
          },
          wrappingKey,
          salt,
        );
        await this.save(
          { remaining: LIMIT, payload: payload.toString("base64") },
          current,
        );
        return true;
      } finally {
        verified.lock();
        wrappingKey?.fill(0);
      }
    });
  }
  unlock(pin) {
    return this.run(async (current) => {
      if (this.vault.key) throw new Error("Your vault is already open.");
      checkPin(pin);
      let record, payload;
      try {
        if (fs.statSync(this.file).size > 16384) throw new Error();
        const protectedBytes = fs.readFileSync(this.file);
        const { result } =
          await this.storage.decryptStringAsync(protectedBytes);
        record = JSON.parse(result);
        if (
          !Number.isInteger(record.remaining) ||
          record.remaining < 1 ||
          record.remaining > LIMIT ||
          typeof record.payload !== "string"
        )
          throw new Error();
        payload = Buffer.from(record.payload, "base64");
        fileSalt(payload);
      } catch {
        throw new Error(
          "Windows couldn’t open this PIN setup. Use your master passphrase, then set up your PIN again.",
        );
      }
      current();
      // Reserve each attempt before checking it so a restart cannot reset the counter.
      record.remaining--;
      if (record.remaining === 0) fs.unlinkSync(this.file);
      else await this.save(record, current);
      let wrappingKey, vaultKey;
      try {
        wrappingKey = await deriveKey(pin, fileSalt(payload));
        current();
        const remaining = record.remaining;
        const invalid = remaining
          ? "Incorrect PIN. " +
            remaining +
            (remaining === 1 ? " attempt remains." : " attempts remain.")
          : LOCKOUT;
        const unlocked = decode(payload, wrappingKey, invalid);
        if (
          unlocked.type !== "device-pin-1" ||
          !/^[a-f0-9]{64}$/.test(unlocked.key) ||
          !/^[a-f0-9]{32}$/.test(unlocked.vaultSalt)
        )
          throw new Error("PIN setup is invalid. Use your master passphrase.");
        vaultKey = Buffer.from(unlocked.key, "hex");
        await this.save({ ...record, remaining: LIMIT }, current);
        current();
        return this.vault.openWithDeviceKey(vaultKey, unlocked.vaultSalt);
      } finally {
        wrappingKey?.fill(0);
        vaultKey?.fill(0);
      }
    });
  }
}
module.exports = { DevicePin };
