import { describe, expect, it } from "vitest";

import { isMultipart, MAX_JSON_BYTES, readForm, readJson } from "./body";
import { PayloadTooLargeError, ValidationError } from "./errors";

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
    expect((await readForm(req, 1024 * 1024)).get("file")).toBeInstanceOf(File);
  });

  it("body JSON bukan multipart, dan readForm menolaknya dengan ValidationError", async () => {
    const req = new Request("http://localhost/api/v1/contoh", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"title":"x"}',
    });

    expect(isMultipart(req)).toBe(false);
    await expect(readForm(req, 1024 * 1024)).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("batas ukuran body", () => {
  it("menolak JSON yang melebihi batas dengan 413", async () => {
    const besar = JSON.stringify({ isi: "a".repeat(MAX_JSON_BYTES) });
    await expect(readJson(permintaan(besar))).rejects.toBeInstanceOf(PayloadTooLargeError);
  });

  it("menolak lebih awal dari Content-Length tanpa membaca body", async () => {
    const req = new Request("http://localhost/api/v1/contoh", {
      method: "POST",
      headers: { "content-length": String(10 * 1024 * 1024) },
      body: "{}",
    });
    await expect(readJson(req)).rejects.toBeInstanceOf(PayloadTooLargeError);
  });

  it("tetap menghitung byte walau Content-Length tidak dikirim (body berupa stream)", async () => {
    const potongan = new Uint8Array(64 * 1024);
    let sisa = 40;
    const aliran = new ReadableStream<Uint8Array>({
      pull(pengendali) {
        if (sisa-- > 0) pengendali.enqueue(potongan);
        else pengendali.close();
      },
    });
    const req = new Request("http://localhost/api/v1/contoh", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=x" },
      body: aliran,
      duplex: "half",
    } as RequestInit);

    await expect(readForm(req, 1024 * 1024)).rejects.toBeInstanceOf(PayloadTooLargeError);
  });

  it("menerima formulir yang ukurannya di bawah batas", async () => {
    const isi = new FormData();
    isi.append("file", new File([new Uint8Array(1000)], "a.png", { type: "image/png" }));
    const req = new Request("http://localhost/api/v1/contoh", { method: "POST", body: isi });

    await expect(readForm(req, 2000 + 1000)).resolves.toBeInstanceOf(FormData);
  });
});
