import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "@/server/http/errors";
import { assignmentModel } from "@/server/models/assignment";
import {
  requireClassMember,
  requireClassProgressViewer,
  requireSubclassManager,
  requireSubclassMember,
  requireSubclassParticipant,
} from "@/server/permissions";

import {
  createAssignment,
  updateAssignment,
  deleteAssignment,
  listAssignments,
  getAssignment,
  listAssignmentsByClass,
  updateMyAssignmentProgress,
  getMyClassProgress,
  getClassProgress,
} from "@/server/controllers/assignment";

// Mocking model Fadlan
vi.mock("@/server/models/assignment", () => ({
  assignmentModel: {
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    findById: vi.fn(),
    listBySubclass: vi.fn(),
    listByClass: vi.fn(),
    listReminders: vi.fn(),
    upsertProgress: vi.fn(),
    listMyProgressByClass: vi.fn(),
    listClassProgress: vi.fn(),
  },
}));

// Mocking lapisan izin Zaki
vi.mock("@/server/permissions", () => ({
  requireClassMember: vi.fn(),
  requireClassProgressViewer: vi.fn(),
  requireSubclassManager: vi.fn(),
  requireSubclassMember: vi.fn(),
  requireSubclassParticipant: vi.fn(),
}));

type AksesPengelola = Awaited<ReturnType<typeof requireSubclassManager>>;

const mockAksesPj = {
  user: {
    id: "user-pj",
    name: "PJ Contoh",
    email: "pj@klass.test",
    image: null,
    isSuperadmin: false,
  },
  role: "member" as const,
  classData: { id: "kelas-abc", status: "active" },
  subclass: { id: "sub-1", classId: "kelas-abc", name: "Basis Data" },
} as unknown as AksesPengelola;

const dueAt = new Date("2026-11-25T12:00:00.000Z");
const remindAt = new Date("2026-11-24T12:00:00.000Z");

// Waktu "sekarang" dikunci sebelum semua tanggal contoh, karena pengingat yang sudah
// lewat ditolak. Tanpa ini tes akan gagal begitu tanggal contoh terlewati.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-20T00:00:00.000Z"));
});
afterAll(() => {
  vi.useRealTimers();
});

