"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Archive,
  Ban,
  Check,
  Copy,
  Layers,
  Palette,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShieldOff,
  UserPlus,
  X,
} from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import { GeserHorizontal } from "@/components/shared/geser-horizontal";
import {
  Field,
  FieldError,
  FieldHint,
  FieldInput,
  FieldLabel,
  Toggle,
} from "@/components/shared/form";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { hakKelas, type AksesKelas } from "@/lib/akses-kelas";
import type { ClassDto } from "@/types/api/class";
import type { SubclassPjDto } from "@/types/api/subclass";

import { FormTemaKelas } from "./atur-tema-kelas";
import { formatTanggal, gayaWarnaSubkelas, pesanField } from "./bantuan";
import { KelolaSubkelas } from "./kelola-subkelas";
import type { AnggotaItem, BlokirItem, KelasInfo, SubkelasItem } from "./tipe";

const daftarBagian = [
  { id: "umum", label: "Umum & akses", ikon: Settings },
  { id: "subkelas", label: "Mata kuliah", ikon: Layers },
  { id: "pj", label: "Penanggung jawab (PJ)", ikon: ShieldCheck },
  { id: "tema", label: "Tema kelas", ikon: Palette },
  { id: "blokir", label: "Daftar blokir", ikon: Ban },
  { id: "arsip", label: "Zona berbahaya", ikon: Archive },
] as const;

/**
 * Pusat pengaturan kelas khusus Admin kelas (dan Superadmin untuk inspeksi/reset tema).
 * Mengumpulkan seluruh pengaturan di satu halaman: identitas & kode undangan,
 * mata kuliah/subkelas, penugasan PJ per mata kuliah, tema kelas, daftar blokir,
 * dan pengarsipan kelas.
 */
