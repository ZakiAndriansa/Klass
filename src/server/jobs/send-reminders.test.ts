import { beforeEach, describe, expect, it, vi } from "vitest";

import { assignmentModel } from "@/server/models/assignment";
import { pushSubscriptionModel } from "@/server/models/push-subscription";
import { isPushEnabled, sendPush } from "@/server/push";

import { buildReminderMessage, sendDueReminders } from "./send-reminders";

vi.mock("@/server/models/assignment", () => ({
  assignmentModel: { listDueReminders: vi.fn(), markReminderSent: vi.fn() },
}));

vi.mock("@/server/models/push-subscription", () => ({
  pushSubscriptionModel: { listForReminder: vi.fn(), removeExpired: vi.fn() },
}));

vi.mock("@/server/push", () => ({
  isPushEnabled: vi.fn(),
  sendPush: vi.fn(),
}));

type DueReminder = Awaited<ReturnType<typeof assignmentModel.listDueReminders>>[number];
type Recipient = Awaited<ReturnType<typeof pushSubscriptionModel.listForReminder>>[number];

const sekarang = new Date("2026-12-10T02:00:00Z"); // 09.00 WIB

function pengingat(id: string, dueAt: Date): DueReminder {
  return {
    reminder: {
      id,
      assignmentId: `tugas-${id}`,
      remindAt: new Date("2026-12-10T01:59:00Z"),
      sentAt: null,
      createdAt: sekarang,
    },
    assignment: {
      id: `tugas-${id}`,
      subclassId: "subkelas",
      title: "Laporan praktikum",
      description: null,
      dueAt,
      createdBy: "pj",
      createdAt: sekarang,
      updatedAt: sekarang,
    },
    classId: "kelas",
    subclassName: "Basis Data",
  } as DueReminder;
}

function langganan(id: string): Recipient {
  return {
    id,
    userId: `user-${id}`,
    endpoint: `https://fcm.googleapis.com/${id}`,
    p256dh: "p",
    auth: "a",
  };
}

const besok = new Date("2026-12-11T14:00:00Z"); // Jumat 21.00 WIB