describe("tugas controller - createAssignment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil membuat tugas beserta pengingat bila pemanggil pengelola subkelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(assignmentModel.create).mockResolvedValue({
      id: "tugas-1",
      subclassId: "sub-1",
      createdBy: "user-pj",
      title: "Makalah Normalisasi",
      description: "Minimal 5 halaman",
      dueAt,
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(assignmentModel.listReminders).mockResolvedValue([
      {
        id: "rem-1",
        assignmentId: "tugas-1",
        remindAt,
        sentAt: null,
        createdAt: sekarang,
      },
    ]);

    const hasil = await createAssignment("sub-1", {
      title: "Makalah Normalisasi",
      description: "Minimal 5 halaman",
      dueAt: dueAt.toISOString(),
      reminderTimes: [remindAt.toISOString()],
    });

    expect(requireSubclassManager).toHaveBeenCalledWith("sub-1");
    expect(assignmentModel.create).toHaveBeenCalledWith(
      {
        subclassId: "sub-1",
        createdBy: "user-pj",
        title: "Makalah Normalisasi",
        description: "Minimal 5 halaman",
        dueAt,
      },
      [remindAt],
    );
    expect(assignmentModel.listReminders).toHaveBeenCalledWith("tugas-1");
    expect(hasil).toEqual({
      id: "tugas-1",
      subclassId: "sub-1",
      createdBy: "user-pj",
      title: "Makalah Normalisasi",
      description: "Minimal 5 halaman",
      dueAt: dueAt.toISOString(),
      createdAt: sekarang.toISOString(),
      updatedAt: sekarang.toISOString(),
      reminders: [
        {
          id: "rem-1",
          assignmentId: "tugas-1",
          remindAt: remindAt.toISOString(),
          sentAt: null,
          createdAt: sekarang.toISOString(),
        },
      ],
    });
  });

  it("memakai id pengguna dari sesi untuk createdBy dan mengubah description kosong jadi null", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(assignmentModel.create).mockResolvedValue({
      id: "tugas-2",
      subclassId: "sub-1",
      createdBy: "user-pj",
      title: "Latihan ERD",
      description: null,
      dueAt,
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(assignmentModel.listReminders).mockResolvedValue([]);

    await createAssignment("sub-1", {
      createdBy: "user-palsu",
      title: "Latihan ERD",
      description: "   ",
      dueAt: dueAt.toISOString(),
    });

    expect(assignmentModel.create).toHaveBeenCalledWith(
      {
        subclassId: "sub-1",
        createdBy: "user-pj",
        title: "Latihan ERD",
        description: null,
        dueAt,
      },
      [],
    );
  });

  it("menolak pembuatan bila pemanggil belum login", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new UnauthorizedError("Kamu harus login lebih dulu."),
    );

    await expect(
      createAssignment("sub-1", {
        title: "Makalah",
        dueAt: dueAt.toISOString(),
      }),
    ).rejects.toThrow(UnauthorizedError);
    expect(assignmentModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan bila pemanggil bukan admin kelas atau PJ subkelas", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ForbiddenError("Hanya admin kelas atau PJ subkelas ini yang boleh melakukan ini."),
    );

    await expect(
      createAssignment("sub-1", {
        title: "Makalah",
        dueAt: dueAt.toISOString(),
      }),
    ).rejects.toThrow(ForbiddenError);
    expect(assignmentModel.create).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila subkelas tidak ditemukan", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new NotFoundError("Subkelas tidak ditemukan."),
    );

    await expect(
      createAssignment("sub-palsu", {
        title: "Makalah",
        dueAt: dueAt.toISOString(),
      }),
    ).rejects.toThrow(NotFoundError);
    expect(assignmentModel.create).not.toHaveBeenCalled();
  });

  it("melempar ConflictError bila kelas sudah diarsipkan", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ConflictError("Kelas ini sudah diarsipkan, jadi isinya tidak bisa diubah."),
    );

    await expect(
      createAssignment("sub-1", {
        title: "Makalah",
        dueAt: dueAt.toISOString(),
      }),
    ).rejects.toThrow(ConflictError);
    expect(assignmentModel.create).not.toHaveBeenCalled();
  });

  it("menolak bila judul kosong atau melebihi 150 karakter (validasi Zod)", async () => {
    await expect(
      createAssignment("sub-1", { title: "   ", dueAt: dueAt.toISOString() }),
    ).rejects.toThrow(ZodError);

    await expect(
      createAssignment("sub-1", { title: "a".repeat(151), dueAt: dueAt.toISOString() }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(assignmentModel.create).not.toHaveBeenCalled();
  });

  it("menolak bila dueAt bukan tanggal ISO 8601 yang valid (validasi Zod)", async () => {
    await expect(
      createAssignment("sub-1", { title: "Makalah", dueAt: "25 Nov 2026" }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(assignmentModel.create).not.toHaveBeenCalled();
  });

  it("menolak bila waktu pengingat tidak sebelum tenggat tugas (validasi Zod)", async () => {
    await expect(
      createAssignment("sub-1", {
        title: "Makalah",
        dueAt: dueAt.toISOString(),
        reminderTimes: [dueAt.toISOString()],
      }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(assignmentModel.create).not.toHaveBeenCalled();
  });

  it("menolak bila waktu pengingat sudah lewat (validasi Zod)", async () => {
    await expect(
      createAssignment("sub-1", {
        title: "Makalah",
        dueAt: dueAt.toISOString(),
        reminderTimes: ["2026-11-19T12:00:00.000Z"],
      }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(assignmentModel.create).not.toHaveBeenCalled();
  });
});

describe("tugas controller - updateAssignment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengubah sebagian field tugas beserta pengingatnya", async () => {
    const sekarang = new Date();
    const dueBaru = new Date("2026-11-28T12:00:00.000Z");
    const remindBaru = new Date("2026-11-27T12:00:00.000Z");

    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(assignmentModel.findById).mockResolvedValue({
      id: "tugas-1",
      subclassId: "sub-1",
      createdBy: "user-pj",
      title: "Makalah",
      description: null,
      dueAt,
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(assignmentModel.update).mockResolvedValue({
      id: "tugas-1",
      subclassId: "sub-1",
      createdBy: "user-pj",
      title: "Makalah Final",
      description: null,
      dueAt: dueBaru,
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(assignmentModel.listReminders).mockResolvedValue([
      {
        id: "rem-2",
        assignmentId: "tugas-1",
        remindAt: remindBaru,
        sentAt: null,
        createdAt: sekarang,
      },
    ]);

    const hasil = await updateAssignment("sub-1", "tugas-1", {
      title: "Makalah Final",
      dueAt: dueBaru.toISOString(),
      reminderTimes: [remindBaru.toISOString()],
    });

    expect(requireSubclassManager).toHaveBeenCalledWith("sub-1");
    expect(assignmentModel.findById).toHaveBeenCalledWith("kelas-abc", "tugas-1");
    expect(assignmentModel.update).toHaveBeenCalledWith(
      "kelas-abc",
      "tugas-1",
      { title: "Makalah Final", dueAt: dueBaru },
      [remindBaru],
    );
    expect(hasil.title).toBe("Makalah Final");
    expect(hasil.reminders).toHaveLength(1);
  });

  it("meneruskan ConflictError saat tenggat diubah tanpa menyertakan jadwal pengingat baru", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(assignmentModel.findById).mockResolvedValue({
      id: "tugas-1",
      subclassId: "sub-1",
      createdBy: "user-pj",
      title: "Makalah",
      description: null,
      dueAt,
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(assignmentModel.update).mockRejectedValue(
      new ConflictError("Sertakan jadwal pengingat baru saat mengubah tenggat tugas."),
    );

    await expect(
      updateAssignment("sub-1", "tugas-1", { dueAt: "2026-11-28T12:00:00.000Z" }),
    ).rejects.toThrow(ConflictError);
  });

  it("meneruskan ValidationError saat reminderTimes baru tidak sebelum tenggat lama", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(assignmentModel.findById).mockResolvedValue({
      id: "tugas-1",
      subclassId: "sub-1",
      createdBy: "user-pj",
      title: "Makalah",
      description: null,
      dueAt,
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(assignmentModel.update).mockRejectedValue(
      new ValidationError("Waktu pengingat harus sebelum tenggat tugas."),
    );

    await expect(
      updateAssignment("sub-1", "tugas-1", { reminderTimes: ["2026-11-26T12:00:00.000Z"] }),
    ).rejects.toThrow(ValidationError);
  });

  it("menolak pengubahan bila body kosong (validasi Zod)", async () => {
    await expect(updateAssignment("sub-1", "tugas-1", {})).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(assignmentModel.update).not.toHaveBeenCalled();
  });

  it("menolak pengubahan bila dueAt dan reminderTimes dikirim tidak valid (validasi Zod)", async () => {
    await expect(
      updateAssignment("sub-1", "tugas-1", {
        dueAt: dueAt.toISOString(),
        reminderTimes: [dueAt.toISOString()],
      }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(assignmentModel.update).not.toHaveBeenCalled();
  });

  it("menolak pengubahan bila waktu pengingat baru sudah lewat (validasi Zod)", async () => {
    await expect(
      updateAssignment("sub-1", "tugas-1", { reminderTimes: ["2026-11-19T12:00:00.000Z"] }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(assignmentModel.update).not.toHaveBeenCalled();
  });

  it("menolak pengubahan bila pemanggil bukan pengelola subkelas (ForbiddenError)", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ForbiddenError("Hanya admin kelas atau PJ subkelas ini yang boleh melakukan ini."),
    );

    await expect(updateAssignment("sub-1", "tugas-1", { title: "Baru" })).rejects.toThrow(
      ForbiddenError,
    );
    expect(assignmentModel.findById).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila tugas tidak ditemukan atau milik subkelas lain", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(assignmentModel.findById).mockResolvedValue({
      id: "tugas-sub-lain",
      subclassId: "sub-2",
      createdBy: "user-pj",
      title: "Tugas Subkelas Lain",
      description: null,
      dueAt,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    await expect(updateAssignment("sub-1", "tugas-sub-lain", { title: "Baru" })).rejects.toThrow(
      NotFoundError,
    );
    expect(assignmentModel.update).not.toHaveBeenCalled();
  });
});

describe("tugas controller - deleteAssignment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil menghapus tugas bila pemanggil pengelola subkelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(assignmentModel.findById).mockResolvedValue({
      id: "tugas-1",
      subclassId: "sub-1",
      createdBy: "user-pj",
      title: "Makalah",
      description: null,
      dueAt,
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(assignmentModel.remove).mockResolvedValue(true);

    const hasil = await deleteAssignment("sub-1", "tugas-1");

    expect(requireSubclassManager).toHaveBeenCalledWith("sub-1");
    expect(assignmentModel.findById).toHaveBeenCalledWith("kelas-abc", "tugas-1");
    expect(assignmentModel.remove).toHaveBeenCalledWith("kelas-abc", "tugas-1");
    expect(hasil).toBeNull();
  });

  it("menolak penghapusan bila pemanggil bukan pengelola subkelas (ForbiddenError)", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ForbiddenError("Hanya admin kelas atau PJ subkelas ini yang boleh melakukan ini."),
    );

    await expect(deleteAssignment("sub-1", "tugas-1")).rejects.toThrow(ForbiddenError);
    expect(assignmentModel.remove).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila tugas tidak ditemukan atau milik subkelas lain", async () => {
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(assignmentModel.findById).mockResolvedValue(null as never);

    await expect(deleteAssignment("sub-1", "tugas-palsu")).rejects.toThrow(NotFoundError);
    expect(assignmentModel.remove).not.toHaveBeenCalled();
  });
});

describe("tugas controller - listAssignments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil daftar tugas subkelas dengan pagination bawaan", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(assignmentModel.listBySubclass).mockResolvedValue({
      rows: [
        {
          id: "tugas-1",
          subclassId: "sub-1",
          createdBy: "user-pj",
          title: "Makalah",
          description: null,
          dueAt,
          createdAt: sekarang,
          updatedAt: sekarang,
        },
      ],
      total: 1,
    });

    const hasil = await listAssignments("sub-1");

    expect(requireSubclassMember).toHaveBeenCalledWith("sub-1");
    expect(assignmentModel.listBySubclass).toHaveBeenCalledWith("sub-1", { page: 1, limit: 20 });
    expect(hasil).toEqual({
      data: [
        {
          id: "tugas-1",
          subclassId: "sub-1",
          createdBy: "user-pj",
          title: "Makalah",
          description: null,
          dueAt: dueAt.toISOString(),
          createdAt: sekarang.toISOString(),
          updatedAt: sekarang.toISOString(),
        },
      ],
      meta: { page: 1, limit: 20, total: 1 },
    });
  });

  it("menolak bila pemanggil bukan anggota kelas (ForbiddenError)", async () => {
    vi.mocked(requireSubclassMember).mockRejectedValue(
      new ForbiddenError("Kamu belum menjadi anggota kelas ini."),
    );

    await expect(listAssignments("sub-1")).rejects.toThrow(ForbiddenError);
    expect(assignmentModel.listBySubclass).not.toHaveBeenCalled();
  });

  it("menolak bila query limit melebihi 100 (validasi Zod)", async () => {
    await expect(listAssignments("sub-1", { limit: "101" })).rejects.toThrow(ZodError);
    expect(requireSubclassMember).not.toHaveBeenCalled();
    expect(assignmentModel.listBySubclass).not.toHaveBeenCalled();
  });
});

describe("tugas controller - getAssignment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil detail tugas beserta pengingatnya bila pemanggil anggota kelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(assignmentModel.findById).mockResolvedValue({
      id: "tugas-1",
      subclassId: "sub-1",
      createdBy: "user-pj",
      title: "Makalah",
      description: "Bab 1-3",
      dueAt,
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(assignmentModel.listReminders).mockResolvedValue([
      {
        id: "rem-1",
        assignmentId: "tugas-1",
        remindAt,
        sentAt: null,
        createdAt: sekarang,
      },
    ]);

    const hasil = await getAssignment("sub-1", "tugas-1");

    expect(requireSubclassMember).toHaveBeenCalledWith("sub-1");
    expect(assignmentModel.findById).toHaveBeenCalledWith("kelas-abc", "tugas-1");
    expect(assignmentModel.listReminders).toHaveBeenCalledWith("tugas-1");
    expect(hasil.id).toBe("tugas-1");
    expect(hasil.reminders).toHaveLength(1);
  });

  it("menolak bila pemanggil belum login (UnauthorizedError)", async () => {
    vi.mocked(requireSubclassMember).mockRejectedValue(
      new UnauthorizedError("Kamu harus login lebih dulu."),
    );

    await expect(getAssignment("sub-1", "tugas-1")).rejects.toThrow(UnauthorizedError);
    expect(assignmentModel.findById).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila tugas tidak ditemukan atau milik subkelas lain", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(assignmentModel.findById).mockResolvedValue({
      id: "tugas-sub-lain",
      subclassId: "sub-2",
      createdBy: "user-pj",
      title: "Tugas Lain",
      description: null,
      dueAt,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    await expect(getAssignment("sub-1", "tugas-sub-lain")).rejects.toThrow(NotFoundError);
    expect(assignmentModel.listReminders).not.toHaveBeenCalled();
  });
});

describe("tugas controller - listAssignmentsByClass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil seluruh daftar tugas kelas bila pemanggil anggota kelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireClassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(assignmentModel.listByClass).mockResolvedValue({
      rows: [
        {
          id: "tugas-1",
          subclassId: "sub-1",
          createdBy: "user-pj",
          title: "Makalah",
          description: null,
          dueAt,
          createdAt: sekarang,
          updatedAt: sekarang,
        },
      ],
      total: 1,
    });

    const hasil = await listAssignmentsByClass("kelas-abc", { page: "1", limit: "20" });

    expect(requireClassMember).toHaveBeenCalledWith("kelas-abc");
    expect(assignmentModel.listByClass).toHaveBeenCalledWith("kelas-abc", { page: 1, limit: 20 });
    expect(hasil.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(hasil.data).toHaveLength(1);
  });

  it("menolak bila pemanggil bukan anggota kelas (ForbiddenError)", async () => {
    vi.mocked(requireClassMember).mockRejectedValue(
      new ForbiddenError("Kamu belum menjadi anggota kelas ini."),
    );

    await expect(listAssignmentsByClass("kelas-abc")).rejects.toThrow(ForbiddenError);
    expect(assignmentModel.listByClass).not.toHaveBeenCalled();
  });

  it("menolak bila query page tidak valid (validasi Zod)", async () => {
    await expect(listAssignmentsByClass("kelas-abc", { page: "0" })).rejects.toThrow(ZodError);
    expect(requireClassMember).not.toHaveBeenCalled();
    expect(assignmentModel.listByClass).not.toHaveBeenCalled();
  });
});

