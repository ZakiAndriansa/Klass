import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import { requireAuth } from "@/server/auth";
import { ConflictError, UnauthorizedError, NotFoundError } from "@/server/http/errors";
import { pushSubscriptionModel } from "@/server/models/push-subscription";

import {
  getPushPublicKey,
  subscribePush,
  unsubscribePush,
  listPushSubscriptions,
} from "@/server/controllers/push-subscription";

vi.mock("@/server/models/push-subscription", () => ({
  pushSubscriptionModel: {
    save: vi.fn(),
    remove: vi.fn(),
    listByUser: vi.fn(),
  },
}));

vi.mock("@/server/auth", () => ({
  requireAuth: vi.fn(),
}));

vi.mock("@/server/push", () => ({
  getVapidPublicKey: vi.fn(() => "kunci-publik-vapid"),
}));

type AuthUser = Awaited<ReturnType<typeof requireAuth>>;

const mockUser = {
  id: "user-1",
  name: "Anggota Contoh",
  email: "anggota@klass.test",
  image: null,
  isSuperadmin: false,
} as unknown as AuthUser;

const sampleEndpoint = "https://fcm.googleapis.com/fcm/send/abc123";

describe("push subscription controller - subscribePush", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil menyimpan langganan push tanpa mengembalikan kunci rahasia", async () => {
    const sekarang = new Date();
    vi.mocked(requireAuth).mockResolvedValue(mockUser);
    vi.mocked(pushSubscriptionModel.save).mockResolvedValue({
      id: "sub-push-1",
      userId: "user-1",
      endpoint: sampleEndpoint,
      p256dh: "kunci-p256dh",
      auth: "kunci-auth",
      createdAt: sekarang,
      isNew: true,
    });

    const { data: hasil, isNew } = await subscribePush({
      userId: "user-palsu",
      endpoint: sampleEndpoint,
      p256dh: "kunci-p256dh",
      auth: "kunci-auth",
    });

    expect(requireAuth).toHaveBeenCalled();
    expect(pushSubscriptionModel.save).toHaveBeenCalledWith({
      userId: "user-1",
      endpoint: sampleEndpoint,
      p256dh: "kunci-p256dh",
      auth: "kunci-auth",
    });
    expect(hasil).toEqual({
      id: "sub-push-1",
      userId: "user-1",
      endpoint: sampleEndpoint,
      createdAt: sekarang.toISOString(),
    });
    expect(hasil).not.toHaveProperty("p256dh");
    expect(hasil).not.toHaveProperty("auth");
    expect(isNew).toBe(true);
  });

  it("menandai isNew false bila endpoint sudah terdaftar milik pengguna yang sama", async () => {
    vi.mocked(requireAuth).mockResolvedValue(mockUser);
    vi.mocked(pushSubscriptionModel.save).mockResolvedValue({
      id: "sub-push-1",
      userId: "user-1",
      endpoint: sampleEndpoint,
      p256dh: "kunci-p256dh",
      auth: "kunci-auth",
      createdAt: new Date(),
      isNew: false,
    });

    const { isNew } = await subscribePush({
      endpoint: sampleEndpoint,
      p256dh: "kunci-p256dh",
      auth: "kunci-auth",
    });

    expect(isNew).toBe(false);
  });

  it.each([
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/QGx1",
    "https://wns2-sg2p.notify.windows.com/w/?token=abc",
  ])("menerima endpoint layanan push resmi: %s", async (endpoint) => {
    vi.mocked(requireAuth).mockResolvedValue(mockUser);
    vi.mocked(pushSubscriptionModel.save).mockResolvedValue({
      id: "sub-push-1",
      userId: "user-1",
      endpoint,
      p256dh: "kunci-p256dh",
      auth: "kunci-auth",
      createdAt: new Date(),
      isNew: true,
    });

    await expect(
      subscribePush({ endpoint, p256dh: "kunci-p256dh", auth: "kunci-auth" }),
    ).resolves.toMatchObject({ data: { endpoint } });
  });

  it.each([
    "https://push.example.test/sub/abc123",
    "https://fcm.googleapis.com.evil.test/fcm/send/abc",
    "https://evilnotify.windows.com/w",
    "https://127.0.0.1/push",
  ])("menolak endpoint di luar layanan push resmi: %s", async (endpoint) => {
    await expect(
      subscribePush({ endpoint, p256dh: "kunci-p256dh", auth: "kunci-auth" }),
    ).rejects.toThrow(ZodError);
    expect(requireAuth).not.toHaveBeenCalled();
    expect(pushSubscriptionModel.save).not.toHaveBeenCalled();
  });

  it("menolak pendaftaran bila pemanggil belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError("Kamu harus login lebih dulu."));

    await expect(
      subscribePush({
        endpoint: sampleEndpoint,
        p256dh: "kunci-p256dh",
        auth: "kunci-auth",
      }),
    ).rejects.toThrow(UnauthorizedError);
    expect(pushSubscriptionModel.save).not.toHaveBeenCalled();
  });

  it("meneruskan ConflictError bila endpoint sudah terdaftar oleh pengguna lain", async () => {
    vi.mocked(requireAuth).mockResolvedValue(mockUser);
    vi.mocked(pushSubscriptionModel.save).mockRejectedValue(
      new ConflictError("Endpoint push sudah terdaftar."),
    );

    await expect(
      subscribePush({
        endpoint: sampleEndpoint,
        p256dh: "kunci-p256dh",
        auth: "kunci-auth",
      }),
    ).rejects.toThrow(ConflictError);
  });

  it("menolak bila endpoint bukan URL http/https atau kunci kosong (validasi Zod)", async () => {
    await expect(
      subscribePush({
        endpoint: "bukan-url",
        p256dh: "kunci-p256dh",
        auth: "kunci-auth",
      }),
    ).rejects.toThrow(ZodError);

    await expect(
      subscribePush({
        endpoint: sampleEndpoint,
        p256dh: "   ",
        auth: "kunci-auth",
      }),
    ).rejects.toThrow(ZodError);

    expect(requireAuth).not.toHaveBeenCalled();
    expect(pushSubscriptionModel.save).not.toHaveBeenCalled();
  });
});

