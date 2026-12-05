import path from "node:path";
import { packager } from "@electron/packager";
import { flipFuses, FuseVersion, FuseV1Options as F } from "@electron/fuses";
const [output] = await packager({
  dir: ".",
  name: "Vaultora",
  platform: "win32",
  arch: "x64",
  out: "release",
  overwrite: true,
  asar: true,
  icon: "app/icon.ico",
  ignore: [/^\/(?!app(?:\/|$)|package\.json$)/],
  win32metadata: {
    ProductName: "Vaultora",
    FileDescription: "Vaultora password manager",
    OriginalFilename: "Vaultora.exe",
  },
});
await flipFuses(path.join(output, "Vaultora.exe"), {
  version: FuseVersion.V1,
  [F.RunAsNode]: false,
  [F.EnableNodeOptionsEnvironmentVariable]: false,
  [F.EnableNodeCliInspectArguments]: false,
  [F.EnableEmbeddedAsarIntegrityValidation]: true,
  [F.OnlyLoadAppFromAsar]: true,
  [F.GrantFileProtocolExtraPrivileges]: false,
});
console.log("Built " + path.join(output, "Vaultora.exe"));
