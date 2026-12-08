"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ExternalLink,
  FileImage,
  Trash2,
  User,
} from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import { FieldError } from "@/components/shared/form";
import { ChipTautan } from "@/components/shared/tautan-ringkas";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { bolehKelolaSubkelas, type AksesKelas } from "@/lib/akses-kelas";
import { kenaliTautan } from "@/lib/tautan-ringkas";

import { formatUkuranBerkas, gayaWarnaSubkelas } from "./bantuan";
import { IkonMateri, labelJenisMateri } from "./ikon-materi";
import type { KelasInfo, MateriItem } from "./tipe";

/**
 * Detail satu materi: pratinjau foto (dari `GET .../photo`) atau kartu tautan,
 * metadata pengunggah, aksi hapus untuk admin/PJ subkelas, materi terkait,
 * serta navigasi materi sebelumnya/berikutnya.
 */
export function IsiMateri({
  kelas,
  materi,
  akses,
  sebelumnya,
  berikutnya,
  terkait,
}: {
  kelas: KelasInfo;
  materi: MateriItem;
  akses: AksesKelas;
  sebelumnya?: MateriItem;
  berikutnya?: MateriItem;
  terkait: MateriItem[];
}) {
  const router = useRouter();
  const bolehHapus = bolehKelolaSubkelas(akses, materi.subclassId);
  const [konfirmasiHapus, setKonfirmasiHapus] = useState(false);
  const [menghapus, setMenghapus] = useState(false);
  const [galatHapus, setGalatHapus] = useState<string | null>(null);

  async function hapus() {
    setMenghapus(true);
    setGalatHapus(null);
    try {
      await api<null>(`/subclasses/${materi.subclassId}/materials/${materi.id}`, {
        method: "DELETE",
      });
      setKonfirmasiHapus(false);
      router.push(`/classes/${kelas.id}/materials`);
      router.refresh();
    } catch (kesalahan) {
      setGalatHapus(kesalahan instanceof ApiError ? kesalahan.message : "Gagal menghapus materi.");
    } finally {
      setMenghapus(false);
    }
  }

  return (
    <div className="kelas-isi-materi">
      <article className="kelas-artikel">
        <div className="kelas-artikel__atas">
          <Link
            className="kelas-crumb"
            href={`/classes/${kelas.id}/materials?subkelas=${materi.subclassId}`}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Kembali ke {materi.subclassName}
          </Link>

          {bolehHapus ? (
            <TombolKertas
              variant="danger"
              size="sm"
              onClick={() => {
                setGalatHapus(null);
                setKonfirmasiHapus(true);
              }}
            >
              <Trash2 size={14} aria-hidden="true" />
              Hapus materi
            </TombolKertas>
          ) : null}
        </div>

        <div className="kelas-artikel__labelbaris">
          <span
            className="kelas-materi-ikon kelas-materi-ikon--besar kelas-pita--subkelas"
            style={gayaWarnaSubkelas(materi.color)}
          >
            <IkonMateri jenis={materi.jenis} size={22} />
          </span>
          <span className="kelas-lencana kelas-lencana--netral">
            {labelJenisMateri[materi.jenis]}
          </span>
          <span className="kelas-lencana kelas-lencana--lembut">{materi.subclassName}</span>
          {materi.baru ? <span className="kelas-lencana kelas-lencana--baru">Baru</span> : null}
        </div>

        <h2 className="kelas-artikel__judul">{materi.title}</h2>

        <ul className="kelas-artikel__meta">
          <li>
            <User size={14} aria-hidden="true" />
            {materi.uploaderName}
          </li>
          <li>
            <CalendarDays size={14} aria-hidden="true" />
            {materi.tanggal}
          </li>
          {materi.fileSize ? (
            <li>
              <FileImage size={14} aria-hidden="true" />
              {formatUkuranBerkas(materi.fileSize)}
            </li>
          ) : null}
        </ul>

        <div className="kelas-artikel__garis" aria-hidden="true" />

        {materi.fotoUrl ? (
          <section className="kelas-artikel__bagian" aria-label="Lampiran foto materi">
            <figure className="kelas-materi-foto-wadah">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={materi.fotoUrl}
                alt={materi.title}
                className="kelas-materi-foto"
              />
              <figcaption className="kelas-materi-foto__ket">
                <span>
                  {materi.fileName ?? "Foto materi"}
                  {materi.fileSize ? ` · ${formatUkuranBerkas(materi.fileSize)}` : ""}
                </span>
                <a
                  href={materi.fotoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="kelas-tautan-kecil"
                >
                  Buka gambar penuh
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              </figcaption>
            </figure>
          </section>
        ) : null}

        {materi.linkUrl ? (
          <section className="kelas-artikel__bagian" aria-label="Tautan materi">
            {(() => {
              const infoTautan = kenaliTautan(materi.linkUrl);
              return (
                <div className="kelas-tautan-kartu">
                  <div className="kelas-tautan-kartu__isi">
                    <span className="kelas-eyebrow">Tautan eksternal</span>
                    {infoTautan ? (
                      <div className="kelas-tautan-kartu__chip">
                        <ChipTautan info={infoTautan} />
                      </div>
                    ) : null}
                    <p className="kelas-tautan-kartu__url">{materi.linkUrl}</p>
                  </div>
                  <a
                    href={materi.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--primary btn--sm"
                  >
                    {infoTautan && infoTautan.kode !== "web"
                      ? `Buka di ${infoTautan.label}`
                      : "Buka tautan"}
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                </div>
              );
            })()}
          </section>
        ) : null}

        <nav className="kelas-artikel__nav" aria-label="Materi sebelumnya dan berikutnya">
          {sebelumnya ? (
            <Link
              className="kelas-artikel__nav-tautan"
              href={`/classes/${kelas.id}/materials/${sebelumnya.id}`}
            >
              <span className="kelas-artikel__nav-label">
                <ArrowLeft size={14} aria-hidden="true" />
                Sebelumnya
              </span>
              <span className="kelas-artikel__nav-judul">{sebelumnya.title}</span>
            </Link>
          ) : (
            <span className="kelas-artikel__nav-tautan is-kosong">Awal kumpulan materi</span>
          )}

          {berikutnya ? (
            <Link
              className="kelas-artikel__nav-tautan kelas-artikel__nav-tautan--kanan"
              href={`/classes/${kelas.id}/materials/${berikutnya.id}`}
            >
              <span className="kelas-artikel__nav-label">
                Berikutnya
                <ArrowRight size={14} aria-hidden="true" />
              </span>
              <span className="kelas-artikel__nav-judul">{berikutnya.title}</span>
            </Link>
          ) : (
            <span className="kelas-artikel__nav-tautan kelas-artikel__nav-tautan--kanan is-kosong">
              Akhir kumpulan materi
            </span>
          )}
        </nav>
      </article>

      <aside className="kelas-artikel__sisi">
        {terkait.length > 0 ? (
          <section className="kelas-panel kelas-panel--rapat" aria-labelledby="judul-terkait">
            <h3 id="judul-terkait" className="kelas-panel__judul kelas-panel__judul--kecil">
              Materi lain di {materi.subclassName}
            </h3>
            <ul className="kelas-terkait-daftar">
              {terkait.map((item) => (
                <li key={item.id}>
                  <Link href={`/classes/${kelas.id}/materials/${item.id}`}>
                    <span
                      className="kelas-materi-ikon kelas-materi-ikon--kecil kelas-pita--subkelas"
                      style={gayaWarnaSubkelas(item.color)}
                    >
                      <IkonMateri jenis={item.jenis} size={14} />
                    </span>
                    <span>
                      <strong>{item.title}</strong>
                      <span>{item.tanggal}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="kelas-panel kelas-panel--rapat kelas-panel--bantuan">
          <h3 className="kelas-panel__judul kelas-panel__judul--kecil">Butuh bantuan?</h3>
          <p>
            Tanyakan di sesi kelas atau hubungi PJ {materi.subclassName}. Jadwal mingguan tersedia di
            halaman jadwal.
          </p>
          <Link className="kelas-tautan-kecil" href={`/classes/${kelas.id}/schedule`}>
            Lihat jadwal kelas
          </Link>
        </section>
      </aside>

      <Dialog
        terbuka={konfirmasiHapus}
        saatTutup={() => setKonfirmasiHapus(false)}
        judul="Hapus materi ini?"
      >
        <div className="kelas-dialog-form">
          <p className="kelas-dialog-teks">
            Materi <strong>{materi.title}</strong> akan dihapus permanen dari subkelas{" "}
            <strong>{materi.subclassName}</strong>.
          </p>
          {galatHapus ? <FieldError>{galatHapus}</FieldError> : null}
          <div className="modal__footer kelas-dialog-form__aksi">
            <TombolKertas variant="secondary" size="sm" onClick={() => setKonfirmasiHapus(false)}>
              Batal
            </TombolKertas>
            <TombolKertas
              variant="danger"
              size="sm"
              sedangMemproses={menghapus}
              onClick={() => void hapus()}
            >
              Hapus materi
            </TombolKertas>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
