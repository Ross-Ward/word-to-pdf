/* FOUNDRY-BUILT · PDF Writer — shared core engine (pure, zero dependencies).
   Our own minimal-but-correct PDF generator: %PDF-1.7 header, catalog/pages/page objects,
   the 14 standard Type1 fonts (no embedding), content streams (text/rect/line), JPEG image
   XObjects (DCTDecode), a byte-accurate xref table, trailer and %%EOF.
   Top-left coordinate API (y grows downward) converted internally to PDF's bottom-left space.
   UMD: window.PdfCore / require.  Canonical copy lives at 3-document-pdf/_pdfcore.js;
   each tool ships its own copy as core.js. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PdfCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const A4 = [595.28, 841.89], LETTER = [612, 792];
  const latin1 = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 0xFF; return u; };
  const num = n => { const r = Math.round(n * 100) / 100; return (Number.isInteger(r) ? r : r.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")) + ""; };
  function escText(s) { let o = ""; s = String(s); for (let i = 0; i < s.length; i++) { const ch = s[i], c = s.charCodeAt(i); if (c > 255) { o += "?"; continue; } if (ch === "\\" || ch === "(" || ch === ")") o += "\\" + ch; else if (c < 32) o += " "; else o += ch; } return o; }

  function create(opts) {
    opts = opts || {};
    const defSize = opts.size === "letter" ? LETTER : (Array.isArray(opts.size) ? opts.size : A4);
    const pages = [];
    const fontNames = ["Helvetica"]; // index 0 default; extended on demand
    const images = [];
    let cur = null;

    const useFont = name => { if (!fontNames.includes(name)) fontNames.push(name); return fontNames.indexOf(name); };

    const api = {
      addPage(size) { cur = { size: size === "letter" ? LETTER : (Array.isArray(size) ? size : defSize), ops: [] }; pages.push(cur); return api; },
      text(x, y, str, o) { o = o || {}; useFont(o.font || "Helvetica"); (cur || api.addPage() && cur).ops.push({ t: "text", x, y, str, size: o.size || 12, font: o.font || "Helvetica", color: o.color || [0, 0, 0] }); return api; },
      rect(x, y, w, h, o) { o = o || {}; ensure().ops.push({ t: "rect", x, y, w, h, fill: o.fill, stroke: o.stroke, sw: o.width || 1 }); return api; },
      line(x1, y1, x2, y2, o) { o = o || {}; ensure().ops.push({ t: "line", x1, y1, x2, y2, color: o.color || [0, 0, 0], w: o.width || 1 }); return api; },
      // jpeg: Uint8Array of a JPEG file; w,h = intrinsic pixels; x,y,dw,dh = placement (top-left, points)
      image(jpeg, x, y, dw, dh, iw, ih) { const idx = images.push({ data: jpeg, w: iw, h: ih }) - 1; ensure().ops.push({ t: "image", idx, x, y, w: dw, h: dh }); return api; },
      pageSize() { return (cur || { size: defSize }).size; },
      widthOfText(str, size) { return (size || 12) * 0.5 * String(str).length; }, // approximate (standard-font metrics avg)
      save
    };
    function ensure() { return cur || (api.addPage(), cur); }

    function buildContent(pg) {
      const H = pg.size[1]; let s = "";
      for (const op of pg.ops) {
        if (op.t === "text") {
          const fi = fontNames.indexOf(op.font) + 1; const c = op.color;
          s += `BT\n/F${fi} ${num(op.size)} Tf\n${num(c[0])} ${num(c[1])} ${num(c[2])} rg\n1 0 0 1 ${num(op.x)} ${num(H - op.y - op.size)} Tm\n(${escText(op.str)}) Tj\nET\n`;
        } else if (op.t === "rect") {
          const ybl = H - op.y - op.h;
          if (op.fill) s += `${num(op.fill[0])} ${num(op.fill[1])} ${num(op.fill[2])} rg\n${num(op.x)} ${num(ybl)} ${num(op.w)} ${num(op.h)} re f\n`;
          if (op.stroke) s += `${num(op.stroke[0])} ${num(op.stroke[1])} ${num(op.stroke[2])} RG\n${num(op.sw)} w\n${num(op.x)} ${num(ybl)} ${num(op.w)} ${num(op.h)} re S\n`;
        } else if (op.t === "line") {
          s += `${num(op.color[0])} ${num(op.color[1])} ${num(op.color[2])} RG\n${num(op.w)} w\n${num(op.x1)} ${num(H - op.y1)} m ${num(op.x2)} ${num(H - op.y2)} l S\n`;
        } else if (op.t === "image") {
          const ybl = H - op.y - op.h;
          s += `q\n${num(op.w)} 0 0 ${num(op.h)} ${num(op.x)} ${num(ybl)} cm\n/Im${op.idx + 1} Do\nQ\n`;
        }
      }
      return s;
    }

    function save() {
      if (!pages.length) api.addPage();
      const P = pages.length, F = fontNames.length, I = images.length;
      const pageN = i => 3 + i, contentN = i => 3 + P + i, fontN = j => 3 + 2 * P + j, imageN = k => 3 + 2 * P + F + k;
      const N = 2 + 2 * P + F + I;

      const chunks = []; let offset = 0; const offsets = new Array(N + 1).fill(0);
      const pushStr = s => { const b = latin1(s); chunks.push(b); offset += b.length; };
      const pushBytes = b => { chunks.push(b); offset += b.length; };
      const obj = (n, head, stream, tail) => { offsets[n] = offset; pushStr(`${n} 0 obj\n`); pushStr(head); if (stream) pushBytes(stream); if (tail) pushStr(tail); pushStr("\nendobj\n"); };

      pushStr("%PDF-1.7\n%\xE2\xE3\xCF\xD3\n");
      obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
      obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${pageN(i)} 0 R`).join(" ")}] /Count ${P} >>`);
      pages.forEach((pg, i) => {
        const fontRes = fontNames.map((_, j) => `/F${j + 1} ${fontN(j)} 0 R`).join(" ");
        const imgRes = images.map((_, k) => `/Im${k + 1} ${imageN(k)} 0 R`).join(" ");
        const res = `<< /Font << ${fontRes} >>${I ? ` /XObject << ${imgRes} >>` : ""} >>`;
        obj(pageN(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(pg.size[0])} ${num(pg.size[1])}] /Resources ${res} /Contents ${contentN(i)} 0 R >>`);
      });
      pages.forEach((pg, i) => { const cb = latin1(buildContent(pg)); obj(contentN(i), `<< /Length ${cb.length} >>\nstream\n`, cb, "\nendstream"); });
      fontNames.forEach((name, j) => obj(fontN(j), `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`));
      images.forEach((img, k) => obj(imageN(k), `<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.data.length} >>\nstream\n`, img.data, "\nendstream"));

      const xrefOffset = offset;
      let xref = `xref\n0 ${N + 1}\n0000000000 65535 f \n`;
      for (let n = 1; n <= N; n++) xref += String(offsets[n]).padStart(10, "0") + " 00000 n \n";
      pushStr(xref);
      pushStr(`trailer\n<< /Size ${N + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

      const total = chunks.reduce((a, c) => a + c.length, 0);
      const out = new Uint8Array(total); let p = 0;
      for (const c of chunks) { out.set(c, p); p += c.length; }
      return out;
    }

    return api;
  }

  // decode a "data:image/jpeg;base64,..." (or raw base64) to Uint8Array
  function jpegFromDataUrl(dataUrl) {
    const b64 = dataUrl.replace(/^data:[^,]*,/, "");
    const bin = (typeof atob !== "undefined") ? atob(b64) : Buffer.from(b64, "base64").toString("binary");
    const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u;
  }

  return { create, jpegFromDataUrl, A4, LETTER };
});
