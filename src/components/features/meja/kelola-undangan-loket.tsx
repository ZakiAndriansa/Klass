"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Mail, Plus, X } from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import {
  Field,
  FieldError,
  FieldHint,
  FieldInput,
  FieldLabel,
  FieldSelect,
} from "@/components/shared/form";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import type { AdminInviteDto } from "@/types/api/admin-invite";

import type { AntreanLoketItem } from "./tipe";

function pesanField(details: unknown, field: string): string | null {
  if (!details || typeof details !== "object") return null;
  const nilai = (details as Record<string, unknown>)[field];
  if (!Array.isArray(nilai) || nilai.length === 0) return null;
  return typeof nilai[0] === "string" ? nilai[0] : null;
}

/**
 * Panel kelola undangan admin di Loket superadmin:
 * - Lihat semua undangan `pending` lintas kelas aktif
 * - Buat undangan baru (`POST /api/v1/classes/{classId}/admin-invites`)
 * - Cabut undangan yang masih menunggu (`DELETE /api/v1/classes/{classId}/admin-invites/{inviteId}`)
 */
export function KelolaUndanganLoket({
  undangan,
  kelasAktif,
}: {
  undangan: AdminInviteDto[];
  kelasAktif: AntreanLoketItem[];
}) {
  const router = useRouter();
  const { daftar: toast, tampilkan, tutup } = useToast();
  const [dialogTerbuka, setDialogTerbuka] = useState(false);
  const [mencabutId, setMencabutId] = useState<string | null>(null);

  const menunggu = undangan.filter((item) => item.status === "pending");

  async function cabut(item: AdminInviteDto) {
    setMencabutId(item.id);
    try {
      await api<null>(`/classes/${item.classId}/admin-invites/${item.id}`, { method: "DELETE" });
      router.refresh();
      tampilkan(`Undangan admin untuk ${item.email} dicabut.`, "info");
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal mencabut undangan.",
        "error",
      );
    } finally {
      setMencabutId(null);
    }
  }

  return (
    <section className="loket-panel" aria-labelledby="loket-undangan">
      <div className="meja-panel__kepala">
        <h2 className="meja-panel__judul" id="loket-undangan">
          <Mail size={16} strokeWidth={2.2} aria-hidden="true" />
          Undangan admin
        </h2>
        <div className="loket-panel__aksi-kanan">
          <span className="meja-panel__meta">{menunggu.length} menunggu</span>
          {kelasAktif.length > 0 ? (
            <TombolKertas variant="secondary" size="sm" onClick={() => setDialogTerbuka(true)}>
              <Plus size={13} aria-hidden="true" />
              Undang
            </TombolKertas>
          ) : null}
        </div>
      </div>

      {menunggu.length > 0 ? (
        <ul className="loket-undangan">
          {menunggu.map((baris) => (
            <li key={baris.id} className="loket-undangan__baris">
              <div className="loket-undangan__info">
                <span className="loket-undangan__nama">{baris.email}</span>
                <span className="loket-undangan__kelas">{baris.className}</span>
              </div>
              <TombolKertas
                variant="ghost"
                size="sm"
                sedangMemproses={mencabutId === baris.id}
                onClick={() => void cabut(baris)}
              >
                <X size={13} aria-hidden="true" />
                Cabut
              </TombolKertas>
            </li>
          ))}
        </ul>
      ) : (
        <p className="meja-kosong-mini">
          {kelasAktif.length > 0
            ? "Tidak ada undangan admin yang menunggu."
            : "Setujui minimal satu kelas terlebih dahulu untuk mengirim undangan admin."}
        </p>
      )}

      <Dialog
        terbuka={dialogTerbuka}
        saatTutup={() => setDialogTerbuka(false)}
        judul="Undang admin kelas"
      >
        {dialogTerbuka ? (
          <FormUndangAdmin
            kelasAktif={kelasAktif}
            saatSelesai={(pesan) => {
              setDialogTerbuka(false);
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setDialogTerbuka(false)}
          />
        ) : null}
      </Dialog>

      <ToastRegion daftar={toast} saatTutup={tutup} />
    </section>
  );
}

function FormUndangAdmin({
  kelasAktif,
  saatSelesai,
  saatBatal,
}: {
  kelasAktif: AntreanLoketItem[];
  saatSelesai: (pesan: string) => void;
  saatBatal: () => void;
}) {
  const router = useRouter();
  const [classId, setClassId] = useState(kelasAktif[0]?.id ?? "");
  const [email, setEmail] = useState("");
  const [mengirim, setMengirim] = useState(false);
  const [salahEmail, setSalahEmail] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);

  async function kirim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!classId || !email.trim()) return;

    setMengirim(true);
    setSalahEmail(null);
    setGalat(null);

    try {
      const { data } = await api<AdminInviteDto>(`/classes/${classId}/admin-invites`, {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      router.refresh();
      saatSelesai(`Undangan admin untuk ${data.email} di "${data.className}" dikirim.`);
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pEmail = pesanField(kesalahan.details, "email");
        if (pEmail) setSalahEmail(pEmail);
        else setGalat(kesalahan.message);
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMengirim(false);
    }
  }

  return (
    <form className="loket-dialog-form" onSubmit={kirim}>
      <Field>
        <FieldLabel htmlFor="undang-kelas">Kelas aktif</FieldLabel>
        <FieldSelect
          id="undang-kelas"
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
        >
          {kelasAktif.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </FieldSelect>
      </Field>

      <Field salah={Boolean(salahEmail)}>
        <FieldLabel htmlFor="undang-email">Email penerima</FieldLabel>
        <FieldInput
          id="undang-email"
          type="email"
          maxLength={255}
          placeholder="contoh@klass.dev"
          value={email}
          autoFocus
          onChange={(e) => {
            setEmail(e.target.value);
            if (salahEmail) setSalahEmail(null);
          }}
        />
        {salahEmail ? (
          <FieldError>{salahEmail}</FieldError>
        ) : (
          <FieldHint>
            Saat pengguna dengan email ini masuk, kartu undangan muncul di halaman Meja-nya.
          </FieldHint>
        )}
      </Field>

      {galat ? <FieldError>{galat}</FieldError> : null}

      <div className="modal__footer meja-dialog-aksi">
        <TombolKertas variant="secondary" size="sm" onClick={saatBatal}>
          Batal
        </TombolKertas>
        <TombolKertas
          type="submit"
          variant="primary"
          size="sm"
          sedangMemproses={mengirim}
          disabled={!classId || !email.trim()}
        >
          Kirim undangan
        </TombolKertas>
      </div>
    </form>
  );
}