describe("push subscription controller - unsubscribePush", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil menghapus langganan push milik pengguna yang sedang login", async () => {
    vi.mocked(requireAuth).mockResolvedValue(mockUser);
    vi.mocked(pushSubscriptionModel.remove).mockResolvedValue(true);

    const hasil = await unsubscribePush({ endpoint: sampleEndpoint });

    expect(requireAuth).toHaveBeenCalled();
    expect(pushSubscriptionModel.remove).toHaveBeenCalledWith("user-1", sampleEndpoint);
    expect(hasil).toBeNull();
  });

  it("menolak penghapusan bila pemanggil belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError("Kamu harus login lebih dulu."));

    await expect(unsubscribePush({ endpoint: sampleEndpoint })).rejects.toThrow(UnauthorizedError);
    expect(pushSubscriptionModel.remove).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila langganan tidak ditemukan untuk pengguna ini", async () => {
    vi.mocked(requireAuth).mockResolvedValue(mockUser);
    vi.mocked(pushSubscriptionModel.remove).mockResolvedValue(false);

    await expect(unsubscribePush({ endpoint: sampleEndpoint })).rejects.toThrow(NotFoundError);
  });

  it("menolak bila endpoint bukan URL yang valid (validasi Zod)", async () => {
    await expect(unsubscribePush({ endpoint: "bukan-url" })).rejects.toThrow(ZodError);

    expect(requireAuth).not.toHaveBeenCalled();
    expect(pushSubscriptionModel.remove).not.toHaveBeenCalled();
  });
});

describe("push subscription controller - listPushSubscriptions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil daftar langganan milik pengguna tanpa kunci rahasia", async () => {
    const sekarang = new Date();
    vi.mocked(requireAuth).mockResolvedValue(mockUser);
    vi.mocked(pushSubscriptionModel.listByUser).mockResolvedValue({
      rows: [
        {
          id: "sub-push-1",
          userId: "user-1",
          endpoint: sampleEndpoint,
          p256dh: "kunci-p256dh",
          auth: "kunci-auth",
          createdAt: sekarang,
        },
      ],
      total: 1,
    });

    const hasil = await listPushSubscriptions({ page: "1", limit: "20" });

    expect(requireAuth).toHaveBeenCalled();
    expect(pushSubscriptionModel.listByUser).toHaveBeenCalledWith("user-1", {
      page: 1,
      limit: 20,
    });
    expect(hasil).toEqual({
      data: [
        {
          id: "sub-push-1",
          userId: "user-1",
          endpoint: sampleEndpoint,
          createdAt: sekarang.toISOString(),
        },
      ],
      meta: { page: 1, limit: 20, total: 1 },
    });
    expect(hasil.data[0]).not.toHaveProperty("p256dh");
    expect(hasil.data[0]).not.toHaveProperty("auth");
  });

  it("menolak bila pemanggil belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError("Kamu harus login lebih dulu."));

    await expect(listPushSubscriptions()).rejects.toThrow(UnauthorizedError);
    expect(pushSubscriptionModel.listByUser).not.toHaveBeenCalled();
  });

  it("menolak bila query limit melebihi 100 (validasi Zod)", async () => {
    await expect(listPushSubscriptions({ limit: "101" })).rejects.toThrow(ZodError);

    expect(requireAuth).not.toHaveBeenCalled();
    expect(pushSubscriptionModel.listByUser).not.toHaveBeenCalled();
  });
});

describe("push subscription controller - getPushPublicKey", () => {
  it("memberikan kunci publik VAPID tanpa perlu login", () => {
    expect(getPushPublicKey()).toEqual({ publicKey: "kunci-publik-vapid" });
    expect(requireAuth).not.toHaveBeenCalled();
  });
});
