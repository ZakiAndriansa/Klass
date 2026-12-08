/**
 * Utilitas pemendek tautan eksternal menjadi label layanan + simbol yang rapi
 * (contoh: `drive.google.com/...` -> "Google Drive", `youtu.be/...` -> "YouTube",
 * `zoom.us/...` -> "Zoom", `figma.com/...` -> "Figma").
 *
 * Hanya menerima protokol `http:` dan `https:` agar aman dirender sebagai tautan.
 */

export type KodeLayananTautan =
  | "google-drive"
  | "google-docs"
  | "google-slides"
  | "google-sheets"
  | "google-forms"
  | "google-meet"
  | "google-classroom"
  | "youtube"
  | "zoom"
  | "figma"
  | "github"
  | "notion"
  | "canva"
  | "miro"
  | "teams"
  | "onedrive"
  | "discord"
  | "whatsapp"
  | "web";

export type InfoTautan = {
  kode: KodeLayananTautan;
  label: string;
  domain: string;
  url: string;
};

export type SegmenTeksTautan =
  | { tipe: "teks"; teks: string }
  | { tipe: "tautan"; info: InfoTautan };

function cocokHost(host: string, target: string): boolean {
  return host === target || host.endsWith(`.${target}`);
}

/**
 * Mengenali layanan dari sebuah URL `http(s)`. Mengembalikan `null` jika
 * string bukan URL web yang valid.
 */
export function kenaliTautan(mentah: string): InfoTautan | null {
  const bersih = mentah.trim();
  if (!bersih) return null;

  let parsed: URL;
  try {
    parsed = new URL(bersih);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const domain = host.replace(/^www\./, "");
  const path = parsed.pathname.toLowerCase();
  const url = parsed.toString();

  if (cocokHost(host, "drive.google.com")) {
    return { kode: "google-drive", label: "Google Drive", domain, url };
  }
  if (cocokHost(host, "docs.google.com")) {
    if (path.startsWith("/presentation")) {
      return { kode: "google-slides", label: "Google Slides", domain, url };
    }
    if (path.startsWith("/spreadsheets")) {
      return { kode: "google-sheets", label: "Google Sheets", domain, url };
    }
    if (path.startsWith("/forms")) {
      return { kode: "google-forms", label: "Google Forms", domain, url };
    }
    return { kode: "google-docs", label: "Google Docs", domain, url };
  }
  if (cocokHost(host, "forms.gle")) {
    return { kode: "google-forms", label: "Google Forms", domain, url };
  }
  if (cocokHost(host, "meet.google.com")) {
    return { kode: "google-meet", label: "Google Meet", domain, url };
  }
  if (cocokHost(host, "classroom.google.com")) {
    return { kode: "google-classroom", label: "Google Classroom", domain, url };
  }
  if (cocokHost(host, "youtube.com") || cocokHost(host, "youtu.be")) {
    return { kode: "youtube", label: "YouTube", domain, url };
  }
  if (cocokHost(host, "zoom.us")) {
    return { kode: "zoom", label: "Zoom", domain, url };
  }
  if (cocokHost(host, "figma.com")) {
    return { kode: "figma", label: "Figma", domain, url };
  }
  if (cocokHost(host, "github.com")) {
    return { kode: "github", label: "GitHub", domain, url };
  }
  if (cocokHost(host, "notion.so") || cocokHost(host, "notion.site")) {
    return { kode: "notion", label: "Notion", domain, url };
  }
  if (cocokHost(host, "canva.com")) {
    return { kode: "canva", label: "Canva", domain, url };
  }
  if (cocokHost(host, "miro.com")) {
    return { kode: "miro", label: "Miro", domain, url };
  }
  if (cocokHost(host, "teams.microsoft.com") || cocokHost(host, "teams.live.com")) {
    return { kode: "teams", label: "Microsoft Teams", domain, url };
  }
  if (
    cocokHost(host, "onedrive.live.com") ||
    cocokHost(host, "1drv.ms") ||
    cocokHost(host, "sharepoint.com")
  ) {
    return { kode: "onedrive", label: "OneDrive", domain, url };
  }
  if (cocokHost(host, "discord.gg") || cocokHost(host, "discord.com")) {
    return { kode: "discord", label: "Discord", domain, url };
  }
  if (cocokHost(host, "chat.whatsapp.com") || cocokHost(host, "wa.me")) {
    return { kode: "whatsapp", label: "WhatsApp", domain, url };
  }

  return { kode: "web", label: domain, domain, url };
}

const REGEX_URL = /https?:\/\/[^\s<>()]+/gi;

/**
 * Memecah teks bebas (misalnya catatan jadwal `"Ruang GDS507 · https://zoom.us/j/123"`)
 * menjadi segmen teks biasa dan segmen tautan yang dikenali.
 */
export function pecahTeksTautan(teks: string): SegmenTeksTautan[] {
  const hasil: SegmenTeksTautan[] = [];
  let posisi = 0;

  for (const cocok of teks.matchAll(REGEX_URL)) {
    const indeks = cocok.index ?? 0;
    const mentah = cocok[0];
    // Lepaskan tanda baca penutup umum (titik, koma, titik koma) di akhir kalimat.
    const urlBersih = mentah.replace(/[.,;:!?]+$/, "");
    const sisaTandaBaca = mentah.slice(urlBersih.length);

    if (indeks > posisi) {
      hasil.push({ tipe: "teks", teks: teks.slice(posisi, indeks) });
    }

    const info = kenaliTautan(urlBersih);
    if (info) {
      hasil.push({ tipe: "tautan", info });
      if (sisaTandaBaca) {
        hasil.push({ tipe: "teks", teks: sisaTandaBaca });
      }
    } else {
      hasil.push({ tipe: "teks", teks: mentah });
    }

    posisi = indeks + mentah.length;
  }

  if (posisi < teks.length) {
    hasil.push({ tipe: "teks", teks: teks.slice(posisi) });
  }

  return hasil;
}

/**
 * Mengubah URL di dalam teks satu baris (misalnya keterangan Meja/Profil)
 * menjadi label ringkas layanan agar tidak kepanjangan.
 */
export function ringkasTeksTautan(teks: string): string {
  return pecahTeksTautan(teks)
    .map((segmen) => (segmen.tipe === "tautan" ? segmen.info.label : segmen.teks))
    .join("");
}

/** Mengembalikan `true` jika teks mengandung minimal satu tautan `http(s)` valid. */
export function adaTautan(teks: string): boolean {
  return pecahTeksTautan(teks).some((segmen) => segmen.tipe === "tautan");
}
