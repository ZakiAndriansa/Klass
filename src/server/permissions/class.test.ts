import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireAuth } from "@/server/auth";
import { UnauthorizedError } from "@/server/http/errors";
import { accessModel } from "@/server/models/access";
import { subclassModel } from "@/server/models/subclass";

import {
  readClassAccess,
  requireClassAdmin,
  requireClassMember,
  requireClassProgressViewer,
  requireSubclassAdmin,
  requireSubclassManager,
  requireSubclassMember,
  requireSubclassParticipant,
} from "./class";

/**
 * Uji izin per peran. Sesi dan model diganti tiruan, jadi uji ini tidak butuh database.
 *
 * Satu kelas ("kelas-a") dengan satu subkelas ("sub-a"), lalu dicoba oleh tiap peran:
 * tanpa login, superadmin, admin kelas, PJ subkelas itu, PJ subkelas lain, anggota,
 * dan orang luar (termasuk admin kelas lain dan yang di-ban, karena keduanya bukan anggota).
 */
vi.mock("@/server/auth", () => ({ requireAuth: vi.fn() }));
vi.mock("@/server/models/access", () => ({
  accessModel: { forClass: vi.fn(), forSubclass: vi.fn() },
}));
vi.mock("@/server/models/subclass", () => ({ subclassModel: { listIdsByPj: vi.fn() } }));

type Peran = "superadmin" | "admin" | "pj" | "pjLain" | "anggota" | "orangLuar";
type StatusKelas = "pending" | "active" | "rejected" | "archived";

const waktu = new Date("2026-11-20T03:00:00Z");

/** Menyiapkan keadaan: siapa yang login, dan seperti apa kelasnya. */
function sebagai(
  peran: Peran | "tanpaLogin",
  kelas: { status?: StatusKelas; isListed?: boolean } | null = {},
) {
  if (peran === "tanpaLogin") {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());
  } else {
    vi.mocked(requireAuth).mockResolvedValue({
      id: `u-${peran}`,
      name: peran,
      email: `${peran}@klass.test`,
      isSuperadmin: peran === "superadmin",
    } as Awaited<ReturnType<typeof requireAuth>>);
  }

  type BarisKelas = NonNullable<Awaited<ReturnType<typeof accessModel.forClass>>>;
  const dataKelas =
    kelas === null
      ? null
      : ({
          id: "kelas-a",
          name: "Kelas A",
          status: kelas.status ?? "active",
          isListed: kelas.isListed ?? true,
        } as BarisKelas["classData"]);

  const anggota = ["admin", "pj", "pjLain", "anggota"].includes(peran);
  const role: BarisKelas["role"] = anggota ? (peran === "admin" ? "admin" : "member") : null;

  vi.mocked(accessModel.forClass).mockResolvedValue(
    dataKelas ? { classData: dataKelas, role } : null,
  );
  // "pj" memegang sub-a; "pjLain" memegang subkelas lain di kelas yang sama.
  vi.mocked(accessModel.forSubclass).mockImplementation(async (id) =>
    id === "sub-a" && dataKelas
      ? {
          subclass: {
            id: "sub-a",
            classId: "kelas-a",
            name: "Basis Data",
            description: null,
            color: "#3B82F6",
            createdAt: waktu,
            updatedAt: waktu,
          },
          classData: dataKelas,
          role,
          isPj: peran === "pj",
        }
      : null,
  );
  vi.mocked(subclassModel.listIdsByPj).mockImplementation(async (_classId, userId) =>
    userId === "u-pj" ? ["sub-a"] : userId === "u-pjLain" ? ["sub-b"] : [],
  );
}

/** Status HTTP dari galat yang dilempar, atau 200 bila lolos. */
async function status(aksi: () => Promise<unknown>): Promise<number> {
  try {
    await aksi();
    return 200;
  } catch (galat) {
    return (galat as { status?: number }).status ?? 500;
  }
}

beforeEach(() => vi.resetAllMocks());

