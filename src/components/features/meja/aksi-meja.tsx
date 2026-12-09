"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Check, Mail, Plus, X } from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import { FieldError } from "@/components/shared/form";
import { Lencana } from "@/components/shared/lencana";
import { TeksDenganTautan } from "@/components/shared/tautan-ringkas";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import type { AdminInviteDto } from "@/types/api/admin-invite";
import type { ClassRequestDto } from "@/types/api/class";

import { FormPengajuanKelas } from "./form-pengajuan-kelas";

/**
 * Tombol + dialog "Ajukan kelas baru" untuk pengguna yang sudah punya kelas
 * (dipakai di kepala Meja dan di halaman `/classes`).
 */
export function TombolAjukanKelas({
  variant = "secondary",
  label = "Ajukan kelas",
}: {
  variant?: "primary" | "secondary" | "ghost";
  label?: string;
}) {
  const [terbuka, setTerbuka] = useState(false);
  const { daftar, tampilkan, tutup } = useToast();

  return (
    <>
      <TombolKertas variant={variant} size="sm" onClick={() => setTerbuka(true)}>
        <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
        {label}
      </TombolKertas>

      <Dialog terbuka={terbuka} saatTutup={() => setTerbuka(false)} judul="Ajukan kelas baru">
        {terbuka ? (
          <FormPengajuanKelas
            idAwal="dialog-ajuan"
            saatBerhasil={(kelas) => {
              setTerbuka(false);
              tampilkan(
                `Pengajuan "${kelas.name}" terkirim. Menunggu tinjauan superadmin.`,
                "sukses",
              );
            }}
            saatBatal={() => setTerbuka(false)}
          />
        ) : null}
      </Dialog>

      <ToastRegion daftar={daftar} saatTutup={tutup} />
    </>
  );
}

/**
 * Strip status pengajuan kelas milik sendiri (`GET /api/v1/class-requests/me`).
 *
 * Menampilkan pengajuan yang masih `pending` (lengkap dengan kode awal dan
 * tombol batalkan `DELETE /api/v1/class-requests/{id}`) serta pengajuan yang
 * baru `rejected` beserta `rejectionReason` agar pengaju tahu apa yang perlu
 * diperbaiki.
 */
