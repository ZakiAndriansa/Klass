"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ExternalLink, RotateCcw, Trash2 } from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import { Field, FieldError, FieldLabel, FieldTextarea } from "@/components/shared/form";
import { Lencana } from "@/components/shared/lencana";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { ClassDto } from "@/types/api/class";

import type { AntreanLoketItem } from "./tipe";

const ALASAN_CEPAT = [
  "Nama terlalu mirip kelas yang sudah ada",
  "Nama kelas kurang jelas atau terlalu umum",
  "Duplikat pengajuan sebelumnya",
];

type TabStatus = "pending" | "active" | "rejected" | "archived";

function labelUmur(jam: number): string {
  if (jam < 1) return "baru saja";
  if (jam < 24) return `${jam} jam`;
  return `${Math.floor(jam / 24)} hari`;
}

function pesanField(details: unknown, field: string): string | null {
  if (!details || typeof details !== "object") return null;
  const nilai = (details as Record<string, unknown>)[field];
  if (!Array.isArray(nilai) || nilai.length === 0) return null;
  return typeof nilai[0] === "string" ? nilai[0] : null;
}

/**
 * Antrean pengajuan kelas & moderasi kelas di Loket superadmin.
 *
 * - Tab `Menunggu`: `POST /class-requests/{id}/approve` dan `POST /class-requests/{id}/reject` (wajib `reason`)
 * - Tab `Aktif` / `Diarsipkan`: tautan buka kelas, reset tema (`DELETE /classes/{id}/theme`),
 *   dan hapus permanen (`DELETE /classes/{id}`) dengan konfirmasi dialog.
 * - Tab `Ditolak`: riwayat pengajuan ditolak beserta alasannya.
 */