describe("sendDueReminders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isPushEnabled).mockReturnValue(true);
    vi.mocked(assignmentModel.markReminderSent).mockResolvedValue(true);
    vi.mocked(pushSubscriptionModel.listForReminder).mockResolvedValue([]);
    vi.mocked(pushSubscriptionModel.removeExpired).mockResolvedValue(true);
  });

  it("tidak mengklaim pengingat apa pun bila kunci VAPID belum diisi", async () => {
    vi.mocked(isPushEnabled).mockReturnValue(false);

    await expect(sendDueReminders(sekarang)).resolves.toMatchObject({
      enabled: false,
      reminders: 0,
    });
    expect(assignmentModel.listDueReminders).not.toHaveBeenCalled();
  });

  it("mengklaim lalu mengirim ke semua penerima dan menghapus langganan yang mati", async () => {
    vi.mocked(assignmentModel.listDueReminders)
      .mockResolvedValueOnce([pengingat("p1", besok)])
      .mockResolvedValueOnce([]);
    vi.mocked(pushSubscriptionModel.listForReminder).mockResolvedValue([
      langganan("a"),
      langganan("b"),
      langganan("c"),
    ]);
    vi.mocked(sendPush)
      .mockResolvedValueOnce("sent")
      .mockResolvedValueOnce("expired")
      .mockResolvedValueOnce("failed");

    const hasil = await sendDueReminders(sekarang);

    expect(hasil).toEqual({
      enabled: true,
      reminders: 1,
      skipped: 0,
      sent: 1,
      expired: 1,
      failed: 1,
    });
    expect(assignmentModel.markReminderSent).toHaveBeenCalledWith("p1", sekarang);
    expect(vi.mocked(assignmentModel.markReminderSent).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(sendPush).mock.invocationCallOrder[0],
    );
    expect(pushSubscriptionModel.listForReminder).toHaveBeenCalledWith("kelas", "tugas-p1");
    expect(pushSubscriptionModel.removeExpired).toHaveBeenCalledExactlyOnceWith("b");
    // TTL tidak melebihi sisa waktu sampai tenggat.
    expect(vi.mocked(sendPush).mock.calls[0][2]).toBe(
      (besok.getTime() - sekarang.getTime()) / 1000,
    );
  });

  it("tidak mengirim pengingat yang sudah diklaim worker lain", async () => {
    vi.mocked(assignmentModel.listDueReminders)
      .mockResolvedValueOnce([pengingat("p1", besok)])
      .mockResolvedValueOnce([]);
    vi.mocked(assignmentModel.markReminderSent).mockResolvedValue(false);

    await expect(sendDueReminders(sekarang)).resolves.toMatchObject({ reminders: 0, sent: 0 });
    expect(sendPush).not.toHaveBeenCalled();
  });

  it("tidak mengklaim pengingat bila daftar penerima gagal diambil, supaya dicoba lagi", async () => {
    vi.mocked(assignmentModel.listDueReminders).mockResolvedValueOnce([pengingat("p1", besok)]);
    vi.mocked(pushSubscriptionModel.listForReminder).mockRejectedValue(new Error("database putus"));

    await expect(sendDueReminders(sekarang)).rejects.toThrow("database putus");
    expect(assignmentModel.markReminderSent).not.toHaveBeenCalled();
  });

  it("tetap mengirim ke perangkat lain walau langganan mati gagal dihapus", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(assignmentModel.listDueReminders)
      .mockResolvedValueOnce([pengingat("p1", besok)])
      .mockResolvedValueOnce([]);
    vi.mocked(pushSubscriptionModel.listForReminder).mockResolvedValue([
      langganan("a"),
      langganan("b"),
    ]);
    vi.mocked(sendPush).mockResolvedValueOnce("expired").mockResolvedValueOnce("sent");
    vi.mocked(pushSubscriptionModel.removeExpired).mockRejectedValue(new Error("deadlock"));

    await expect(sendDueReminders(sekarang)).resolves.toMatchObject({ sent: 1, expired: 1 });
  });

  it("mengirim paling banyak 20 perangkat sekaligus", async () => {
    vi.mocked(assignmentModel.listDueReminders)
      .mockResolvedValueOnce([pengingat("p1", besok)])
      .mockResolvedValueOnce([]);
    vi.mocked(pushSubscriptionModel.listForReminder).mockResolvedValue(
      Array.from({ length: 45 }, (_, i) => langganan(String(i))),
    );
    let berjalan = 0;
    let puncak = 0;
    vi.mocked(sendPush).mockImplementation(async () => {
      berjalan += 1;
      puncak = Math.max(puncak, berjalan);
      await new Promise((selesai) => setTimeout(selesai, 1));
      berjalan -= 1;
      return "sent";
    });

    await expect(sendDueReminders(sekarang)).resolves.toMatchObject({ sent: 45 });
    expect(puncak).toBe(20);
  });

  it("melewati pengingat yang tenggat tugasnya sudah lewat", async () => {
    vi.mocked(assignmentModel.listDueReminders)
      .mockResolvedValueOnce([pengingat("p1", new Date("2026-12-09T00:00:00Z"))])
      .mockResolvedValueOnce([]);

    await expect(sendDueReminders(sekarang)).resolves.toMatchObject({ reminders: 1, skipped: 1 });
    expect(assignmentModel.markReminderSent).toHaveBeenCalled();
    expect(pushSubscriptionModel.listForReminder).not.toHaveBeenCalled();
    expect(sendPush).not.toHaveBeenCalled();
  });

  it("mengambil batch berikutnya sampai kosong, dengan batas putaran", async () => {
    vi.mocked(assignmentModel.listDueReminders).mockResolvedValue([pengingat("p1", besok)]);

    await sendDueReminders(sekarang);

    expect(assignmentModel.listDueReminders).toHaveBeenCalledTimes(20);
    expect(assignmentModel.listDueReminders).toHaveBeenCalledWith(sekarang, 50);
  });
});

describe("buildReminderMessage", () => {
  it("menulis tenggat dalam WIB dan membuka halaman progres kelas", () => {
    expect(buildReminderMessage(pengingat("p1", besok))).toEqual({
      title: "Pengingat tugas: Laporan praktikum",
      body: "Basis Data · tenggat Jumat, 11 Des 21.00 WIB",
      url: "/classes/kelas/progress",
      tag: "tugas-tugas-p1",
    });
  });

  it("memotong judul yang terlalu panjang", () => {
    const baris = pengingat("p1", besok);
    baris.assignment.title = "a".repeat(200);

    const { title } = buildReminderMessage(baris);

    expect(title).toHaveLength(80);
    expect(title.endsWith("…")).toBe(true);
  });
});