export function StripPengajuanSaya({ item }: { item: ClassRequestDto[] }) {
  const router = useRouter();
  const { daftar: toast, tampilkan, tutup } = useToast();
  const [batalTarget, setBatalTarget] = useState<ClassRequestDto | null>(null);
  const [membatalkan, setMembatalkan] = useState(false);
  const [galatBatal, setGalatBatal] = useState<string | null>(null);

  const tampil = item.filter((baris) => baris.status === "pending" || baris.status === "rejected");
  if (tampil.length === 0) return null;

  async function konfirmasiBatal() {
    if (!batalTarget) return;
    setMembatalkan(true);
    setGalatBatal(null);
    try {
      await api<null>(`/class-requests/${batalTarget.id}`, { method: "DELETE" });
      const nama = batalTarget.name;
      setBatalTarget(null);
      router.refresh();
      tampilkan(`Pengajuan "${nama}" dibatalkan.`, "info");
    } catch (kesalahan) {
      setGalatBatal(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal membatalkan pengajuan.",
      );
    } finally {
      setMembatalkan(false);
    }
  }

  return (
    <>
      <aside className="meja-strip meja-strip--kolom" aria-label="Status pengajuan kelasmu">
        <div className="meja-strip__atas">
          <span className="meja-strip__label">Pengajuan kelasmu</span>
          <Link className="meja-strip__tautan" href="/profile">
            Riwayat di profil
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>

        <ul className="meja-strip__daftar meja-strip__daftar--vertikal">
          {tampil.map((baris) => (
            <li key={baris.id} className="meja-strip__kartu">
              <div className="meja-strip__info">
                <span className="meja-strip__nama">{baris.name}</span>
                {baris.status === "pending" ? (
                  <>
                    <Lencana variant="info">Menunggu</Lencana>
                    {baris.inviteCode ? (
                      <code className="meja-strip__kode">{baris.inviteCode}</code>
                    ) : null}
                  </>
                ) : (
                  <Lencana variant="error">Ditolak</Lencana>
                )}
              </div>

              {baris.status === "rejected" && baris.rejectionReason ? (
                <p className="meja-strip__alasan">
                  Alasan: <TeksDenganTautan teks={baris.rejectionReason} />
                </p>
              ) : null}

              {baris.status === "pending" ? (
                <TombolKertas
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setGalatBatal(null);
                    setBatalTarget(baris);
                  }}
                >
                  <X size={13} aria-hidden="true" />
                  Batalkan
                </TombolKertas>
              ) : null}
            </li>
          ))}
        </ul>
      </aside>

      <Dialog
        terbuka={Boolean(batalTarget)}
        saatTutup={() => setBatalTarget(null)}
        judul="Batalkan pengajuan kelas?"
      >
        {batalTarget ? (
          <div className="loket-dialog-form">
            <p className="loket-dialog__ket">
              Pengajuan kelas <strong>{batalTarget.name}</strong> akan dibatalkan dan dihapus dari
              antrean superadmin.
            </p>
            {galatBatal ? <FieldError>{galatBatal}</FieldError> : null}
            <div className="modal__footer meja-dialog-aksi">
              <TombolKertas variant="secondary" size="sm" onClick={() => setBatalTarget(null)}>
                Kembali
              </TombolKertas>
              <TombolKertas
                variant="danger"
                size="sm"
                sedangMemproses={membatalkan}
                onClick={() => void konfirmasiBatal()}
              >
                Ya, batalkan
              </TombolKertas>
            </div>
          </div>
        ) : null}
      </Dialog>

      <ToastRegion daftar={toast} saatTutup={tutup} />
    </>
  );
}

/**
 * Banner penerimaan undangan admin (`GET /api/v1/admin-invites` &
 * `POST /api/v1/admin-invites/{inviteId}/accept`).
 *
 * Hanya muncul jika pengguna memiliki undangan admin berstatus `pending`.
 */
export function KartuUndanganAdminSaya({ undangan }: { undangan: AdminInviteDto[] }) {
  const router = useRouter();
  const { daftar: toast, tampilkan, tutup } = useToast();
  const [menerimaId, setMenerimaId] = useState<string | null>(null);

  const menunggu = undangan.filter((item) => item.status === "pending");
  if (menunggu.length === 0) return null;

  async function terima(item: AdminInviteDto) {
    setMenerimaId(item.id);
    try {
      await api<AdminInviteDto>(`/admin-invites/${item.id}/accept`, {
        method: "POST",
        body: JSON.stringify({ classId: item.classId }),
      });
      tampilkan(`Kamu resmi menjadi admin kelas "${item.className}".`, "sukses");
      router.push(`/classes/${item.classId}`);
      router.refresh();
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal menerima undangan admin.",
        "error",
      );
    } finally {
      setMenerimaId(null);
    }
  }

  return (
    <>
      <aside className="meja-undangan" aria-label="Undangan admin kelas">
        <div className="meja-undangan__kepala">
          <Mail size={16} strokeWidth={2.2} aria-hidden="true" />
          <strong>Kamu diundang menjadi admin kelas</strong>
        </div>

        <ul className="meja-undangan__daftar">
          {menunggu.map((item) => (
            <li key={item.id} className="meja-undangan__baris">
              <div>
                <p className="meja-undangan__kelas">{item.className}</p>
                <p className="meja-undangan__email">Undangan untuk {item.email}</p>
              </div>
              <TombolKertas
                variant="primary"
                size="sm"
                sedangMemproses={menerimaId === item.id}
                onClick={() => void terima(item)}
              >
                <Check size={14} aria-hidden="true" />
                Terima jadi admin
              </TombolKertas>
            </li>
          ))}
        </ul>
      </aside>

      <ToastRegion daftar={toast} saatTutup={tutup} />
    </>
  );
}
