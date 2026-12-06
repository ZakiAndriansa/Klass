import { describe, expect, it } from "vitest";

import { isMultipart, readForm, readJson } from "./body";
import { ValidationError } from "./errors";

function permintaan(body?: string) {
  return new Request("http://localhost/api/v1/contoh", { method: "POST", body });
}

describe("readJson", () => {
  it("mengembalikan isi body bila JSON-nya valid", async () => {
    await expect(readJson(permintaan('{"name":"Basis Data"}'))).resolves.toEqual({
      name: "Basis Data",
    });
  });

  it("melempar ValidationError (400) bila body bukan JSON", async () => {
    await expect(readJson(permintaan("{ini bukan json"))).rejects.toBeInstanceOf(ValidationError);
  });

  it("melempar ValidationError (400) bila body kosong", async () => {
    await expect(readJson(permintaan())).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("readForm dan isMultipart", () => {
  it("membaca formulir berisi foto", async () => {
    const isi = new FormData();
    isi.append("file", new File(["png"], "papan.png", { type: "image/png" }));
    const req = new Request("http://localhost/api/v1/contoh", { method: "POST", body: isi });

    expect(isMultipart(req)).toBe(true);
    expect((await readForm(req)).get("file")).toBeInstanceOf(File);
  });

  it("body JSON bukan multipart, dan readForm menolaknya dengan ValidationError", async () => {
    const req = new Request("http://localhost/api/v1/contoh", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"title":"x"}',
    });

    expect(isMultipart(req)).toBe(false);
    await expect(readForm(req)).rejects.toBeInstanceOf(ValidationError);
  });
});
