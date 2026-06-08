/* FOUNDRY-BUILT · Word to PDF — Foundry Tools (web). Uses ZipCore + PdfCore.
   A .docx is a ZIP of XML. We unzip word/document.xml (our INFLATE), extract paragraphs and
   text runs, and lay them into a PDF (our writer). Text-focused; complex layout is simplified. */
(function () {
  "use strict";
  const { el, download, dropzone, readFile } = RW;
  const app = document.getElementById("app");

  function render() {
    const dz = el("div.rw-drop", null, "Drop a .docx file, or click to choose. ",
      el("div.rw-note", { style: { marginTop: ".3rem" } }, "Converted locally — never uploaded."));
    dropzone(dz, convert, { accept: ".docx" });
    app.replaceChildren(el("div.rw-card", null, dz,
      el("div.rw-row", { style: { marginTop: ".8rem" } },
        el("label.rw-label", { style: { margin: 0 } }, "Page:"), sel("size", [["a4", "A4"], ["letter", "Letter"]], "a4"),
        el("label.rw-label", { style: { margin: 0 } }, "Font size:"), el("input", { id: "fs", type: "number", value: "11", min: "8", max: "16", style: { maxWidth: "80px" } })),
      el("p.rw-note", { id: "status", style: { marginTop: ".7rem" } }, "Drop a .docx to convert.")));
    document.getElementById("rw-year").textContent = new Date().getFullYear();
  }
  function sel(id, opts, val) { const s = el("select", { id }); opts.forEach(([v, t]) => s.append(el("option", { value: v, selected: v === val ? "" : null }, t))); return s; }
  const dexml = s => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d));

  async function convert(files) {
    const status = document.getElementById("status"); status.textContent = "Unzipping…";
    let zip;
    try { zip = ZipCore.readZip(new Uint8Array(await readFile(files[0], "buffer"))); }
    catch (e) { status.innerHTML = `<span class="rw-err">${e.message}</span>`; return; }
    const entry = zip.entries.find(e => e.name === "word/document.xml");
    if (!entry) { status.innerHTML = `<span class="rw-err">Not a valid .docx (no word/document.xml)</span>`; return; }
    const xml = new TextDecoder().decode(zip.read(entry));
    const paras = [];
    xml.replace(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g, (_, body) => {
      const heading = /<w:pStyle[^>]*w:val="(Heading[1-3]|Title)"/.test(body);
      let text = ""; body.replace(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g, (__, t) => { text += dexml(t); return ""; });
      paras.push({ text: text.trim(), heading }); return "";
    });
    if (!paras.length) { status.innerHTML = `<span class="rw-err">No text found.</span>`; return; }

    const size = document.getElementById("size").value, fs = +document.getElementById("fs").value || 11;
    const doc = PdfCore.create({ size }); const [pw, ph] = size === "letter" ? PdfCore.LETTER : PdfCore.A4;
    const M = 56, maxW = pw - M * 2; doc.addPage(size); let y = M;
    for (const p of paras) {
      if (!p.text) { y += fs * 0.8; continue; }
      const fsize = p.heading ? fs + 5 : fs, lh = fsize * 1.4, font = p.heading ? "Helvetica-Bold" : "Helvetica";
      const words = p.text.split(/\s+/); let line = "";
      const flush = () => { if (y + lh > ph - M) { doc.addPage(size); y = M; } if (line) { doc.text(M, y, line, { size: fsize, font }); y += lh; } line = ""; };
      for (const w of words) { const t = line ? line + " " + w : w; if (doc.widthOfText(t, fsize) > maxW && line) { flush(); line = w; } else line = t; }
      flush(); y += fs * 0.5;
    }
    download(new Blob([doc.save()], { type: "application/pdf" }), files[0].name.replace(/\.docx$/i, "") + ".pdf");
    status.innerHTML = `<span class="rw-ok">✓ ${paras.length} paragraphs → PDF.</span>`;
  }
  render();
})();
