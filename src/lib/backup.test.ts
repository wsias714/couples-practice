import { test } from "node:test";
import assert from "node:assert/strict";

// A stand-in phone and Dropbox.
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
});
const files = new Map<string, { body: string; rev: number }>();
let revs = 0;
globalThis.fetch = (async (url: string, init: { headers?: Record<string, string>; body?: unknown }) => {
  if (url.endsWith("/oauth2/token")) return Response.json({ access_token: "t" });
  const arg = JSON.parse(init.headers!["Dropbox-API-Arg"]);
  const have = files.get(arg.path);
  if (url.endsWith("/download"))
    return have ? new Response(have.body, { headers: { "dropbox-api-result": JSON.stringify({ rev: String(have.rev) }) } }) : new Response("", { status: 409 });
  const conflict = arg.mode === "add" ? !!have : arg.mode === "overwrite" ? false : String(have?.rev) !== arg.mode.update;
  if (conflict) return new Response("{}", { status: 409 });
  files.set(arg.path, { body: init.body as string, rev: ++revs });
  return Response.json({ rev: String(revs) });
}) as typeof fetch;

const backup = await import("./backup.ts");
const { empty } = await import("./model.ts");
const { seal, unseal } = await import("./crypto.ts");
const note = (id: string) => ({ id, ts: 1, text: id, kind: "like" as const });
const phone = () => { store.clear(); store.set("practice.dbx.key", "k"); store.set("practice.dbx.refresh", "r"); backup.setPassphrase("aaaa-bbbb"); };

test("backup never overwrites what this phone has not seen", async () => {
  phone();
  assert.equal(await backup.push(empty()), null);
  assert.equal(files.size, 0, "an empty app writes nothing");

  await backup.push({ ...empty(), updatedAt: 1, notes: [note("old")] });
  assert.ok(files.has("/state.enc"));

  phone(); // reinstall: empty app, same Dropbox
  const got = await backup.push(empty());
  assert.deepEqual(got?.notes.map((n) => n.id), ["old"]);

  files.set("/state.enc", { body: await seal({ ...empty(), updatedAt: 2, notes: [note("old"), note("elsewhere")] }, "aaaa-bbbb"), rev: ++revs });
  const merged = await backup.push({ ...got!, updatedAt: 3, notes: [...got!.notes, note("new")] });
  assert.deepEqual(merged?.notes.map((n) => n.id), ["elsewhere", "new", "old"]);
  const saved = await unseal<{ notes: { id: string }[] }>(files.get("/state.enc")!.body, "aaaa-bbbb");
  assert.equal(saved.notes.length, 3);
});

test("a wrong passphrase changes nothing", async () => {
  phone();
  const before = files.get("/state.enc")!.body;
  backup.setPassphrase("zzzz-zzzz");
  await assert.rejects(backup.push({ ...empty(), updatedAt: 9, notes: [note("x")] }), backup.WrongPassphrase);
  assert.equal(files.get("/state.enc")!.body, before);
  files.set("/daily.enc", { body: await seal({ v: 1 }, "aaaa-bbbb"), rev: ++revs });
  assert.equal(await backup.matchesLaptop("zzzz-zzzz"), false);
  assert.equal(await backup.matchesLaptop("AAAA BBBB"), true);
});
