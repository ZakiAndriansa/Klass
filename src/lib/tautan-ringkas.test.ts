import { describe, expect, it } from "vitest";

import { kenaliTautan, pecahTeksTautan, ringkasTeksTautan } from "./tautan-ringkas";

describe("kenaliTautan", () => {
  it("mengenali Google Drive, Docs, Slides, Sheets, Forms, dan Meet", () => {
    expect(kenaliTautan("https://drive.google.com/file/d/1abc/view")).toMatchObject({
      kode: "google-drive",
      label: "Google Drive",
    });
    expect(kenaliTautan("https://docs.google.com/document/d/1abc/edit")).toMatchObject({
      kode: "google-docs",
      label: "Google Docs",
    });
    expect(kenaliTautan("https://docs.google.com/presentation/d/1abc/edit")).toMatchObject({
      kode: "google-slides",
      label: "Google Slides",
    });
    expect(kenaliTautan("https://docs.google.com/spreadsheets/d/1abc/edit")).toMatchObject({
      kode: "google-sheets",
      label: "Google Sheets",
    });
    expect(kenaliTautan("https://forms.gle/xyz123")).toMatchObject({
      kode: "google-forms",
      label: "Google Forms",
    });
    expect(kenaliTautan("https://meet.google.com/abc-defg-hij")).toMatchObject({
      kode: "google-meet",
      label: "Google Meet",
    });
  });

  it("mengenali YouTube, Zoom, Figma, GitHub, Notion, dan Canva", () => {
    expect(kenaliTautan("https://youtu.be/dQw4w9WgXcQ")).toMatchObject({
      kode: "youtube",
      label: "YouTube",
    });
    expect(kenaliTautan("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toMatchObject({
      kode: "youtube",
      label: "YouTube",
    });
    expect(kenaliTautan("https://us02web.zoom.us/j/123456789?pwd=abc")).toMatchObject({
      kode: "zoom",
      label: "Zoom",
    });
    expect(
      kenaliTautan(
        "https://www.figma.com/design/lupP3GAvKXyACaHCcwo6C6/ILDAY-UNDANGAN?node-id=133-466",
      ),
    ).toMatchObject({
      kode: "figma",
      label: "Figma",
    });
    expect(kenaliTautan("https://github.com/ZakiAndriansa/Klass")).toMatchObject({
      kode: "github",
      label: "GitHub",
    });
    expect(kenaliTautan("https://www.notion.so/Catatan-Kuliah-123")).toMatchObject({
      kode: "notion",
      label: "Notion",
    });
    expect(kenaliTautan("https://www.canva.com/design/DAF123/view")).toMatchObject({
      kode: "canva",
      label: "Canva",
    });
  });

  it("mengembalikan nama domain bersih untuk situs lain", () => {
    expect(kenaliTautan("https://www.wikipedia.org/wiki/Basis_data")).toMatchObject({
      kode: "web",
      label: "wikipedia.org",
      domain: "wikipedia.org",
    });
  });

  it("menolak teks biasa dan protokol berbahaya", () => {
    expect(kenaliTautan("GDS507")).toBeNull();
    expect(kenaliTautan("javascript:alert(1)")).toBeNull();
    expect(kenaliTautan("ftp://example.com/berkas.pdf")).toBeNull();
  });
});

describe("pecahTeksTautan & ringkasTeksTautan", () => {
  it("memisahkan teks ruangan dan URL rapat", () => {
    const segmen = pecahTeksTautan("GDS507 · https://us02web.zoom.us/j/999111.");
    expect(segmen).toEqual([
      { tipe: "teks", teks: "GDS507 · " },
      {
        tipe: "tautan",
        info: {
          kode: "zoom",
          label: "Zoom",
          domain: "us02web.zoom.us",
          url: "https://us02web.zoom.us/j/999111",
        },
      },
      { tipe: "teks", teks: "." },
    ]);
    expect(ringkasTeksTautan("GDS507 · https://us02web.zoom.us/j/999111.")).toBe("GDS507 · Zoom.");
  });

  it("membiarkan catatan biasa tanpa URL tetap utuh", () => {
    expect(ringkasTeksTautan("GDS507")).toBe("GDS507");
  });
});