export function AntreanPengajuan({
  pending,
  aktif,
  ditolak,
  diarsipkan,
}: {
  pending: AntreanLoketItem[];
  aktif: AntreanLoketItem[];
  ditolak: AntreanLoketItem[];
  diarsipkan: AntreanLoketItem[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabStatus>("pending");
  const [memprosesId, setMemprosesId] = useState<string | null>(null);
  const [targetTolak, setTargetTolak] = useState<AntreanLoketItem | null>(null);
  const [alasan, setAlasan] = useState("");
  const [galatTolak, setGalatTolak] = useState<string | null>(null);
  const [targetHapus, setTargetHapus] = useState<AntreanLoketItem | null>(null);
  const [galatHapus, setGalatHapus] = useState<string | null>(null);
  const { daftar: toast, tampilkan, tutup } = useToast();

  const daftarTampil =
    tab === "pending"
      ? pending
      : tab === "active"
        ? aktif
        : tab === "rejected"
          ? ditolak
          : diarsipkan;

  const tertua = useMemo(
    () => pending.reduce((maks, baris) => Math.max(maks, baris.umurJam), 0),
    [pending],
  );

  async function setujui(baris: AntreanLoketItem) {
    setMemprosesId(baris.id);
    try {
      await api<ClassDto>(`/class-requests/${baris.id}/approve`, { method: "POST" });
      router.refresh();
      tampilkan(
        `"${baris.name}" disetujui. ${baris.requesterName ?? "Pengaju"} menjadi admin kelas.`,
        "sukses",
      );
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal menyetujui pengajuan.",
        "error",
      );
    } finally {
      setMemprosesId(null);
    }
  }

  function bukaPenolakan(baris: AntreanLoketItem) {
    setTargetTolak(baris);
    setAlasan("");
    setGalatTolak(null);
  }

  async function kirimPenolakan() {
    if (!targetTolak) return;
    const rapi = alasan.trim();
    if (!rapi) {
      setGalatTolak("Alasan wajib diisi supaya pengaju tahu apa yang harus diperbaiki.");
      return;
    }

    setMemprosesId(targetTolak.id);
    setGalatTolak(null);
    try {
      await api<ClassDto>(`/class-requests/${targetTolak.id}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason: rapi }),
      });
      const nama = targetTolak.name;
      setTargetTolak(null);
      setAlasan("");
      router.refresh();
      tampilkan(`"${nama}" ditolak dan alasannya tersimpan.`, "info");
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        setGalatTolak(pesanField(kesalahan.details, "reason") ?? kesalahan.message);
      } else {
        setGalatTolak("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMemprosesId(null);
    }
  }

  async function resetTema(baris: AntreanLoketItem) {
    setMemprosesId(baris.id);
    try {
      await api<ClassDto>(`/classes/${baris.id}/theme`, { method: "DELETE" });
      router.refresh();
      tampilkan(`Tema kelas "${baris.name}" dikembalikan ke bawaan.`, "sukses");
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal mereset tema kelas.",
        "error",
      );
    } finally {
      setMemprosesId(null);
    }
  }

  async function hapusKelasPermanen() {
    if (!targetHapus) return;
    setMemprosesId(targetHapus.id);
    setGalatHapus(null);
    try {
      await api<null>(`/classes/${targetHapus.id}`, { method: "DELETE" });
      const nama = targetHapus.name;
      setTargetHapus(null);
      router.refresh();
      tampilkan(`Kelas "${nama}" dihapus permanen.`, "info");
    } catch (kesalahan) {
      setGalatHapus(kesalahan instanceof ApiError ? kesalahan.message : "Gagal menghapus kelas.");
    } finally {
      setMemprosesId(null);
    }
  }

  return (
    <>
      <header className="loket-kepala">
        <span className="meja-eyebrow">Loket · pengajuan &amp; moderasi kelas</span>
        <h1 className="meja-judul">Antrean</h1>
        <p className="loket-rekap">
          {pending.length > 0 ? (
            <>
              <strong>{pending.length}</strong> menunggu · tertua{" "}
              <strong className={cn(tertua > 48 && "loket-rekap__telat")}>
                {labelUmur(tertua)}
              </strong>
            </>
          ) : (
            "Tidak ada pengajuan menunggu."
          )}
        </p>

        <div className="loket-tabs" role="group" aria-label="Filter status kelas">
          {(
            [
              { id: "pending", label: "Menunggu", hitung: pending.length },
              { id: "active", label: "Aktif", hitung: aktif.length },
              { id: "rejected", label: "Ditolak", hitung: ditolak.length },
              { id: "archived", label: "Diarsipkan", hitung: diarsipkan.length },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              className={cn("loket-tab", tab === item.id && "is-active")}
              aria-pressed={tab === item.id}
              onClick={() => setTab(item.id)}
            >
              {item.label}
              <span className="loket-tab__hitung">{item.hitung}</span>
            </button>
          ))}
        </div>
      </header>

      {daftarTampil.length > 0 ? (
        <ol className="loket-antrean">
          {daftarTampil.map((baris) => (
            <li key={baris.id} className="loket-kartu">
              <div className="loket-kartu__kepala">
                <div className="loket-kartu__judul-grup">
                  <h2 className="loket-kartu__judul">{baris.name}</h2>
                  <p className="loket-kartu__sub">
                    {baris.isListed ? "Kelas terdaftar" : "Kelas privat"}
                    {baris.memberLimit !== null ? ` · batas ${baris.memberLimit} anggota` : ""}
                  </p>
                </div>

                {baris.status === "pending" ? (
                  <span className={cn("loket-umur", baris.umurJam > 48 && "loket-umur--telat")}>
                    menunggu {labelUmur(baris.umurJam)}
                  </span>
                ) : baris.status === "active" ? (
                  <Lencana variant="success">Aktif</Lencana>
                ) : baris.status === "rejected" ? (
                  <Lencana variant="error">Ditolak</Lencana>
                ) : (
                  <Lencana variant="default">Diarsipkan</Lencana>
                )}
              </div>

              <dl className="loket-kartu__fakta">
                <div>
                  <dt>Pengaju</dt>
                  <dd>{baris.requesterName ?? "Pengguna"}</dd>
                </div>
                <div>
                  <dt>Visibilitas</dt>
                  <dd>{baris.isListed ? "Terdaftar (publik)" : "Privat (kode)"}</dd>
                </div>
                <div>
                  <dt>Batas anggota</dt>
                  <dd>
                    {baris.memberLimit !== null ? `${baris.memberLimit} orang` : "Tanpa batas"}
                  </dd>
                </div>
                {baris.inviteCode ? (
                  <div>
                    <dt>Kode awal</dt>
                    <dd>
                      <code>{baris.inviteCode}</code>
                    </dd>
                  </div>
                ) : null}
              </dl>

              {baris.rejectionReason ? (
                <p className="loket-kartu__alasan">Alasan ditolak: {baris.rejectionReason}</p>
              ) : null}

              <div className="loket-kartu__aksi">
                {baris.status === "pending" ? (
                  <>
                    <TombolKertas
                      variant="primary"
                      size="sm"
                      sedangMemproses={memprosesId === baris.id}
                      onClick={() => void setujui(baris)}
                    >
                      Setujui
                    </TombolKertas>
                    <TombolKertas
                      variant="ghost"
                      size="sm"
                      disabled={memprosesId === baris.id}
                      onClick={() => bukaPenolakan(baris)}
                    >
                      Tolak
                    </TombolKertas>
                  </>
                ) : null}

                {baris.status === "active" || baris.status === "archived" ? (
                  <>
                    <Link href={`/classes/${baris.id}`} className="btn btn--secondary btn--sm">
                      <ExternalLink size={13} aria-hidden="true" />
                      Buka kelas
                    </Link>
                    {baris.style ? (
                      <TombolKertas
                        variant="ghost"
                        size="sm"
                        sedangMemproses={memprosesId === baris.id}
                        onClick={() => void resetTema(baris)}
                      >
                        <RotateCcw size={13} aria-hidden="true" />
                        Reset tema
                      </TombolKertas>
                    ) : null}
                    <TombolKertas
                      variant="danger"
                      size="sm"
                      disabled={memprosesId === baris.id}
                      onClick={() => {
                        setGalatHapus(null);
                        setTargetHapus(baris);
                      }}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                      Hapus permanen
                    </TombolKertas>
                  </>
                ) : null}

                <span className="loket-kartu__tanggal">diajukan {baris.diajukan}</span>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <div className="loket-bersih">
          <span className="loket-bersih__cap" aria-hidden="true">
            {tab === "pending" ? "Bersih" : "Kosong"}
          </span>
          <p className="loket-bersih__pesan">
            {tab === "pending"
              ? "Tidak ada pengajuan menunggu."
              : tab === "active"
                ? "Belum ada kelas aktif."
                : tab === "rejected"
                  ? "Belum ada pengajuan yang ditolak."
                  : "Belum ada kelas yang diarsipkan."}
          </p>
          <p className="loket-bersih__meta">
            Pengajuan baru dari pengguna akan muncul otomatis di tab Menunggu.
          </p>
        </div>
      )}

      <Dialog
        terbuka={targetTolak !== null}
        saatTutup={() => setTargetTolak(null)}
        judul={targetTolak ? `Tolak "${targetTolak.name}"` : "Tolak pengajuan"}
        footer={
          <>
            <TombolKertas variant="secondary" size="sm" onClick={() => setTargetTolak(null)}>
              Batal
            </TombolKertas>
            <TombolKertas
              variant="danger"
              size="sm"
              sedangMemproses={Boolean(targetTolak && memprosesId === targetTolak.id)}
              onClick={() => void kirimPenolakan()}
            >
              Tolak pengajuan
            </TombolKertas>
          </>
        }
      >
        <p className="loket-dialog__ket">
          Alasan ini yang dibaca pengaju, jadi tuliskan yang bisa ditindaklanjuti.
        </p>

        <Field salah={Boolean(galatTolak)}>
          <FieldLabel htmlFor="alasan-tolak">Alasan penolakan</FieldLabel>
          <FieldTextarea
            id="alasan-tolak"
            rows={3}
            maxLength={500}
            value={alasan}
            onChange={(e) => {
              setAlasan(e.target.value);
              if (galatTolak) setGalatTolak(null);
            }}
            placeholder="Tuliskan alasan yang jelas (1–500 karakter)..."
            aria-invalid={Boolean(galatTolak) || undefined}
          />
          {galatTolak ? <FieldError>{galatTolak}</FieldError> : null}
        </Field>

        <div className="loket-dialog__cepat">
          <span className="loket-dialog__cepat-label">Pilihan cepat</span>
          <div className="loket-dialog__cepat-daftar">
            {ALASAN_CEPAT.map((teks) => (
              <button
                key={teks}
                type="button"
                className="loket-dialog__chip"
                onClick={() => {
                  setAlasan(teks);
                  setGalatTolak(null);
                }}
              >
                {teks}
              </button>
            ))}
          </div>
        </div>
      </Dialog>

      <Dialog
        terbuka={targetHapus !== null}
        saatTutup={() => setTargetHapus(null)}
        judul="Hapus kelas secara permanen?"
      >
        {targetHapus ? (
          <div className="loket-dialog-form">
            <p className="loket-dialog__ket">
              Kelas <strong>{targetHapus.name}</strong> beserta seluruh subkelas, materi, foto,
              jadwal, tugas, dan daftar anggotanya akan dihapus permanen dan tidak bisa
              dikembalikan.
            </p>
            {galatHapus ? <FieldError>{galatHapus}</FieldError> : null}
            <div className="modal__footer meja-dialog-aksi">
              <TombolKertas variant="secondary" size="sm" onClick={() => setTargetHapus(null)}>
                Batal
              </TombolKertas>
              <TombolKertas
                variant="danger"
                size="sm"
                sedangMemproses={memprosesId === targetHapus.id}
                onClick={() => void hapusKelasPermanen()}
              >
                Hapus permanen
              </TombolKertas>
            </div>
          </div>
        ) : null}
      </Dialog>

      <ToastRegion daftar={toast} saatTutup={tutup} />
    </>
  );
}