describe("tugas controller - updateMyAssignmentProgress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil memperbarui status progres tugas milik sendiri", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassParticipant).mockResolvedValue(mockAksesPj as never);
    vi.mocked(assignmentModel.upsertProgress).mockResolvedValue({
      assignmentId: "tugas-1",
      userId: "user-pj",
      status: "done",
      updatedAt: sekarang,
    });

    const hasil = await updateMyAssignmentProgress("sub-1", "tugas-1", { status: "done" });

    expect(requireSubclassParticipant).toHaveBeenCalledWith("sub-1");
    expect(assignmentModel.upsertProgress).toHaveBeenCalledWith(
      "kelas-abc",
      "sub-1",
      "tugas-1",
      "user-pj",
      "done",
    );
    expect(hasil).toEqual({
      assignmentId: "tugas-1",
      userId: "user-pj",
      status: "done",
      updatedAt: sekarang.toISOString(),
    });
  });

  it("menolak status tidak valid dengan ZodError sebelum cek izin", async () => {
    await expect(
      updateMyAssignmentProgress("sub-1", "tugas-1", { status: "selesai" }),
    ).rejects.toThrow(ZodError);
    expect(requireSubclassParticipant).not.toHaveBeenCalled();
  });

  it("menolak bila pemanggil bukan anggota aktif atau kelas arsip", async () => {
    vi.mocked(requireSubclassParticipant).mockRejectedValue(
      new ConflictError("Kelas ini sudah diarsipkan, jadi isinya tidak bisa diubah."),
    );

    await expect(
      updateMyAssignmentProgress("sub-1", "tugas-1", { status: "doing" }),
    ).rejects.toThrow(ConflictError);
  });

  it("melempar NotFoundError bila tugas tidak ditemukan di subkelas tersebut", async () => {
    vi.mocked(requireSubclassParticipant).mockResolvedValue(mockAksesPj as never);
    vi.mocked(assignmentModel.upsertProgress).mockResolvedValue(null);

    await expect(
      updateMyAssignmentProgress("sub-1", "tugas-hilang", { status: "doing" }),
    ).rejects.toThrow(NotFoundError);
  });
});

