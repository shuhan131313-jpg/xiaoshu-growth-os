import JSZip from "jszip";
import { writeFile, mkdir } from "node:fs/promises";

// Original short text, created solely for testing the local reader.
const zip = new JSZip();
zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
zip.file("META-INF/container.xml", '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
zip.file("OEBPS/content.opf", `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:study-test</dc:identifier><dc:title>窗边的两页</dc:title><dc:language>zh</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c1" href="one.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="two.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>`);
zip.file("OEBPS/nav.xhtml", `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>目录</title></head><body><nav epub:type="toc" xmlns:epub="http://www.idpf.org/2007/ops"><ol><li><a href="one.xhtml">第一章 窗</a></li><li><a href="two.xhtml">第二章 灯</a></li></ol></nav></body></html>`);
zip.file("OEBPS/one.xhtml", `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>第一章 窗</title></head><body><h1>第一章 窗</h1><p>雨停之后，窗上还留着一行没有写完的字。</p></body></html>`);
zip.file("OEBPS/two.xhtml", `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>第二章 灯</title></head><body><h1>第二章 灯</h1><p>她点亮桌上的灯，继续写下那句话。</p></body></html>`);
await mkdir(".study-test", { recursive: true });
await writeFile(".study-test/窗边的两页.epub", await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