export function PengaturanKelas({
  kelas,
  subkelas,
  anggota,
  blokir,
  akses,
  isSuperadmin = false,
}: {
  kelas: KelasInfo;
  subkelas: SubkelasItem[];
  anggota: AnggotaItem[];
  blokir: BlokirItem[];
  akses: AksesKelas;
  isSuperadmin?: boolean;
}) {
  const router = useRouter();
  const hak = hakKelas(akses);
  const { daftar: daftarToast, tampilkan, tutup } = useToast();

  // --- Bagian 1: Umum & Akses ---
  const [name, setName] = useState(kelas.name);
  const [isListed, setIsListed] = useState(kelas.isListed);
  const [memberLimit, setMemberLimit] = useState(
    kelas.memberLimit !== null ? String(kelas.memberLimit) : "",
  );
  const [menyimpanUmum, setMenyimpanUmum] = useState(false);
  const [galatUmum, setGalatUmum] = useState<string | null>(null);
  const [salahNama, setSalahNama] = useState<string | null>(null);
  const [salahBatas, setSalahBatas] = useState<string | null>(null);
  const [tersalinKode, setTersalinKode] = useState(false);
  const [membuatKode, setMembuatKode] = useState(false);

  // --- Bagian 3: Penugasan PJ per Subkelas ---
  const [pilihanPjPerSub, setPilihanPjPerSub] = useState<Record<string, string>>({});
  const [prosesPjKunci, setProsesPjKunci] = useState<string | null>(null);

  // --- Bagian 4: Reset Tema Superadmin ---
  const [meresetTema, setMeresetTema] = useState(false);

  // --- Bagian 5: Daftar Blokir ---
  const [unbanUserId, setUnbanUserId] = useState<string | null>(null);

  // --- Bagian 6: Arsip Kelas ---
  const [arsipTerbuka, setArsipTerbuka] = useState(false);
  const [memprosesArsip, setMemprosesArsip] = useState(false);
  const [galatArsip, setGalatArsip] = useState<string | null>(null);

  const namaRapi = name.trim();
  const batasRapi = memberLimit.trim();
  const batasNilai = batasRapi === "" ? null : Number(batasRapi);
  const batasSah =
    batasNilai === null || (Number.isInteger(batasNilai) && batasNilai >= 1 && batasNilai <= 10000);
  const adaPerubahanUmum =
    namaRapi !== kelas.name || isListed !== kelas.isListed || batasNilai !== kelas.memberLimit;
  const bolehSimpanUmum =
    hak.bolehAturKelas &&
    namaRapi.length >= 3 &&
    namaRapi.length <= 50 &&
    batasSah &&
    adaPerubahanUmum;

  const bolehResetTema = isSuperadmin && kelas.style !== null;

  async function simpanUmum(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!bolehSimpanUmum) return;

    setMenyimpanUmum(true);
    setGalatUmum(null);
    setSalahNama(null);
    setSalahBatas(null);

    const payload: Record<string, unknown> = {};
    if (namaRapi !== kelas.name) payload.name = namaRapi;
    if (isListed !== kelas.isListed) payload.isListed = isListed;
    if (batasNilai !== kelas.memberLimit) payload.memberLimit = batasNilai;

    try {
      const { data } = await api<ClassDto>(`/classes/${kelas.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      router.refresh();
      tampilkan(`Pengaturan kelas "${data.name}" disimpan.`, "sukses");
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pNama = pesanField(kesalahan.details, "name");
        const pBatas = pesanField(kesalahan.details, "memberLimit");
        if (pNama) setSalahNama(pNama);
        if (pBatas) setSalahBatas(pBatas);
        if (!pNama && !pBatas) setGalatUmum(kesalahan.message);
      } else {
        setGalatUmum("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMenyimpanUmum(false);
    }
  }

  async function salinKode() {
    if (!kelas.inviteCode || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(kelas.inviteCode);
      setTersalinKode(true);
      tampilkan("Kode undangan disalin.", "sukses");
      window.setTimeout(() => setTersalinKode(false), 2000);
    } catch {
      tampilkan("Gagal menyalin kode. Salin secara manual.", "error");
    }
  }

  async function buatKodeBaru() {
    if (!hak.bolehAturKelas) return;
    setMembuatKode(true);
    try {
      const { data } = await api<ClassDto>(`/classes/${kelas.id}`, {
        method: "PATCH",
        body: JSON.stringify({ regenerateInviteCode: true }),
      });
      router.refresh();
      tampilkan(`Kode undangan diperbarui menjadi ${data.inviteCode ?? "baru"}.`, "sukses");
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal memperbarui kode undangan.",
        "error",
      );
    } finally {
      setMembuatKode(false);
    }
  }

  async function tambahPj(sub: SubkelasItem, userId: string) {
    if (!userId || !hak.bolehAturKelas) return;
    const kandidat = anggota.find((a) => a.userId === userId);
    setProsesPjKunci(`add:${sub.id}`);
    try {
      await api<SubclassPjDto>(`/subclasses/${sub.id}/pj`, {
        method: "POST",
        body: JSON.stringify({ userId }),
      });
      setPilihanPjPerSub((lama) => ({ ...lama, [sub.id]: "" }));
      router.refresh();
      tampilkan(`${kandidat?.name ?? "Anggota"} ditunjuk sebagai PJ ${sub.name}.`, "sukses");
    } catch (kesalahan) {
      tampilkan(kesalahan instanceof ApiError ? kesalahan.message : "Gagal menunjuk PJ.", "error");
    } finally {
      setProsesPjKunci(null);
    }
  }

  async function cabutPj(sub: SubkelasItem, userId: string, namaPj: string) {
    if (!hak.bolehAturKelas) return;
    setProsesPjKunci(`del:${sub.id}:${userId}`);
    try {
      await api<null>(`/subclasses/${sub.id}/pj/${userId}`, { method: "DELETE" });
      router.refresh();
      tampilkan(`Jabatan PJ ${namaPj} di ${sub.name} dicabut.`, "sukses");
    } catch (kesalahan) {
      tampilkan(kesalahan instanceof ApiError ? kesalahan.message : "Gagal mencabut PJ.", "error");
    } finally {
      setProsesPjKunci(null);
    }
  }

  async function resetTemaSuperadmin() {
    setMeresetTema(true);
    try {
      await api<ClassDto>(`/classes/${kelas.id}/theme`, { method: "DELETE" });
      router.refresh();
      tampilkan("Tema kelas dikembalikan ke bawaan Klass.", "sukses");
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal mereset tema kelas.",
        "error",
      );
    } finally {
      setMeresetTema(false);
    }
  }

  async function bukaBlokir(item: BlokirItem) {
    if (!hak.bolehAturKelas) return;
    setUnbanUserId(item.userId);
    try {
      await api<null>(`/classes/${kelas.id}/bans/${item.userId}`, { method: "DELETE" });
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

  async function arsipkanKelas() {
    setMemprosesArsip(true);
    setGalatArsip(null);
    try {
      await api<ClassDto>(`/classes/${kelas.id}/archive`, { method: "POST" });
      setArsipTerbuka(false);
      router.refresh();
      tampilkan("Kelas berhasil diarsipkan. Isi kelas sekarang hanya bisa dibaca.", "sukses");
    } catch (kesalahan) {
      setGalatArsip(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal mengarsipkan kelas.",
      );
    } finally {
      setMemprosesArsip(false);
    }
  }

  return (
    <div className="kelas-setelan">
      <aside className="kelas-setelan__nav" aria-label="Bagian pengaturan kelas">
        <GeserHorizontal kelasIsi="kelas-setelan__daftar-nav" ariaLabel="Bagian pengaturan kelas">
          {daftarBagian.map((bagian) => {
            const Ikon = bagian.ikon;
            return (
              <a key={bagian.id} href={`#${bagian.id}`} className="kelas-setelan__link">
                <Ikon size={15} aria-hidden="true" />
                <span>{bagian.label}</span>
                {bagian.id === "subkelas" ? (
                  <span className="kelas-setelan__badge">{subkelas.length}</span>
                ) : null}
                {bagian.id === "blokir" && blokir.length > 0 ? (
                  <span className="kelas-setelan__badge">{blokir.length}</span>
                ) : null}
              </a>
            );
          })}
        </GeserHorizontal>
      </aside>

      <div className="kelas-setelan__isi">
        {hak.terkunci ? (
          <div className="kelas-setelan__pemberitahuan" role="status">
            <Archive size={17} aria-hidden="true" />
            <p>
              <strong>Kelas ini sudah diarsipkan.</strong> Seluruh pengaturan ditampilkan hanya-baca
              dan tidak dapat diubah lagi.
            </p>
          </div>
        ) : !hak.bolehAturKelas && isSuperadmin ? (
          <div className="kelas-setelan__pemberitahuan" role="status">
            <ShieldCheck size={17} aria-hidden="true" />
            <p>
              <strong>Mode inspeksi Superadmin.</strong> Perubahan pengaturan kelas hanya dapat
              dilakukan oleh Admin kelas; Superadmin dapat mereset tema kelas ke bawaan.
            </p>
          </div>
        ) : null}

        {/* 1. Identitas & Akses Kelas */}
        <section id="umum" className="kelas-panel" aria-labelledby="judul-setelan-umum">
          <div className="kelas-panel__kepala">
            <div>
              <h2 id="judul-setelan-umum" className="kelas-panel__judul">
                <Settings size={18} aria-hidden="true" />
                Umum & akses kelas
              </h2>
              <p className="kelas-seksi-desc">
                Ubah nama kelas, kapasitas anggota, visibilitas di direktori, serta kode undangan.
              </p>
            </div>
          </div>

          <form className="kelas-dialog-form" onSubmit={simpanUmum}>
            <div className="kelas-dialog-dua-kolom">
              <Field salah={Boolean(salahNama)}>
                <FieldLabel htmlFor="setelan-nama-kelas">Nama kelas</FieldLabel>
                <FieldInput
                  id="setelan-nama-kelas"
                  value={name}
                  maxLength={50}
                  disabled={!hak.bolehAturKelas}
                  onChange={(e) => setName(e.target.value)}
                />
                {salahNama ? (
                  <FieldError>{salahNama}</FieldError>
                ) : (
                  <FieldHint>3–50 karakter.</FieldHint>
                )}
              </Field>

              <Field salah={Boolean(salahBatas)}>
                <FieldLabel htmlFor="setelan-batas-anggota">Batas anggota (opsional)</FieldLabel>
                <FieldInput
                  id="setelan-batas-anggota"
                  type="number"
                  min={1}
                  max={10000}
                  placeholder="Kosongkan untuk tanpa batas"
                  value={memberLimit}
                  disabled={!hak.bolehAturKelas}
                  onChange={(e) => setMemberLimit(e.target.value)}
                />
                {salahBatas ? (
                  <FieldError>{salahBatas}</FieldError>
                ) : (
                  <FieldHint>
                    Saat ini {kelas.jumlahAnggota} anggota. Anggota lama tetap aman bila batas
                    diturunkan.
                  </FieldHint>
                )}
              </Field>
            </div>

            <Toggle
              id="setelan-terdaftar-kelas"
              checked={isListed}
              disabled={!hak.bolehAturKelas}
              onChange={(e) => setIsListed(e.target.checked)}
              label="Tampilkan di daftar kelas terdaftar (orang bisa mencari & gabung tanpa kode)"
            />

            {galatUmum ? <FieldError>{galatUmum}</FieldError> : null}

            {hak.bolehAturKelas ? (
              <div className="kelas-setelan-aksi">
                <TombolKertas
                  type="submit"
                  variant="primary"
                  size="sm"
                  sedangMemproses={menyimpanUmum}
                  disabled={!bolehSimpanUmum}
                >
                  Simpan perubahan
                </TombolKertas>
              </div>
            ) : null}
          </form>

          <div className="kelas-setelan-kode">
            <div className="kelas-setelan-kode__info">
              <span className="kelas-kode__label">Kode undangan kelas</span>
              <code className="kelas-setelan-kode__nilai">{kelas.inviteCode ?? "Belum ada"}</code>
              <span className="kelas-kode__catatan">
                Membuat kode baru akan langsung menonaktifkan kode undangan lama.
              </span>
            </div>
            <div className="kelas-setelan-kode__tombol">
              {kelas.inviteCode ? (
                <TombolKertas variant="secondary" size="sm" onClick={() => void salinKode()}>
                  {tersalinKode ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  {tersalinKode ? "Tersalin" : "Salin kode"}
                </TombolKertas>
              ) : null}
              {hak.bolehAturKelas ? (
                <TombolKertas
                  variant="ghost"
                  size="sm"
                  sedangMemproses={membuatKode}
                  onClick={() => void buatKodeBaru()}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  Buat kode baru
                </TombolKertas>
              ) : null}
            </div>
          </div>
        </section>

        {/* 2. Mata Kuliah / Subkelas */}
        <KelolaSubkelas
          id="subkelas"
          classId={kelas.id}
          subkelas={subkelas}
          anggota={anggota}
          akses={akses}
          modeKelola
          className=""
        />

        {/* 3. Penugasan PJ per Mata Kuliah */}
        <section id="pj" className="kelas-panel" aria-labelledby="judul-setelan-pj">
          <div className="kelas-panel__kepala">
            <div>
              <h2 id="judul-setelan-pj" className="kelas-panel__judul">
                <ShieldCheck size={18} aria-hidden="true" />
                Penanggung jawab (PJ) per mata kuliah
              </h2>
              <p className="kelas-seksi-desc">
                Tunjuk maksimal 2 PJ untuk tiap subkelas agar mereka bisa mengelola jadwal, materi,
                dan tugas mata kuliahnya.
              </p>
            </div>
            <Link className="kelas-tautan-kecil" href={`/classes/${kelas.id}/members`}>
              Lihat semua anggota
            </Link>
          </div>

          {subkelas.length > 0 ? (
            <ul className="kelas-setelan-pj-daftar">
              {subkelas.map((sub) => {
                const pjIds = new Set(sub.pj.map((p) => p.userId));
                const kandidat = anggota.filter((a) => !pjIds.has(a.userId));
                const penuh = sub.pj.length >= 2;
                const terpilih = pilihanPjPerSub[sub.id] ?? "";

                return (
                  <li key={sub.id} className="kelas-setelan-pj-baris">
                    <div className="kelas-setelan-pj-baris__kepala">
                      <div className="kelas-setelan-pj-baris__identitas">
                        <span
                          className="kelas-folder-dot kelas-pita--subkelas"
                          style={gayaWarnaSubkelas(sub.color)}
                          aria-hidden="true"
                        />
                        <strong>{sub.name}</strong>
                      </div>
                      <span
                        className={`kelas-lencana ${
                          penuh ? "kelas-lencana--biru" : "kelas-lencana--netral"
                        }`}
                      >
                        {sub.pj.length}/2 PJ
                      </span>
                    </div>

                    <div className="kelas-setelan-pj-baris__isi">
                      <div className="kelas-setelan-pj-chips">
                        {sub.pj.length > 0 ? (
                          sub.pj.map((pj) => {
                            const sedangCabut = prosesPjKunci === `del:${sub.id}:${pj.userId}`;
                            return (
                              <span key={pj.userId} className="kelas-setelan-pj-chip">
                                <span>{pj.name}</span>
                                {hak.bolehAturKelas ? (
                                  <button
                                    type="button"
                                    className="kelas-setelan-pj-chip__hapus"
                                    aria-label={`Cabut PJ ${pj.name} dari ${sub.name}`}
                                    disabled={sedangCabut}
                                    onClick={() => void cabutPj(sub, pj.userId, pj.name)}
                                  >
                                    <X size={12} aria-hidden="true" />
                                  </button>
                                ) : null}
                              </span>
                            );
                          })
                        ) : (
                          <span className="kelas-panel__catatan">Belum ada PJ ditunjuk.</span>
                        )}
                      </div>

                      {hak.bolehAturKelas && !penuh ? (
                        <div className="kelas-setelan-pj-tambah">
                          <label className="sr-only" htmlFor={`pilih-pj-${sub.id}`}>
                            Pilih anggota untuk menjadi PJ {sub.name}
                          </label>
                          <select
                            id={`pilih-pj-${sub.id}`}
                            className="kelas-pilih kelas-pilih--kecil"
                            value={terpilih}
                            disabled={kandidat.length === 0 || prosesPjKunci === `add:${sub.id}`}
                            onChange={(e) =>
                              setPilihanPjPerSub((lama) => ({ ...lama, [sub.id]: e.target.value }))
                            }
                          >
                            <option value="">
                              {kandidat.length > 0
                                ? "Pilih anggota…"
                                : "Semua anggota sudah menjadi PJ"}
                            </option>
                            {kandidat.map((a) => (
                              <option key={a.userId} value={a.userId}>
                                {a.name} ({a.peran})
                              </option>
                            ))}
                          </select>
                          <TombolKertas
                            variant="secondary"
                            size="sm"
                            disabled={!terpilih}
                            sedangMemproses={prosesPjKunci === `add:${sub.id}`}
                            onClick={() => void tambahPj(sub, terpilih)}
                          >
                            <UserPlus size={14} aria-hidden="true" />
                            Jadikan PJ
                          </TombolKertas>
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="kelas-kosong kelas-kosong--kecil">
              <ShieldCheck size={20} aria-hidden="true" />
              <p>
                Tambahkan mata kuliah / subkelas terlebih dahulu di bagian atas sebelum menunjuk PJ.
              </p>
            </div>
          )}
        </section>

        {/* 4. Tema & Tampilan Kelas (F6) */}
        <section id="tema" className="kelas-panel" aria-labelledby="judul-setelan-tema">
          <div className="kelas-panel__kepala">
            <div>
              <h2 id="judul-setelan-tema" className="kelas-panel__judul">
                <Palette size={18} aria-hidden="true" />
                Tema & tampilan kelas
              </h2>
              <p className="kelas-seksi-desc">
                Sesuaikan warna aksen, warna teks (kontras WCAG ≥ 4,5:1), logo, banner hero, dan
                latar belakang kelas.
              </p>
            </div>

            {bolehResetTema ? (
              <TombolKertas
                variant="ghost"
                size="sm"
                sedangMemproses={meresetTema}
                onClick={() => void resetTemaSuperadmin()}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Reset tema bawaan
              </TombolKertas>
            ) : null}
          </div>

          <FormTemaKelas
            kelas={kelas}
            modeInline
            nonaktif={!hak.bolehAturKelas}
            saatSelesai={(pesan) => tampilkan(pesan, "sukses")}
          />
        </section>

        {/* 5. Daftar Blokir */}
        <section id="blokir" className="kelas-panel" aria-labelledby="judul-setelan-blokir">
          <div className="kelas-panel__kepala">
            <div>
              <h2 id="judul-setelan-blokir" className="kelas-panel__judul">
                <Ban size={18} aria-hidden="true" />
                Daftar blokir
              </h2>
              <p className="kelas-seksi-desc">
                Akun yang diblokir tidak bisa bergabung kembali sampai blokirnya dibuka. Untuk
                mengeluarkan atau memblokir anggota aktif, buka tab Anggota.
              </p>
            </div>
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
            <p className="kelas-panel__catatan">Tidak ada akun yang diblokir di kelas ini.</p>
          )}
        </section>

        {/* 6. Zona Berbahaya — Arsipkan Kelas */}
        <section
          id="arsip"
          className="kelas-panel kelas-panel--bahaya"
          aria-labelledby="judul-setelan-arsip"
        >
          <div className="kelas-panel__kepala">
            <div>
              <h2 id="judul-setelan-arsip" className="kelas-panel__judul">
                <Archive size={18} aria-hidden="true" />
                Zona berbahaya · Arsipkan kelas
              </h2>
              <p className="kelas-seksi-desc">
                {hak.terkunci
                  ? "Kelas ini sudah berstatus diarsipkan secara permanen."
                  : "Setelah diarsipkan, seluruh materi, jadwal, tugas, dan anggota tetap dapat dibaca tetapi tidak dapat diubah lagi. Tindakan ini tidak bisa dibatalkan."}
              </p>
            </div>

            {hak.bolehAturKelas ? (
              <TombolKertas
                variant="danger"
                size="sm"
                onClick={() => {
                  setGalatArsip(null);
                  setArsipTerbuka(true);
                }}
              >
                <Archive size={14} aria-hidden="true" />
                Arsipkan kelas
              </TombolKertas>
            ) : (
              <span className="kelas-lencana kelas-lencana--netral">
                {hak.terkunci ? "Sudah diarsipkan" : "Hanya admin kelas"}
              </span>
            )}
          </div>
        </section>
      </div>

      <Dialog
        terbuka={arsipTerbuka}
        saatTutup={() => setArsipTerbuka(false)}
        judul="Arsipkan kelas ini?"
      >
        <div className="kelas-dialog-form">
          <p className="kelas-dialog-teks">
            Setelah <strong>{kelas.name}</strong> diarsipkan, semua materi, jadwal, tugas, dan
            daftar anggota tetap bisa dibaca, tetapi tidak bisa diubah lagi. Tindakan arsip tidak
            bisa dibatalkan.
          </p>
          {galatArsip ? <FieldError>{galatArsip}</FieldError> : null}
          <div className="modal__footer kelas-dialog-form__aksi">
            <TombolKertas variant="secondary" size="sm" onClick={() => setArsipTerbuka(false)}>
              Batal
            </TombolKertas>
            <TombolKertas
              variant="danger"
              size="sm"
              sedangMemproses={memprosesArsip}
              onClick={() => void arsipkanKelas()}
            >
              Ya, arsipkan kelas
            </TombolKertas>
          </div>
        </div>
      </Dialog>

      <ToastRegion daftar={daftarToast} saatTutup={tutup} />
    </div>
  );
}
