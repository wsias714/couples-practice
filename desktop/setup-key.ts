/* Makes the backup passphrase once and stores it for the laptop job. It is never printed. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = path.join(os.homedir(), ".config/practice");
const file = path.join(dir, "key");
if (fs.existsSync(file)) { console.log(`Key already exists: ${file}`); process.exit(0); }
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const abc = "abcdefghjkmnpqrstuvwxyz23456789"; // no look-alikes
const bytes = crypto.getRandomValues(new Uint8Array(16));
const chars = [...bytes].map((b) => abc[b % abc.length]).join("");
fs.writeFileSync(file, chars.match(/.{4}/g)!.join("-") + "\n", { mode: 0o600 });
console.log(`Key written: ${file}`);
