"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Ban, Search, ShieldCheck, ShieldOff, UserMinus, Users, X } from "lucide-react";

import { AvatarPengguna } from "@/components/shared/avatar-pengguna";
import { Dialog } from "@/components/shared/dialog";
import { Field, FieldError, FieldHint, FieldLabel, FieldTextarea } from "@/components/shared/form";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { hakKelas, type AksesKelas } from "@/lib/akses-kelas";
import { cn } from "@/lib/utils";
import type { ClassBanDto } from "@/types/api/class-member";
import type { SubclassPjDto } from "@/types/api/subclass";

import { formatTanggal, pesanField } from "./bantuan";
import type { AnggotaItem, BlokirItem, PeranAnggota, SubkelasItem } from "./tipe";

const filterPeran: (PeranAnggota | "Semua")[] = ["Semua", "Admin kelas", "PJ", "Anggota"];

/**
 * Daftar anggota kelas dengan pencarian, filter peran, dan (khusus admin kelas)
 * pengelolaan PJ subkelas, keluarkan (kick), blokir (ban), dan daftar blokir.
 *
 * Aturan keamanan server yang ikut dicerminkan di tampilan:
 * - Admin hanya bisa mengeluarkan/memblokir anggota biasa (`role === "member"`),
 *   tidak bisa menyasar sesama admin atau diri sendiri.
 * - Daftar blokir tetap dapat dibaca admin walau kelas diarsipkan, tetapi tombol
 *   ubah/buka blokir disembunyikan saat `hak.terkunci`.
 */