describe("tugas controller - getMyClassProgress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengembalikan progres milik anggota", async () => {
    const sekarang = new Date();
    vi.mocked(requireClassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(assignmentModel.listMyProgressByClass).mockResolvedValue([
      { assignmentId: "tugas-1", userId: "user-pj", status: "doing", updatedAt: sekarang },
    ]);

    const hasil = await getMyClassProgress("kelas-abc");

    expect(assignmentModel.listMyProgressByClass).toHaveBeenCalledWith("kelas-abc", "user-pj");
    expect(hasil.items).toEqual([
      {
        assignmentId: "tugas-1",
        userId: "user-pj",
        status: "doing",
        updatedAt: sekarang.toISOString(),
      },
    ]);
  });

  it("mengembalikan daftar kosong untuk superadmin yang bukan anggota kelas", async () => {
    vi.mocked(requireClassMember).mockResolvedValue({
      ...mockAksesPj,
      role: null,
    } as never);

    const hasil = await getMyClassProgress("kelas-abc");

    expect(hasil).toEqual({ items: [] });
    expect(assignmentModel.listMyProgressByClass).not.toHaveBeenCalled();
  });
});

describe("tugas controller - getClassProgress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menghitung rekap todo/doing/done dan peta status per anggota untuk PJ subkelas", async () => {
    vi.mocked(requireClassProgressViewer).mockResolvedValue({
      ...mockAksesPj,
      managedSubclassIds: ["sub-1"],
    } as never);
    vi.mocked(assignmentModel.listClassProgress).mockResolvedValue({
      assignments: [{ id: "tugas-1", subclassId: "sub-1", title: "Makalah", dueAt }],
      members: [
        { userId: "u-1", name: "Ani", image: null, role: "admin" },
        { userId: "u-2", name: "Budi", image: null, role: "member" },
        { userId: "u-3", name: "Citra", image: null, role: "member" },
      ],
      progress: [
        { assignmentId: "tugas-1", userId: "u-1", status: "done" },
        { assignmentId: "tugas-1", userId: "u-2", status: "doing" },
      ],
    });

    const hasil = await getClassProgress("kelas-abc");

    expect(requireClassProgressViewer).toHaveBeenCalledWith("kelas-abc", {
      subclassId: undefined,
    });
    expect(assignmentModel.listClassProgress).toHaveBeenCalledWith("kelas-abc", ["sub-1"]);
    expect(hasil).toEqual({
      managedSubclassIds: ["sub-1"],
      assignments: [
        {
          id: "tugas-1",
          subclassId: "sub-1",
          title: "Makalah",
          dueAt: dueAt.toISOString(),
          counts: { todo: 1, doing: 1, done: 1 },
        },
      ],
      members: [
        { userId: "u-1", name: "Ani", image: null, role: "admin", statuses: { "tugas-1": "done" } },
        {
          userId: "u-2",
          name: "Budi",
          image: null,
          role: "member",
          statuses: { "tugas-1": "doing" },
        },
        { userId: "u-3", name: "Citra", image: null, role: "member", statuses: {} },
      ],
    });
  });

  it("menolak anggota biasa dengan ForbiddenError", async () => {
    vi.mocked(requireClassProgressViewer).mockRejectedValue(
      new ForbiddenError("Hanya admin kelas atau PJ subkelas yang boleh melihat progres anggota."),
    );

    await expect(getClassProgress("kelas-abc")).rejects.toThrow(ForbiddenError);
    expect(assignmentModel.listClassProgress).not.toHaveBeenCalled();
  });
});
