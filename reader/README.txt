Read/Extract — ebook reader web app
===================================

Opens EPUB, MOBI, AZW3/AZW (without DRM), PDF, FB2, CBZ, TXT, Markdown and HTML.
Highlight text -> "Add to extracts", or pull out a page, a page range or whole chapters,
then "Copy for Claude" (or "Share" on a phone) to paste everything, with sources, into Claude.

Books never leave your device: they are opened in the browser and kept (for the
"Recent books" shelf) in that browser's own storage.

PUT IT ONLINE (any one of these, all free)
------------------------------------------
It is a static site: just these files, no server code. It must be served over https
for install and offline mode to work.

1. Netlify Drop: sign in at app.netlify.com, open "Sites", and drag this whole
   folder onto the "drag and drop your site folder" area. You get an https link.
2. Cloudflare Pages: dash.cloudflare.com -> Workers & Pages -> Create -> Pages ->
   "Upload assets" -> drop this folder.
3. GitHub Pages: put these files in a repository, then Settings -> Pages ->
   Deploy from branch (main, / root).

INSTALL IT
----------
- iPhone/iPad (Safari): open the link -> Share -> Add to Home Screen.
- Android (Chrome): open the link -> menu -> Install app (or "Add to Home screen").
- Laptop (Chrome/Edge): open the link -> install icon in the address bar,
  or the "Install as an app" button in the Aa (display settings) menu.
  Once installed on a desktop you can also open .epub/.mobi/.pdf files with it.

After the first visit it works offline.

TRY IT ON YOUR LAPTOP WITHOUT HOSTING
-------------------------------------
In this folder run:  python3 -m http.server 8000   then open http://localhost:8000
(Opening index.html directly from disk won't work: browsers block the modules it uses.)

Credits: built on foliate-js (MIT) and Mozilla pdf.js (Apache 2.0); see lib/LICENSE.txt
and lib/vendor/pdfjs/THIRD_PARTY_LICENSES.txt.
