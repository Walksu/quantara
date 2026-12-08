// EPUB 3.0 Standard Generator for Quantara Publications & eBooks.
// Implements full IDPF/W3C EPUB specification with pure Node.js (node:zlib), requiring zero heavy external dependencies.
import { crc32, deflateRawSync } from "node:zlib";
import { listBookChapters } from "./ebooks.ts";
import { readPublished } from "./store.ts";

interface ZipEntry {
  path: string;
  data: Buffer;
  compress: boolean;
}

/**
 * Minimal, standard-compliant PKZIP packer for EPUB archives.
 * EPUB requires 'mimetype' to be the first file, completely uncompressed (store = 0).
 */
export function buildEpubZip(entries: ZipEntry[]): Buffer {
  const parts: Buffer[] = [];
  const cdEntries: Buffer[] = [];
  let offset = 0;

  // Use a stable DOS date/time (2026-10-14 12:00:00)
  const dosTime = (12 << 11) | (0 << 5) | 0;
  const dosDate = ((2026 - 1980) << 9) | (10 << 5) | 14;

  for (const entry of entries) {
    const pathBuf = Buffer.from(entry.path, "utf8");
    const uncompressed = entry.data;
    const crc = crc32(uncompressed);

    let compressed: Buffer;
    let method = 0;

    if (entry.compress) {
      compressed = deflateRawSync(uncompressed);
      method = 8; // Deflate
    } else {
      compressed = uncompressed;
      method = 0; // Stored
    }

    // Local file header (30 bytes + path + extra)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed to extract (2.0)
    localHeader.writeUInt16LE(0, 6); // general purpose bit flag
    localHeader.writeUInt16LE(method, 8); // compression method
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14); // crc-32
    localHeader.writeUInt32LE(compressed.length, 18); // compressed size
    localHeader.writeUInt32LE(uncompressed.length, 22); // uncompressed size
    localHeader.writeUInt16LE(pathBuf.length, 26); // file name length
    localHeader.writeUInt16LE(0, 28); // extra field length

    parts.push(localHeader, pathBuf, compressed);

    // Central directory header (46 bytes + path + extra + comment)
    const cdHeader = Buffer.alloc(46);
    cdHeader.writeUInt32LE(0x02014b50, 0); // signature
    cdHeader.writeUInt16LE(20, 4); // version made by
    cdHeader.writeUInt16LE(20, 6); // version needed
    cdHeader.writeUInt16LE(0, 8); // flags
    cdHeader.writeUInt16LE(method, 10); // compression method
    cdHeader.writeUInt16LE(dosTime, 12);
    cdHeader.writeUInt16LE(dosDate, 14);
    cdHeader.writeUInt32LE(crc, 16);
    cdHeader.writeUInt32LE(compressed.length, 20);
    cdHeader.writeUInt32LE(uncompressed.length, 24);
    cdHeader.writeUInt16LE(pathBuf.length, 28);
    cdHeader.writeUInt16LE(0, 30); // extra
    cdHeader.writeUInt16LE(0, 32); // comment
    cdHeader.writeUInt16LE(0, 34); // disk start
    cdHeader.writeUInt16LE(0, 36); // internal file attributes
    cdHeader.writeUInt32LE(0, 38); // external file attributes
    cdHeader.writeUInt32LE(offset, 42); // relative offset of local header

    cdEntries.push(cdHeader, pathBuf);

    offset += localHeader.length + pathBuf.length + compressed.length;
  }

  const cdOffset = offset;
  let cdSize = 0;
  for (const b of cdEntries) {
    cdSize += b.length;
  }

  // End of central directory record (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // signature
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // disk with central directory
  eocd.writeUInt16LE(entries.length, 8); // entries on disk
  eocd.writeUInt16LE(entries.length, 10); // total entries
  eocd.writeUInt32LE(cdSize, 12); // size of central directory
  eocd.writeUInt32LE(cdOffset, 16); // offset of central directory
  eocd.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([...parts, ...cdEntries, eocd]);
}

/**
 * Converts standard HTML into valid, self-closing XML/XHTML for EPUB e-readers.
 */
function sanitizeXhtml(html: string): string {
  return html
    .replace(/<br\s*>/gi, "<br />")
    .replace(/<hr\s*>/gi, "<hr />")
    .replace(/<img\b([^>]*?)(?<!\/)>/gi, "<img$1 />")
    .replace(/&nbsp;/g, "&#160;")
    .replace(/&copy;/g, "&#169;")
    .replace(/&mdash;/g, "&#8212;")
    .replace(/&ndash;/g, "&#8211;");
}