export function DaftarAnggota({
  classId,
  anggota,
  subkelas,
  blokir,
  kodeUndangan,
  memberLimit,
  akses,
  penggunaId,
}: {
  classId: string;
  anggota: AnggotaItem[];
  subkelas: SubkelasItem[];
  blokir: BlokirItem[];
  kodeUndangan: string | null;
  memberLimit: number | null;
  akses: AksesKelas;
  penggunaId: string;
}) {
  const router = useRouter();
  const hak = hakKelas(akses);
  const { daftar: daftarToast, tampilkan, tutup } = useToast();

  const [cari, setCari] = useState("");
  const [peran, setPeran] = useState<(typeof filterPeran)[number]>("Semua");
  const [kelolaPjTarget, setKelolaPjTarget] = useState<AnggotaItem | null>(null);
  const [kickTarget, setKickTarget] = useState<AnggotaItem | null>(null);
  const [banTarget, setBanTarget] = useState<AnggotaItem | null>(null);
  const [unbanUserId, setUnbanUserId] = useState<string | null>(null);
  const [memprosesKick, setMemprosesKick] = useState(false);
  const [galatKick, setGalatKick] = useState<string | null>(null);

  const hasil = useMemo(() => {
    const kueri = cari.trim().toLowerCase();

    return anggota.filter((item) => {
      const cocokPeran = peran === "Semua" || item.peran === peran;
      const cocokCari =
        kueri.length === 0 ||
        [item.name, item.peran, ...item.pjSubkelas.map((sub) => sub.name)]
          .join(" ")
          .toLowerCase()
          .includes(kueri);
      return cocokPeran && cocokCari;
    });
  }, [anggota, cari, peran]);

  const jumlahPJ = anggota.filter((item) => item.pjSubkelas.length > 0).length;
  const jumlahAdmin = anggota.filter((item) => item.role === "admin").length;
  const adalahAdmin = akses.role === "admin";

  async function keluarkanAnggota() {
    if (!kickTarget) return;
    setMemprosesKick(true);
    setGalatKick(null);
    try {
      await api<null>(`/classes/${classId}/members/${kickTarget.userId}`, { method: "DELETE" });
      const nama = kickTarget.name;
      setKickTarget(null);
      router.refresh();
      tampilkan(`${nama} dikeluarkan dari kelas.`, "sukses");
    } catch (kesalahan) {
      setGalatKick(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal mengeluarkan anggota.",
      );
    } finally {
      setMemprosesKick(false);
    }
  }

  async function bukaBlokir(item: BlokirItem) {
    setUnbanUserId(item.userId);
    try {
      await api<null>(`/classes/${classId}/bans/${item.userId}`, { method: "DELETE" });
      router.refresh();
      tampilkan(`Blokir untuk ${item.name} dibuka.`, "sukses");
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal membuka blokir.",
        "error",
      );
    } finally {
      setUnbanUserId(null);
    }
  }

  return (
    <div className="kelas-anggota">
      <dl className="kelas-ringkas-strip kelas-ringkas-strip--anggota">
        <div>
          <dt>
            <Users size={15} aria-hidden="true" />
            Total anggota
          </dt>
          <dd>
            {anggota.length}
            {memberLimit !== null ? ` / ${memberLimit}` : ""} orang
          </dd>
        </div>
        <div>
          <dt>PJ subkelas</dt>
          <dd>{jumlahPJ} orang</dd>
        </div>
        <div>
          <dt>Admin kelas</dt>
          <dd>{jumlahAdmin} orang</dd>
        </div>
        <div className="kelas-strip-kode">
          <dt>Kode undangan</dt>
          <dd>
            <code>{kodeUndangan ?? "—"}</code>
          </dd>
        </div>
      </dl>

      <div className="kelas-toolbar">
        <div className="kelas-cari">
          <Search size={17} aria-hidden="true" className="kelas-cari__ikon" />
          <label className="sr-only" htmlFor="cari-anggota">
            Cari anggota
          </label>
          <input
            id="cari-anggota"
            type="search"
            className="kelas-cari__input"
            placeholder="Cari nama atau subkelas PJ…"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
          />
          {cari.length > 0 ? (
            <button
              type="button"
              className="kelas-cari__hapus"
              onClick={() => setCari("")}
              aria-label="Hapus pencarian"
            >
              <X size={15} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="kelas-filter" role="group" aria-label="Filter peran anggota">
          {filterPeran.map((item) => (
            <button
              key={item}
              type="button"
              className={cn("kelas-filter__chip", peran === item && "is-active")}
              aria-pressed={peran === item}
              onClick={() => setPeran(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {hasil.length > 0 ? (
        <div className="kelas-anggota-grid">
          {hasil.map((item) => {
            const adalahDiriSendiri = item.userId === penggunaId;
            const bolehModerasi = hak.bolehAturKelas && item.role === "member" && !adalahDiriSendiri;

            return (
              <article key={item.userId} className="kelas-anggota-kartu">
                <AvatarPengguna nama={item.name} image={item.image} ukuran={44} />

                <div className="kelas-anggota-kartu__teks">
                  <h2 className="kelas-anggota-kartu__nama">
                    {item.name}
                    {adalahDiriSendiri ? <span className="papan-anggota__saya"> (saya)</span> : null}
                  </h2>

                  <p className="kelas-anggota-kartu__peran">
                    <span
                      className={`kelas-lencana ${
                        item.peran === "PJ"
                          ? "kelas-lencana--biru"
                          : item.peran === "Admin kelas"
                            ? "kelas-lencana--kuning"
                            : "kelas-lencana--netral"
                      }`}
                    >
                      {item.peran}
                    </span>
                    {item.pjSubkelas.length > 0 ? (
                      <span>PJ {item.pjSubkelas.map((sub) => sub.name).join(", ")}</span>
                    ) : null}
                  </p>

                  <p className="kelas-anggota-kartu__gabung">Bergabung {item.bergabung}</p>

                  {hak.bolehAturKelas ? (
                    <div className="kelas-anggota-kartu__aksi">
                      {subkelas.length > 0 ? (
                        <TombolKertas
                          variant="secondary"
                          size="sm"
                          onClick={() => setKelolaPjTarget(item)}
                        >
                          <ShieldCheck size={13} aria-hidden="true" />
                          Atur PJ
                        </TombolKertas>
                      ) : null}

                      {bolehModerasi ? (
                        <>
                          <TombolKertas
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setGalatKick(null);
                              setKickTarget(item);
                            }}
                          >
                            <UserMinus size={13} aria-hidden="true" />
                            Keluarkan
                          </TombolKertas>
                          <TombolKertas
                            variant="danger"
                            size="sm"
                            onClick={() => setBanTarget(item)}
                          >
                            <Ban size={13} aria-hidden="true" />
                            Blokir
                          </TombolKertas>
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="kelas-kosong">
          <Search size={22} aria-hidden="true" />
          <h3>Tidak ada anggota yang cocok</h3>
          <p>Coba nama lain atau kembali ke semua peran.</p>
          <TombolKertas
            variant="secondary"
            size="sm"
            onClick={() => {
              setCari("");
              setPeran("Semua");
            }}
          >
            Hapus filter
          </TombolKertas>
        </div>
      )}

      {adalahAdmin ? (
        <section className="kelas-panel kelas-blokir-panel" aria-labelledby="judul-daftar-blokir">
          <div className="kelas-panel__kepala">
            <h2 id="judul-daftar-blokir" className="kelas-panel__judul">
              <Ban size={18} aria-hidden="true" />
              Daftar blokir
            </h2>
            <span className="kelas-panel__catatan">{blokir.length} akun diblokir</span>
          </div>

          {blokir.length > 0 ? (
            <ul className="kelas-blokir-daftar">
              {blokir.map((item) => (
                <li key={item.userId} className="kelas-blokir-baris">
                  <div className="kelas-blokir-baris__teks">
                    <strong>{item.name}</strong>
                    <span className="kelas-blokir-baris__meta">
                      Diblokir {formatTanggal(item.createdAt)}
                      {item.reason ? ` · Alasan: ${item.reason}` : ""}
                    </span>
                  </div>

                  {hak.bolehAturKelas ? (
                    <TombolKertas
                      variant="secondary"
                      size="sm"
                      sedangMemproses={unbanUserId === item.userId}
                      onClick={() => void bukaBlokir(item)}
                    >
                      <ShieldOff size={13} aria-hidden="true" />
                      Buka blokir
                    </TombolKertas>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="kelas-panel__catatan">
              Tidak ada akun yang diblokir di kelas ini.
            </p>
          )}
        </section>
      ) : null}

      <Dialog
        terbuka={Boolean(kelolaPjTarget)}
        saatTutup={() => setKelolaPjTarget(null)}
        judul={kelolaPjTarget ? `Atur PJ — ${kelolaPjTarget.name}` : "Atur PJ"}
      >
        {kelolaPjTarget ? (
          <PanelKelolaPj
            anggota={kelolaPjTarget}
            subkelas={subkelas}
            saatTutup={() => setKelolaPjTarget(null)}
            saatBerubah={(pesan) => tampilkan(pesan, "sukses")}
          />
        ) : null}
      </Dialog>

      <Dialog
        terbuka={Boolean(kickTarget)}
        saatTutup={() => setKickTarget(null)}
        judul="Keluarkan anggota?"
      >
        {kickTarget ? (
          <div className="kelas-dialog-form">
            <p className="kelas-dialog-teks">
              <strong>{kickTarget.name}</strong> akan dikeluarkan dari kelas dan jabatan PJ-nya (jika
              ada) dicabut. Ia tetap bisa bergabung lagi bila memiliki kode undangan atau kelasnya
              terdaftar.
            </p>
            {galatKick ? <FieldError>{galatKick}</FieldError> : null}
            <div className="modal__footer kelas-dialog-form__aksi">
              <TombolKertas variant="secondary" size="sm" onClick={() => setKickTarget(null)}>
                Batal
              </TombolKertas>
              <TombolKertas
                variant="danger"
                size="sm"
                sedangMemproses={memprosesKick}
                onClick={() => void keluarkanAnggota()}
              >
                Keluarkan
              </TombolKertas>
            </div>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        terbuka={Boolean(banTarget)}
        saatTutup={() => setBanTarget(null)}
        judul={banTarget ? `Blokir ${banTarget.name}?` : "Blokir anggota"}
      >
        {banTarget ? (
          <FormBlokirAnggota
            classId={classId}
            target={banTarget}
            saatSelesai={(pesan) => {
              setBanTarget(null);
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setBanTarget(null)}
          />
        ) : null}
      </Dialog>

      <ToastRegion daftar={daftarToast} saatTutup={tutup} />
    </div>
  );
}

function PanelKelolaPj({
  anggota,
  subkelas,
  saatTutup,
  saatBerubah,
}: {
  anggota: AnggotaItem;
  subkelas: SubkelasItem[];
  saatTutup: () => void;
  saatBerubah: (pesan: string) => void;
}) {
  const router = useRouter();
  const [prosesSubId, setProsesSubId] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [statusPj, setStatusPj] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      subkelas.map((sub) => [sub.id, sub.pj.some((p) => p.userId === anggota.userId)]),
    ),
  );

  async function ubahPj(sub: SubkelasItem) {
    const sedangPj = Boolean(statusPj[sub.id]);
    setProsesSubId(sub.id);
    setGalat(null);

    try {
      if (sedangPj) {
        await api<null>(`/subclasses/${sub.id}/pj/${anggota.userId}`, { method: "DELETE" });
        setStatusPj((lama) => ({ ...lama, [sub.id]: false }));
        router.refresh();
        saatBerubah(`Jabatan PJ ${anggota.name} di ${sub.name} dicabut.`);
      } else {
        await api<SubclassPjDto>(`/subclasses/${sub.id}/pj`, {
          method: "POST",
          body: JSON.stringify({ userId: anggota.userId }),
        });
        setStatusPj((lama) => ({ ...lama, [sub.id]: true }));
        router.refresh();
        saatBerubah(`${anggota.name} ditunjuk sebagai PJ ${sub.name}.`);
      }
    } catch (kesalahan) {
      setGalat(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal memperbarui jabatan PJ.",
      );
    } finally {
      setProsesSubId(null);
    }
  }

  return (
    <div className="kelas-dialog-form">
      <p className="kelas-dialog-teks">
        Pilih subkelas yang akan dipegang <strong>{anggota.name}</strong> sebagai PJ (maksimal 2 PJ
        per subkelas).
      </p>

      <ul className="kelas-pj-daftar">
        {subkelas.map((sub) => {
          const aktif = Boolean(statusPj[sub.id]);
          const jumlahPjSekarang = sub.pj.length;

          return (
            <li key={sub.id} className="kelas-pj-baris">
              <div>
                <strong>{sub.name}</strong>
                <span className="kelas-blokir-baris__meta">
                  {jumlahPjSekarang}/2 PJ terisi
                </span>
              </div>
              <TombolKertas
                variant={aktif ? "danger" : "primary"}
                size="sm"
                sedangMemproses={prosesSubId === sub.id}
                onClick={() => void ubahPj(sub)}
              >
                {aktif ? "Cabut PJ" : "Jadikan PJ"}
              </TombolKertas>
            </li>
          );
        })}
      </ul>

      {galat ? <FieldError>{galat}</FieldError> : null}

      <div className="modal__footer kelas-dialog-form__aksi">
        <TombolKertas variant="secondary" size="sm" onClick={saatTutup}>
          Selesai
        </TombolKertas>
      </div>
    </div>
  );
}

function FormBlokirAnggota({
  classId,
  target,
  saatSelesai,
  saatBatal,
}: {
  classId: string;
  target: AnggotaItem;
  saatSelesai: (pesan: string) => void;
  saatBatal: () => void;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [memproses, setMemproses] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [salahAlasan, setSalahAlasan] = useState<string | null>(null);

  async function kirim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMemproses(true);
    setGalat(null);
    setSalahAlasan(null);

    try {
      await api<ClassBanDto>(`/classes/${classId}/bans`, {
        method: "POST",
        body: JSON.stringify({
          userId: target.userId,
          reason: reason.trim() === "" ? null : reason.trim(),
        }),
      });
      router.refresh();
      saatSelesai(`${target.name} dikeluarkan dan diblokir dari kelas.`);
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pAlasan = pesanField(kesalahan.details, "reason");
        if (pAlasan) setSalahAlasan(pAlasan);
        else setGalat(kesalahan.message);
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMemproses(false);
    }
  }

  return (
    <form className="kelas-dialog-form" onSubmit={kirim}>
      <p className="kelas-dialog-teks">
        <strong>{target.name}</strong> akan dikeluarkan sekaligus diblokir sehingga tidak bisa
        bergabung lagi sampai blokir dibuka.
      </p>

      <Field salah={Boolean(salahAlasan)}>
        <FieldLabel htmlFor="alasan-blokir">Alasan blokir (opsional)</FieldLabel>
        <FieldTextarea
          id="alasan-blokir"
          rows={3}
          maxLength={500}
          placeholder="Catatan untuk admin kelas di daftar blokir…"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        {salahAlasan ? (
          <FieldError>{salahAlasan}</FieldError>
        ) : (
          <FieldHint>{reason.trim().length}/500 karakter.</FieldHint>
        )}
      </Field>

      {galat ? <FieldError>{galat}</FieldError> : null}

      <div className="modal__footer kelas-dialog-form__aksi">
        <TombolKertas variant="secondary" size="sm" onClick={saatBatal}>
          Batal
        </TombolKertas>
        <TombolKertas type="submit" variant="danger" size="sm" sedangMemproses={memproses}>
          Keluarkan & blokir
        </TombolKertas>
      </div>
    </form>
  );
}
