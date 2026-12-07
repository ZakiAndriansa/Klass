import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ConflictError } from "./errors";
import { handle } from "./handle";
import { ok } from "./response";

vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));

const permintaan = new Request("http://localhost/api/v1/contoh", { method: "POST" });

async function jalankan(penangan: () => Promise<Response>) {
  const respons = await handle(penangan)(permintaan, undefined);
  return { status: respons.status, isi: await respons.json() };
}

describe("handle", () => {
  afterEach(() => vi.restoreAllMocks());

  it("meneruskan respons berhasil apa adanya", async () => {
    await expect(jalankan(async () => ok({ id: "a" }, 201))).resolves.toEqual({
      status: 201,
      isi: { data: { id: "a" } },
    });
  });

  it("mengubah ZodError menjadi 400 VALIDATION_ERROR beserta pesan per field", async () => {
    const skema = z.object({ name: z.string().min(3, "Nama minimal 3 karakter.") });

    const { status, isi } = await jalankan(async () => ok(skema.parse({ name: "a" })));

    expect(status).toBe(400);
    expect(isi).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Data yang dikirim tidak valid.",
        details: { name: ["Nama minimal 3 karakter."] },
      },
    });
  });

  it("memakai status, kode, dan pesan dari AppError", async () => {
    const { status, isi } = await jalankan(async () => {
      throw new ConflictError("Kelas sudah diarsipkan.");
    });

    expect(status).toBe(409);
    expect(isi.error).toMatchObject({ code: "CONFLICT", message: "Kelas sudah diarsipkan." });
  });

  it("menyembunyikan rincian galat tak terduga dan hanya mencatatnya di server", async () => {
    const catat = vi.spyOn(console, "error").mockImplementation(() => {});

    const { status, isi } = await jalankan(async () => {
      throw new Error("password database bocor");
    });

    expect(status).toBe(500);
    expect(isi).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Terjadi kesalahan di server.", details: null },
    });
    expect(JSON.stringify(isi)).not.toContain("password");
    expect(catat).toHaveBeenCalledOnce();
  });
});