describe("requireClassMember (melihat isi kelas)", () => {
  it.each<[Peran | "tanpaLogin", number]>([
    ["tanpaLogin", 401],
    ["superadmin", 200],
    ["admin", 200],
    ["pj", 200],
    ["anggota", 200],
    ["orangLuar", 403],
  ])("%s -> %i", async (peran, harapan) => {
    sebagai(peran);
    expect(await status(() => requireClassMember("kelas-a"))).toBe(harapan);
  });

  it("orang luar mendapat 404 di kelas yang tidak terdaftar, supaya keberadaannya tidak bocor", async () => {
    sebagai("orangLuar", { isListed: false });
    expect(await status(() => requireClassMember("kelas-a"))).toBe(404);
  });

  it("superadmin tetap boleh melihat kelas yang tidak terdaftar, dengan role null", async () => {
    sebagai("superadmin", { isListed: false });
    await expect(requireClassMember("kelas-a")).resolves.toMatchObject({ role: null });
  });

  it("anggota masih boleh membaca kelas yang diarsipkan", async () => {
    sebagai("anggota", { status: "archived" });
    expect(await status(() => requireClassMember("kelas-a"))).toBe(200);
  });

  it.each<StatusKelas>(["pending", "rejected"])(
    "kelas berstatus %s dianggap tidak ada, bahkan untuk admin",
    async (statusKelas) => {
      sebagai("admin", { status: statusKelas });
      expect(await status(() => requireClassMember("kelas-a"))).toBe(404);
    },
  );

  it("kelas yang tidak ada dijawab 404", async () => {
    sebagai("admin", null);
    expect(await status(() => requireClassMember("tidak-ada"))).toBe(404);
  });

  it("yang belum login mendapat 401 walaupun kelasnya tidak ada", async () => {
    sebagai("tanpaLogin", null);
    expect(await status(() => requireClassMember("tidak-ada"))).toBe(401);
    expect(accessModel.forClass).not.toHaveBeenCalled();
  });
});

describe("requireClassAdmin (mengatur kelas)", () => {
  it.each<[Peran | "tanpaLogin", number]>([
    ["tanpaLogin", 401],
    ["superadmin", 403],
    ["admin", 200],
    ["pj", 403],
    ["anggota", 403],
    ["orangLuar", 403],
  ])("%s -> %i", async (peran, harapan) => {
    sebagai(peran);
    expect(await status(() => requireClassAdmin("kelas-a"))).toBe(harapan);
  });

  it("mengembalikan pengguna, kelas, dan perannya bila lolos", async () => {
    sebagai("admin");
    await expect(requireClassAdmin("kelas-a")).resolves.toMatchObject({
      user: { id: "u-admin" },
      classData: { id: "kelas-a" },
      role: "admin",
    });
  });

  it("orang luar mendapat 404 di kelas yang tidak terdaftar", async () => {
    sebagai("orangLuar", { isListed: false });
    expect(await status(() => requireClassAdmin("kelas-a"))).toBe(404);
  });

  it("menolak mengubah kelas yang diarsipkan dengan 409", async () => {
    sebagai("admin", { status: "archived" });
    expect(await status(() => requireClassAdmin("kelas-a"))).toBe(409);
  });

  it("admin boleh membaca kelas yang diarsipkan bila allowArchived", async () => {
    sebagai("admin", { status: "archived" });
    expect(await status(() => requireClassAdmin("kelas-a", { allowArchived: true }))).toBe(200);
  });

  it("anggota biasa tetap 403 di kelas yang diarsipkan, bukan 409", async () => {
    sebagai("anggota", { status: "archived" });
    expect(await status(() => requireClassAdmin("kelas-a"))).toBe(403);
  });
});