export async function generateEpub(slug: string): Promise<Buffer | null> {
  const article = await readPublished(slug);
  if (!article || !article.id) return null;

  const chapters = await listBookChapters(article.id);
  const bookTitle = article.title;
  const bookAuthor = article.author || "Quantara 架构智库委员会";
  const bookDate = article.publishedAt ? article.publishedAt.slice(0, 10) : "2026-10-14";
  const bookId = `urn:uuid:quantara-${article.id}`;

  const entries: ZipEntry[] = [];

  // 1. mimetype (MUST be first and uncompressed)
  entries.push({
    path: "mimetype",
    data: Buffer.from("application/epub+zip", "ascii"),
    compress: false,
  });

  // 2. META-INF/container.xml
  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;
  entries.push({
    path: "META-INF/container.xml",
    data: Buffer.from(containerXml, "utf8"),
    compress: true,
  });

  // 3. OEBPS/styles/epub.css
  const epubCss = `
@charset "UTF-8";
body {
  margin: 5% 8%;
  font-family: "PingFang SC", "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 1em;
  line-height: 1.8;
  color: #1a1a1a;
  background-color: #faf9f6;
}
h1, h2, h3, h4 {
  font-family: -apple-system, "PingFang SC", "Helvetica Neue", sans-serif;
  color: #0f172a;
  line-height: 1.35;
  margin-top: 1.6em;
  margin-bottom: 0.6em;
}
h1 { font-size: 1.8em; font-weight: 700; text-align: center; }
h2 { font-size: 1.4em; font-weight: 600; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.3em; }
h3 { font-size: 1.15em; font-weight: 600; }
p { margin-top: 0.8em; margin-bottom: 0.8em; text-indent: 0; }
blockquote {
  margin: 1.2em 0;
  padding: 0.6em 1em;
  border-left: 3px solid #0284c7;
  background-color: #f1f5f9;
  font-style: italic;
}
code {
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  font-size: 0.9em;
  background-color: #f1f5f9;
  padding: 0.15em 0.35em;
  border-radius: 3px;
}
pre {
  background-color: #0f172a;
  color: #e2e8f0;
  padding: 1em;
  border-radius: 6px;
  overflow-x: auto;
  font-size: 0.85em;
  line-height: 1.5;
}
pre code {
  background: transparent;
  color: inherit;
  padding: 0;
}
table {
  width: 100%;
  border-collapse: collapse;
  margin: 1.2em 0;
  font-size: 0.9em;
}
th, td {
  border: 1px solid #cbd5e1;
  padding: 0.5em 0.75em;
  text-align: left;
}
th {
  background-color: #f8fafc;
  font-weight: 600;
}
.cover-page {
  text-align: center;
  padding: 20% 0;
}
.cover-title {
  font-size: 2em;
  font-weight: 800;
  color: #0f172a;
  margin-bottom: 0.5em;
}
.cover-author {
  font-size: 1.1em;
  color: #64748b;
  margin-bottom: 2em;
}
.cover-badge {
  display: inline-block;
  padding: 0.3em 0.8em;
  background-color: #0284c7;
  color: #ffffff;
  border-radius: 12px;
  font-size: 0.8em;
  font-family: sans-serif;
  letter-spacing: 0.05em;
}
`;
  entries.push({
    path: "OEBPS/styles/epub.css",
    data: Buffer.from(epubCss, "utf8"),
    compress: true,
  });

  // 4. Cover page (cover.xhtml)
  const coverHtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">
<head>
  <title>${escapeXml(bookTitle)}</title>
  <link rel="stylesheet" type="text/css" href="styles/epub.css"/>
</head>
<body>
  <div class="cover-page">
    <div class="cover-badge">QUANTARA INTELLIGENCE EBOOK</div>
    <h1 class="cover-title">${escapeXml(bookTitle)}</h1>
    <p class="cover-author">${escapeXml(bookAuthor)}</p>
    <p style="font-size: 0.9em; color: #64748b; margin-top: 3em;">发布日期：${escapeXml(bookDate)}</p>
  </div>
</body>
</html>`;
  entries.push({
    path: "OEBPS/cover.xhtml",
    data: Buffer.from(coverHtml, "utf8"),
    compress: true,
  });

  // 5. Chapters XHTML
  const chapterEntries: Array<{ id: string; title: string; href: string }> = [];

  if (chapters.length > 0) {
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i]!;
      const filename = `chapter_${i + 1}.xhtml`;
      const cleanBody = sanitizeXhtml(ch.html);

      const chHtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">
<head>
  <title>${escapeXml(ch.title)}</title>
  <link rel="stylesheet" type="text/css" href="../styles/epub.css"/>
</head>
<body>
  <header style="margin-bottom: 2em; border-bottom: 1px solid #e2e8f0; padding-bottom: 1em;">
    <p style="font-size: 0.85em; color: #0284c7; font-weight: bold; margin-bottom: 0.3em;">${escapeXml(ch.volumeTitle)}</p>
    <h1 style="text-align: left; margin-top: 0.2em;">${escapeXml(ch.title)}</h1>
    ${ch.summary ? `<p style="font-style: italic; color: #475569;">${escapeXml(ch.summary)}</p>` : ""}
  </header>
  <div class="chapter-content">
    ${cleanBody}
  </div>
</body>
</html>`;

      entries.push({
        path: `OEBPS/chapters/${filename}`,
        data: Buffer.from(chHtml, "utf8"),
        compress: true,
      });

      chapterEntries.push({
        id: `ch_${i + 1}`,
        title: ch.title,
        href: `chapters/${filename}`,
      });
    }
  } else {
    // If no distinct chapters, render full article html
    const filename = "chapter_1.xhtml";
    const cleanBody = sanitizeXhtml(article.html || "");
    const chHtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">
<head>
  <title>${escapeXml(bookTitle)}</title>
  <link rel="stylesheet" type="text/css" href="../styles/epub.css"/>
</head>
<body>
  <div class="chapter-content">
    ${cleanBody}
  </div>
</body>
</html>`;
    entries.push({
      path: `OEBPS/chapters/${filename}`,
      data: Buffer.from(chHtml, "utf8"),
      compress: true,
    });
    chapterEntries.push({
      id: "ch_1",
      title: bookTitle,
      href: `chapters/${filename}`,
    });
  }

  // 6. Navigation Document (OEBPS/nav.xhtml) - EPUB 3
  const navHtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">
<head>
  <title>目录</title>
  <link rel="stylesheet" type="text/css" href="styles/epub.css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>目录</h1>
    <ol>
      <li><a href="cover.xhtml">封面</a></li>
      ${chapterEntries.map((c) => `<li><a href="${c.href}">${escapeXml(c.title)}</a></li>`).join("\n      ")}
    </ol>
  </nav>
</body>
</html>`;
  entries.push({
    path: "OEBPS/nav.xhtml",
    data: Buffer.from(navHtml, "utf8"),
    compress: true,
  });

  // 7. NCX Document (OEBPS/toc.ncx) - EPUB 2 backward compatibility
  const ncx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${bookId}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(bookTitle)}</text></docTitle>
  <navMap>
    <navPoint id="navPoint-0" playOrder="0">
      <navLabel><text>封面</text></navLabel>
      <content src="cover.xhtml"/>
    </navPoint>
    ${chapterEntries
      .map(
        (c, idx) => `
    <navPoint id="navPoint-${idx + 1}" playOrder="${idx + 1}">
      <navLabel><text>${escapeXml(c.title)}</text></navLabel>
      <content src="${c.href}"/>
    </navPoint>`
      )
      .join("")}
  </navMap>
</ncx>`;
  entries.push({
    path: "OEBPS/toc.ncx",
    data: Buffer.from(ncx, "utf8"),
    compress: true,
  });

  // 8. Package Document (OEBPS/content.opf)
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">${bookId}</dc:identifier>
    <dc:title>${escapeXml(bookTitle)}</dc:title>
    <dc:creator>${escapeXml(bookAuthor)}</dc:creator>
    <dc:language>zh-CN</dc:language>
    <dc:publisher>Quantara</dc:publisher>
    <dc:date>${bookDate}</dc:date>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</meta>
  </metadata>
  <manifest>
    <item id="style" href="styles/epub.css" media-type="text/css"/>
    <item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    ${chapterEntries.map((c) => `<item id="${c.id}" href="${c.href}" media-type="application/xhtml+xml"/>`).join("\n    ")}
  </manifest>
  <spine toc="ncx">
    <itemref idref="cover"/>
    ${chapterEntries.map((c) => `<itemref idref="${c.id}"/>`).join("\n    ")}
  </spine>
</package>`;
  entries.push({
    path: "OEBPS/content.opf",
    data: Buffer.from(opf, "utf8"),
    compress: true,
  });

  return buildEpubZip(entries);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