describe("requireSubclassManager (mengelola materi, jadwal, tugas)", () => {
  it.each<[Peran | "tanpaLogin", number]>([
    ["tanpaLogin", 401],
    ["superadmin", 403],
    ["admin", 200],
    ["pj", 200],
    ["pjLain", 403],
    ["anggota", 403],
    ["orangLuar", 403],
  ])("%s -> %i", async (peran, harapan) => {
    sebagai(peran);
    expect(await status(() => requireSubclassManager("sub-a"))).toBe(harapan);
  });

  it("mengembalikan subkelas dan kelasnya bila lolos", async () => {
    sebagai("pj");
    await expect(requireSubclassManager("sub-a")).resolves.toMatchObject({
      user: { id: "u-pj" },
      classData: { id: "kelas-a" },
      subclass: { id: "sub-a" },
      role: "member",
    });
  });

  it("subkelas yang tidak ada dijawab 404", async () => {
    sebagai("admin");
    expect(await status(() => requireSubclassManager("tidak-ada"))).toBe(404);
  });

  it("orang luar mendapat 404 bila kelasnya tidak terdaftar", async () => {
    sebagai("orangLuar", { isListed: false });
    expect(await status(() => requireSubclassManager("sub-a"))).toBe(404);
  });

  it("PJ tidak bisa mengubah subkelas di kelas yang diarsipkan (409)", async () => {
    sebagai("pj", { status: "archived" });
    expect(await status(() => requireSubclassManager("sub-a"))).toBe(409);
  });
});

describe("requireSubclassAdmin (mengatur subkelas dan PJ-nya)", () => {
  it.each<[Peran | "tanpaLogin", number]>([
    ["tanpaLogin", 401],
    ["superadmin", 403],
    ["admin", 200],
    ["pj", 403],
    ["pjLain", 403],
    ["anggota", 403],
    ["orangLuar", 403],
  ])("%s -> %i", async (peran, harapan) => {
    sebagai(peran);
    expect(await status(() => requireSubclassAdmin("sub-a"))).toBe(harapan);
  });

  it("mengembalikan subkelas, kelas, dan peran admin bila lolos", async () => {
    sebagai("admin");
    await expect(requireSubclassAdmin("sub-a")).resolves.toMatchObject({
      user: { id: "u-admin" },
      classData: { id: "kelas-a" },
      subclass: { id: "sub-a" },
      role: "admin",
    });
  });

  it("subkelas yang tidak ada dijawab 404", async () => {
    sebagai("admin");
    expect(await status(() => requireSubclassAdmin("tidak-ada"))).toBe(404);
  });

  it("orang luar kelas tidak terdaftar mendapat pesan yang sama dengan subkelas tidak ada", async () => {
    sebagai("orangLuar", { isListed: false });
    await expect(requireSubclassAdmin("sub-a")).rejects.toMatchObject({
      status: 404,
      message: "Subkelas tidak ditemukan.",
    });
  });

  it("superadmin tetap 403 di kelas yang tidak terdaftar", async () => {
    sebagai("superadmin", { isListed: false });
    expect(await status(() => requireSubclassAdmin("sub-a"))).toBe(403);
  });

  it("menolak mengubah subkelas di kelas yang diarsipkan dengan 409", async () => {
    sebagai("admin", { status: "archived" });
    expect(await status(() => requireSubclassAdmin("sub-a"))).toBe(409);
  });

  it("anggota biasa tetap 403 di kelas yang diarsipkan, bukan 409", async () => {
    sebagai("anggota", { status: "archived" });
    expect(await status(() => requireSubclassAdmin("sub-a"))).toBe(403);
  });
});

describe("requireSubclassMember (melihat isi subkelas)", () => {
  it.each<[Peran | "tanpaLogin", number]>([
    ["tanpaLogin", 401],
    ["superadmin", 200],
    ["admin", 200],
    ["pj", 200],
    ["pjLain", 200],
    ["anggota", 200],
    ["orangLuar", 403],
  ])("%s -> %i", async (peran, harapan) => {
    sebagai(peran);
    expect(await status(() => requireSubclassMember("sub-a"))).toBe(harapan);
  });
});

describe("requireSubclassParticipant (memperbarui progres tugas pribadi)", () => {
  it.each<[Peran | "tanpaLogin", number]>([
    ["tanpaLogin", 401],
    ["superadmin", 403],
    ["admin", 200],
    ["pj", 200],
    ["pjLain", 200],
    ["anggota", 200],
    ["orangLuar", 403],
  ])("%s -> %i", async (peran, harapan) => {
    sebagai(peran);
    expect(await status(() => requireSubclassParticipant("sub-a"))).toBe(harapan);
  });

  it("menolak memperbarui progres di kelas yang diarsipkan dengan 409", async () => {
    sebagai("anggota", { status: "archived" });
    expect(await status(() => requireSubclassParticipant("sub-a"))).toBe(409);
  });

  it("orang luar kelas tidak terdaftar dijawab 404", async () => {
    sebagai("orangLuar", { isListed: false });
    expect(await status(() => requireSubclassParticipant("sub-a"))).toBe(404);
  });
});

describe("requireClassProgressViewer (melihat rekap progres anggota)", () => {
  it.each<[Peran | "tanpaLogin", number]>([
    ["tanpaLogin", 401],
    ["superadmin", 403],
    ["admin", 200],
    ["pj", 200],
    ["pjLain", 200],
    ["anggota", 403],
    ["orangLuar", 403],
  ])("%s -> %i", async (peran, harapan) => {
    sebagai(peran);
    expect(await status(() => requireClassProgressViewer("kelas-a"))).toBe(harapan);
  });

  it("admin kelas mendapat cakupan seluruh subkelas (managedSubclassIds: null)", async () => {
    sebagai("admin");
    await expect(requireClassProgressViewer("kelas-a")).resolves.toMatchObject({
      role: "admin",
      managedSubclassIds: null,
    });
  });

  it("PJ hanya mendapat daftar subkelas yang dipegangnya", async () => {
    sebagai("pj");
    await expect(requireClassProgressViewer("kelas-a")).resolves.toMatchObject({
      role: "member",
      managedSubclassIds: ["sub-a"],
    });
  });

  it("PJ ditolak 403 bila meminta filter subkelas yang bukan tanggung jawabnya", async () => {
    sebagai("pj");
    expect(await status(() => requireClassProgressViewer("kelas-a", { subclassId: "sub-b" }))).toBe(
      403,
    );
  });

  it("kelas yang diarsipkan tetap boleh dibaca progresnya oleh admin dan PJ", async () => {
    sebagai("pj", { status: "archived" });
    expect(await status(() => requireClassProgressViewer("kelas-a"))).toBe(200);
  });

  it("orang luar kelas tidak terdaftar dijawab 404", async () => {
    sebagai("orangLuar", { isListed: false });
    expect(await status(() => requireClassProgressViewer("kelas-a"))).toBe(404);
  });
});

describe("readClassAccess (ringkasan hak untuk frontend)", () => {
  it("admin kelas", async () => {
    sebagai("admin");
    await expect(readClassAccess("kelas-a")).resolves.toMatchObject({
      role: "admin",
      pjSubclassIds: [],
    });
  });

  it("PJ mendapat daftar subkelas yang dipegangnya", async () => {
    sebagai("pj");
    await expect(readClassAccess("kelas-a")).resolves.toMatchObject({
      role: "member",
      pjSubclassIds: ["sub-a"],
    });
  });

  it("orang luar di kelas terdaftar tidak ditolak, tetapi role-nya null", async () => {
    sebagai("orangLuar");
    await expect(readClassAccess("kelas-a")).resolves.toMatchObject({
      role: null,
      pjSubclassIds: [],
    });
    expect(subclassModel.listIdsByPj).not.toHaveBeenCalled();
  });

  it("orang luar di kelas tidak terdaftar mendapat 404", async () => {
    sebagai("orangLuar", { isListed: false });
    expect(await status(() => readClassAccess("kelas-a"))).toBe(404);
  });

  it("yang belum login mendapat 401", async () => {
    sebagai("tanpaLogin");
    expect(await status(() => readClassAccess("kelas-a"))).toBe(401);
  });
});
