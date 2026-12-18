import { makeBook } from './lib/view.js'

const $ = s => document.querySelector(s)
const TOUCH = matchMedia('(pointer: coarse)').matches
const IN_CLAUDE = !!window.claude?.use
const CAN_SHARE = !IN_CLAUDE && typeof navigator.share === 'function'
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } },
}

/* ---------------- state ---------------- */
const S = {
  view: null, book: null, bookId: null, meta: { title: '', author: '' },
  isPDF: false, loc: null, docIndex: new WeakMap(), sel: null,
  clips: store.get('rx.clips', []),
  fmt: store.get('rx.fmt', 'xml'), withSrc: store.get('rx.src', true),
  prompt: store.get('rx.prompt', ''), preset: store.get('rx.preset', 'none'),
  theme: store.get('rx.theme', 'paper'), fs: store.get('rx.fs', 100), lh: store.get('rx.lh', 1.5),
  flow: store.get('rx.flow', 'paginated'), zoom: store.get('rx.zoom', 'fit-page'),
  downloads: null,
  pos: store.get('rx.pos', {}), gone: store.get('rx.gone', {}),
  libPath: null, lib: [], libMeta: store.get('rx.libmeta', {}),
}

const PRESETS = [
  ['none', 'Just paste the excerpts', ''],
  ['summary', 'Summarise the key ideas', 'Summarise the key ideas in these excerpts. Keep the author\'s own terms, and note which excerpt each idea comes from.'],
  ['explain', 'Explain in plain language', 'Explain these passages in plain language for a smart reader who is new to the subject. Define any jargon and give one concrete example for each main idea.'],
  ['argue', 'Map the argument', 'Map the argument in these excerpts: the main claims, the evidence behind each, the unstated assumptions, and the weakest points.'],
  ['notes', 'Turn into study notes', 'Turn these excerpts into concise study notes with headings and bullet points. Cite the location of each point.'],
  ['post', 'Draft a LinkedIn post', 'Draft a LinkedIn post of under 200 words built on the strongest idea in these excerpts. Credit the book and author, and end with a question for readers.'],
  ['quiz', 'Quiz me on it', 'Write 6 questions that test real understanding of these passages (not recall of trivia), then give the answers separately at the end.'],
  ['compare', 'Compare the sources', 'Compare what these sources say. Where do they agree, where do they disagree, and what does each one add that the others miss?'],
]

/* ---------------- welcome ---------------- */
const FORMATS = ['EPUB', 'MOBI', 'PDF', 'AZW3', 'AZW', 'FB2', 'CBZ', 'TXT', 'MD', 'HTML']
function renderWelcome() {
  $('#welcome').innerHTML = `
  <div class="row hidden" id="backRow"><button class="btn sm" id="backBtn">← Back to your book</button></div>
  <div id="drop">
    <h1>Open a book.<br>Pull out what matters.</h1>
    <p id="dropTxt">Drop ebooks anywhere on this page, or choose them. One book opens here; pick several to add them all to Recent books. Nothing is uploaded.</p>
    <div class="fmts">${FORMATS.map(f => `<span>${f}</span>`).join('')}</div>
    <div class="row"><button class="btn red" id="chooseBtn">Choose books</button><span class="muted" style="font-size:14px">Books with DRM, such as Kindle store purchases, can't be opened.</span></div>
    <p id="openErr" class="err hidden"></p>
  </div>
  <div class="how">
    <div><b>1</b>Highlight a passage and add it to your extracts.</div>
    <div><b>2</b>Or pull out whole pages, page ranges or chapters.</div>
    <div><b>3</b>Pick what to ask, then copy everything, with sources, into Claude.</div>
  </div>
  <div id="libBox" class="hidden"></div>
  <div id="recent" class="hidden"><h2>Recent books</h2><div id="recentList"></div></div>`
  $('#chooseBtn').onclick = () => $('#file').click()
  renderRecent()
  renderLibrary()
}

/* ---------------- recent books (IndexedDB) ---------------- */
const idb = (() => {
  let p
  const open = () => p ??= new Promise((res, rej) => {
    const r = indexedDB.open('rx-books', 2)
    r.onupgradeneeded = () => {
      const db = r.result
      if (!db.objectStoreNames.contains('books')) db.createObjectStore('books', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('cache')) db.createObjectStore('cache', { keyPath: 'sha' })
    }
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error)
  })
  const tx = async (mode, fn, name = 'books') => {
    const db = await open()
    return new Promise((res, rej) => {
      const t = db.transaction(name, mode); const st = t.objectStore(name)
      const out = fn(st); t.oncomplete = () => res(out?.result); t.onerror = () => rej(t.error)
    })
  }
  return {
    all: () => tx('readonly', st => st.getAll()),
    put: v => tx('readwrite', st => st.put(v)),
    get: id => tx('readonly', st => st.get(id)),
    del: id => tx('readwrite', st => st.delete(id)),
    cacheAll: () => tx('readonly', st => st.getAll(), 'cache'),
    cacheGet: sha => tx('readonly', st => st.get(sha), 'cache'),
    cachePut: v => tx('readwrite', st => st.put(v), 'cache'),
    cacheDel: sha => tx('readwrite', st => st.delete(sha), 'cache'),
  }
})()

async function renderRecent() {
  let list = []
  try { list = (await idb.all()) ?? [] } catch { return }
  list.sort((a, b) => b.opened - a.opened)
  const box = $('#recentList'); if (!box) return
  $('#recent').classList.toggle('hidden', !list.length || GH.on())
  box.innerHTML = list.map(b => `<div class="rb"><button data-open="${esc(b.id)}" style="display:grid;gap:6px;text-align:left">
    <div class="cov" style="${b.cover ? `background-image:url('${esc(b.cover)}')` : ''}">${b.cover ? '' : esc(b.ext?.toUpperCase() ?? '')}</div>
    <span class="t">${esc(b.title)}</span><span class="a">${esc(b.author || '')}</span></button>
    <button class="rbx" data-forget="${esc(b.id)}" aria-label="Remove ${esc(b.title)} from recent">×</button></div>`).join('')
  box.querySelectorAll('[data-open]').forEach(el => el.onclick = async () => {
    const rec = await idb.get(el.dataset.open)
    if (rec?.blob) openFile(new File([rec.blob], rec.name, { type: rec.type }))
  })
  box.querySelectorAll('[data-forget]').forEach(el => el.onclick = async () => { await idb.del(el.dataset.forget); renderRecent() })
}

const RECENT_MAX = 40
async function saveRecent(file, { id, title, author, cover }, opened = Date.now()) {
  const all = (await idb.all()) ?? []
  const old = all.filter(b => b.id !== id).sort((a, b) => b.opened - a.opened).slice(RECENT_MAX - 1)
  for (const b of old) await idb.del(b.id)
  await idb.put({ id, name: file.name, type: file.type, blob: file, title, author, ext: file.name.split('.').pop(), cover, opened })
}
async function remember(file, cover) {
  try { await saveRecent(file, { id: S.bookId, title: S.meta.title, author: S.meta.author, cover }) }
  catch (e) { console.warn('Could not save to recent books', e) }
}

async function thumb(blob) {
  try {
    const bmp = await createImageBitmap(blob)
    const w = 180, h = Math.round(bmp.height * w / bmp.width)
    const c = document.createElement('canvas'); c.width = w; c.height = h
    c.getContext('2d').drawImage(bmp, 0, 0, w, h)
    return c.toDataURL('image/jpeg', .7)
  } catch { return null }
}

/* ---------------- plain text / markdown / html books ---------------- */
async function makeTextBook(file) {
  const ext = file.name.split('.').pop().toLowerCase()
  const raw = await file.text()
  let blocks = [] // {h:level|0, html}
  if (/^x?html?$/.test(ext)) {
    const d = new DOMParser().parseFromString(raw, 'text/html')
    d.querySelectorAll('script,iframe,object,embed,link,meta,form').forEach(n => n.remove())
    d.querySelectorAll('*').forEach(n => [...n.attributes].forEach(a => { if (/^on/i.test(a.name) || /^(src|href)$/i.test(a.name) && /^\s*javascript:/i.test(a.value)) n.removeAttribute(a.name) }))
    for (const n of d.body.children) {
      const m = /^H([1-3])$/.exec(n.tagName)
      blocks.push({ h: m ? +m[1] : 0, html: n.outerHTML, text: m ? n.textContent.trim() : '' })
    }
  } else {
    const md = /^(md|markdown)$/.test(ext)
    const paras = raw.replace(/\r\n?/g, '\n').split(/\n\s*\n/)
    const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\W)\*(.+?)\*(?=\W|$)/g, '$1<i>$2</i>')
    for (let p of paras) {
      p = p.trim(); if (!p) continue
      let m
      if (md && (m = /^(#{1,3})\s+(.+)$/.exec(p.split('\n')[0]))) {
        blocks.push({ h: m[1].length, html: `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`, text: m[2] })
        const rest = p.split('\n').slice(1).join('\n').trim()
        if (rest) blocks.push({ h: 0, html: `<p>${inline(rest).replace(/\n/g, '<br>')}</p>` })
      } else if (!md && /^#{1,3}\s+\S/.test(p) && !p.includes('\n')) {
        const t = p.replace(/^#+\s+/, ''); blocks.push({ h: 2, html: `<h2>${esc(t)}</h2>`, text: t })
      } else if (!md && p.length < 90 && !p.includes('\n') && (/^(chapter|part|book|section|prologue|epilogue|preface|introduction|appendix)\b/i.test(p) || (p === p.toUpperCase() && /[A-Z]{3}/.test(p)))) {
        blocks.push({ h: 2, html: `<h2>${esc(p)}</h2>`, text: p })
      } else if (md && /^(\s*[-*]\s)/.test(p)) {
        blocks.push({ h: 0, html: `<ul>${p.split(/\n(?=\s*[-*]\s)/).map(li => `<li>${inline(li.replace(/^\s*[-*]\s/, ''))}</li>`).join('')}</ul>` })
      } else if (md && p.startsWith('>')) {
        blocks.push({ h: 0, html: `<blockquote>${inline(p.replace(/^>\s?/gm, ''))}</blockquote>` })
      } else blocks.push({ h: 0, html: `<p>${(md ? inline(p) : esc(p)).replace(/\n/g, md ? ' ' : '<br>')}</p>` })
    }
  }
  // group into sections: break at headings, keep sections between ~4KB and ~60KB
  const sections = []; let cur = null
  const flush = () => { if (cur?.parts.length) sections.push(cur); cur = null }
  blocks.forEach((b, i) => {
    if (b.h && cur && cur.size > 4000) flush()
    if (cur && cur.size > 60000) flush()
    cur ??= { parts: [], size: 0, heads: [] }
    if (b.h) { const id = 'h' + i; b.html = b.html.replace(/^<h(\d)/, `<h$1 id="${id}"`); cur.heads.push({ label: b.text, id, h: b.h }) }
    cur.parts.push(b.html); cur.size += b.html.length
  })
  flush()
  if (!sections.length) sections.push({ parts: ['<p></p>'], size: 1, heads: [] })
  const title = file.name.replace(/\.[^.]+$/, '')
  const page = s => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Georgia,serif}h1,h2,h3{line-height:1.2}</style></head><body>${s.parts.join('\n')}</body></html>`
  const urls = new Map()
  const toc = []
  sections.forEach((s, i) => s.heads.forEach(h => toc.push({ label: h.label, href: `${i}#${h.id}` })))
  if (!toc.length) sections.forEach((s, i) => toc.push({ label: `Part ${i + 1}`, href: `${i}` }))
  const split = href => { const [a, b] = String(href).split('#'); return [Number(a), b ?? null] }
  return {
    metadata: { title, author: '' }, toc, dir: 'ltr',
    sections: sections.map((s, i) => ({
      id: i, size: s.size, linear: 'yes',
      load: () => { let u = urls.get(i); if (!u) { u = URL.createObjectURL(new Blob([page(s)], { type: 'text/html' })); urls.set(i, u) } return u },
      unload: () => { const u = urls.get(i); if (u) { URL.revokeObjectURL(u); urls.delete(i) } },
      createDocument: async () => new DOMParser().parseFromString(page(s), 'text/html'),
    })),
    splitTOCHref: split,
    getTOCFragment: (doc, id) => doc.getElementById(id),
    resolveHref: href => { const [index, id] = split(href); return { index, anchor: id ? doc => doc.getElementById(id) : () => 0 } },
    isExternal: uri => /^\w+:/i.test(uri),
  }
}

/* ---------------- open a book ---------------- */
const textName = x => typeof x === 'string' ? x : x ? (x[Object.keys(x)[0]] ?? '') : ''
const personName = a => Array.isArray(a) ? a.map(personName).filter(Boolean).join(', ') : typeof a === 'string' ? a : textName(a?.name)

async function openFile(file, opts = {}) {
  hideSel()
  $('#busy').classList.remove('hidden'); $('#busy').textContent = `Opening ${file.name}…`
  $('#welcome').classList.add('hidden')
  let book
  try {
    const ext = file.name.split('.').pop().toLowerCase()
    book = /^(txt|md|markdown|html?|xhtml)$/.test(ext) ? await makeTextBook(file) : await makeBook(file)
  } catch (e) {
    console.error(e)
    $('#busy').classList.add('hidden')
    if (!S.view) { $('#welcome').classList.remove('hidden'); showOpenErr(e, file) } else toast(errText(e, file))
    return
  }
  if (S.view) { try { S.view.close(); S.view.remove() } catch {} }
  S.book = book
  S.isPDF = !!book.pdf || book.rendition?.layout === 'pre-paginated'
  if (book.pdf) book.rendition.spread = 'none'
  S.meta = { title: textName(book.metadata?.title) || file.name.replace(/\.[^.]+$/, ''), author: personName(book.metadata?.author) }
  S.bookId = `${S.meta.title}|${file.size}`
  S.ext = file.name.split('.').pop().toLowerCase()
  S.libPath = opts.path ?? S.lib.find(b => b.name === file.name && b.size === file.size)?.path ?? null

  S.ready = false
  if (GH.on()) await Promise.race([Sync.pull().catch(() => {}), new Promise(r => setTimeout(r, 2500))])
  const last = S.pos[S.bookId]?.loc ?? store.get('rx.loc.' + S.bookId, null)
  const view = document.createElement('foliate-view')
  S.view = view
  $('#stage').prepend(view)
  view.addEventListener('load', onDocLoad)
  view.addEventListener('relocate', onRelocate)
  view.addEventListener('external-link', e => { e.preventDefault() })
  try {
    await view.open(book)
  } catch (e) {
    console.error(e); $('#busy').classList.add('hidden'); toast(errText(e, file)); return
  }
  $('#stage').classList.toggle('pdf', S.isPDF)
  applyDisplay()
  $('#bookTitle').innerHTML = `${esc(S.meta.title)}${S.meta.author ? ` <span>· ${esc(S.meta.author)}</span>` : ''}`
  document.title = `${S.meta.title} — Ebook reader`
  ;['#prev', '#next', '#bar'].forEach(s => $(s).classList.remove('hidden'))
  ;['#tocBtn', '#setBtn', '#grabScreen', '#grabRange'].forEach(s => $(s).disabled = false)
  $('#grabScreen').textContent = S.isPDF ? 'This page' : 'This screen'
  $('#grabRange').textContent = S.isPDF ? 'Page range…' : 'Chapters…'
  buildTOC()
  $('#results').innerHTML = ''
  try { await view.init({ lastLocation: last, showTextStart: !last }) } catch { await view.goTo(0) }
  S.ready = true
  $('#busy').classList.add('hidden')
  let cover = null
  try { const c = await book.getCover?.(); if (c) cover = await thumb(c) } catch {}
  remember(file, cover)
  if (cover && S.libPath) { const cv = store.get('rx.covers', {}); cv[S.libPath] = cover; if (!store.set('rx.covers', cv)) store.set('rx.covers', { [S.libPath]: cover }) }
  if (GH.on()) {
    if (S.libPath) { S.libMeta[S.libPath] = { title: S.meta.title, author: S.meta.author, bookId: S.bookId }; store.set('rx.libmeta', S.libMeta); Sync.later(2000) }
    else if (store.get('rx.autosave', true) && !opts.noSave) libUpload([file], { quiet: false, meta: { title: S.meta.title, author: S.meta.author, bookId: S.bookId } })
  }
}

/* ---------------- add several books at once ---------------- */
// One file opens straight away, as before. Several files are added to the shelf without opening:
// to the GitHub library when it is connected, otherwise to "Recent books" on this device.
const BOOK_RE = /\.(epub|mobi|azw3?|kf8|prc|pdf|fb2|fbz|cbz|txt|md|markdown|html?|xhtml)$/i
async function addFiles(list) {
  list = [...(list ?? [])]
  if (list.length <= 1) { if (list[0]) openFile(list[0]); return }
  const files = list.filter(f => BOOK_RE.test(f.name))
  const skipped = list.length - files.length
  if (!files.length) { toast('None of those files is a book this reader can open.', 5000); return }
  if (files.length === 1) { openFile(files[0]); return }
  if (GH.on()) { await libUpload(files); return }
  let done = 0; const bad = []; const t0 = Date.now()
  for (const [i, f] of files.entries()) {
    toast(`Adding ${i + 1} of ${files.length}: ${f.name}`, 120000)
    let book
    try {
      const ext = f.name.split('.').pop().toLowerCase()
      book = /^(txt|md|markdown|html?|xhtml)$/.test(ext) ? await makeTextBook(f) : await makeBook(f)
      const title = textName(book.metadata?.title) || f.name.replace(/\.[^.]+$/, '')
      let cover = null
      try { const c = await book.getCover?.(); if (c) cover = await thumb(c) } catch {}
      // keep the order they were picked in: the first one shows first on the shelf
      await saveRecent(f, { id: `${title}|${f.size}`, title, author: personName(book.metadata?.author), cover }, t0 + files.length - i)
      done++
    } catch (e) { console.error(e); bad.push(f.name) }
    finally { try { book?.destroy?.() } catch {} }
  }
  renderRecent()
  let msg = done ? `Added ${done} book${done === 1 ? '' : 's'} to Recent books.` : 'No books were added.'
  if (bad.length) msg += ` Couldn't open: ${bad.join(', ')}.`
  if (skipped) msg += skipped === 1 ? ' Skipped 1 file that isn\'t a book.' : ` Skipped ${skipped} files that aren't books.`
  if (files.length > RECENT_MAX) msg += ` Only the first ${RECENT_MAX} are kept.`
  toast(msg, bad.length || skipped ? 8000 : 4000)
}

function errText(e, file) {
  const m = String(e?.message || e)
  if (/drm|encrypt/i.test(m)) return `“${file.name}” is DRM-protected, so it can't be opened here.`
  if (/not supported|unsupported/i.test(m) || e?.name === 'UnsupportedTypeError') return /\.(mobi|azw\d?|prc|kfx)$/i.test(file.name) ? `“${file.name}” couldn't be read — it's probably DRM-protected (most Kindle store books are).` : `“${file.name}” isn't a format this reader understands.`
  return `Couldn't open “${file.name}”: ${m}`
}
function showOpenErr(e, file) { const el = $('#openErr'); if (el) { el.textContent = errText(e, file); el.classList.remove('hidden') } }

/* ---------------- display settings ---------------- */
const THEMES = { paper: ['#ffffff', '#1a1a1a', '#0645ad'], sepia: ['#f4ecd8', '#3d3024', '#7a4a1d'], night: ['#121212', '#d9d9d9', '#8ab4f8'] }
function bookCSS() {
  const [bg, fg, link] = THEMES[S.theme]
  return `
  html { color-scheme: ${S.theme === 'night' ? 'dark' : 'light'}; background: ${bg} !important; color: ${fg} !important; font-size: ${S.fs}% !important }
  body { background: transparent !important; color: ${fg} !important }
  ${S.theme !== 'paper' ? `body *:not(img):not(svg):not(svg *) { color: inherit !important; background-color: transparent !important; border-color: currentColor !important }` : ''}
  a:link, a:visited { color: ${link} !important }
  p, li, blockquote, dd, div { line-height: ${S.lh} !important }
  p { text-align: start; hyphens: auto }
  pre { white-space: pre-wrap !important }
  img, svg { max-width: 100%; height: auto }
  ::selection { background: rgba(228,0,43,.28) }`
}
function applyDisplay() {
  const [bg] = THEMES[S.theme]
  $('#center').style.setProperty('--rbg', S.isPDF ? (S.theme === 'night' ? '#1b1b1b' : '#e9e9e9') : bg)
  $('#stage').classList.toggle('night', S.theme === 'night')
  $('#stage').classList.toggle('sepia', S.theme === 'sepia')
  const r = S.view?.renderer
  if (r) {
    if (S.isPDF) r.setAttribute('zoom', S.zoom)
    else {
      r.setAttribute('flow', S.flow)
      r.setAttribute('max-inline-size', '720px')
      r.setAttribute('gap', '7%')
      r.setAttribute('margin', '40px')
      r.setStyles?.(bookCSS())
    }
  }
  document.querySelectorAll('.themes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.th === S.theme))
  document.querySelectorAll('#flowSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.flow === S.flow))
  document.querySelectorAll('#zoomSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.zoom === S.zoom))
  document.querySelectorAll('.flow-only').forEach(el => el.classList.toggle('hidden', S.isPDF))
  document.querySelectorAll('.pdf-only').forEach(el => el.classList.toggle('hidden', !S.isPDF))
  $('#fs').value = S.fs; $('#fsv').textContent = S.fs + '%'
  $('#lh').value = S.lh; $('#lhv').textContent = (+S.lh).toFixed(1)
}

/* ---------------- contents ---------------- */
function buildTOC() {
  const toc = S.book.toc ?? []
  const render = items => `<ol>${items.map(i => `<li><a href="#" data-href="${esc(i.href)}">${esc(i.label?.trim() || 'Untitled')}</a>${i.subitems?.length ? render(i.subitems) : ''}</li>`).join('')}</ol>`
  $('#toc').innerHTML = toc.length ? render(toc) : `<p class="note">This book has no table of contents${S.isPDF ? '. Use the page slider below, or search.' : '.'}</p>`
  $('#toc').querySelectorAll('a').forEach(a => a.onclick = e => {
    e.preventDefault(); S.view.goTo(a.dataset.href)
    if (matchMedia('(max-width:900px)').matches) toggleLeft(false)
  })
}

/* ---------------- relocate / progress ---------------- */
function locLabel(loc = S.loc) {
  if (!loc) return ''
  if (S.isPDF) return `Page ${(loc.section?.current ?? 0) + 1} of ${loc.section?.total ?? '?'}`
  const parts = []
  if (loc.tocItem?.label) parts.push(loc.tocItem.label.trim())
  if (loc.pageItem?.label) parts.push(`p. ${loc.pageItem.label}`)
  return parts.join(' · ')
}
function onRelocate(e) {
  const loc = S.loc = e.detail
  $('#slider').value = loc.fraction ?? 0
  $('#pct').textContent = Math.round((loc.fraction ?? 0) * 100) + '%'
  $('#where').textContent = locLabel(loc) || S.meta.title
  const at = S.isPDF ? (loc.section?.current ?? 0) : loc.cfi
  if (at != null && S.ready) {
    S.pos[S.bookId] = { loc: at, t: Date.now() }
    store.set('rx.pos', S.pos); Sync.later(10000)
  }
  const href = loc.tocItem?.href
  $('#toc').querySelectorAll('a').forEach(a => a.classList.toggle('on', !!href && a.dataset.href === href))
  hideSel()
}

/* ---------------- selection ---------------- */
function onDocLoad({ detail: { doc, index } }) {
  S.docIndex.set(doc, index)
  const check = () => setTimeout(() => checkSel(doc), 10)
  doc.addEventListener('pointerup', check)
  doc.addEventListener('keyup', e => { if (e.shiftKey || e.key === 'Shift') check() })
  let selT
  doc.addEventListener('selectionchange', () => {
    const s = doc.getSelection()
    clearTimeout(selT)
    if (!s || s.isCollapsed) return hideSel()
    selT = setTimeout(() => checkSel(doc), 450)
  })
  doc.addEventListener('keydown', onKey)
}
function checkSel(doc) {
  const sel = doc.getSelection()
  const text = sel?.toString().replace(/\s+\n/g, '\n').trim()
  if (!sel || sel.isCollapsed || !text) return hideSel()
  const range = sel.getRangeAt(0)
  const index = S.docIndex.get(doc)
  let cfi = null
  try { cfi = S.view.getCFI(index, range) } catch {}
  let where = ''
  if (S.isPDF) where = `Page ${index + 1}`
  else {
    try { const p = S.view.getProgressOf(index, range); where = [p.tocItem?.label?.trim(), p.pageItem?.label && `p. ${p.pageItem.label}`].filter(Boolean).join(' · ') } catch {}
    where ||= locLabel()
  }
  S.sel = { text: cleanText(text), cfi, index, where }
  // position the floating bar over the selection
  const frame = doc.defaultView.frameElement
  const rr = range.getBoundingClientRect()
  const stage = $('#stage').getBoundingClientRect()
  let x = stage.width / 2, y = 16
  if (frame) {
    const fr = frame.getBoundingClientRect()
    const k = frame.offsetWidth ? fr.width / frame.offsetWidth : 1
    x = fr.left + (rr.left + rr.width / 2) * k - stage.left
    const below = fr.top + rr.bottom * k - stage.top + (TOUCH ? 28 : 12)
    y = TOUCH ? below : fr.top + rr.top * k - stage.top - 52
    if (y < 8 || (TOUCH && y > stage.height - 60)) y = TOUCH ? fr.top + rr.top * k - stage.top - 60 : below
  }
  const bar = $('#selbar'); bar.classList.remove('hidden')
  const w = bar.offsetWidth
  bar.style.left = Math.max(8, Math.min(stage.width - w - 8, x - w / 2)) + 'px'
  bar.style.top = Math.max(8, Math.min(stage.height - 52, y)) + 'px'
}
function hideSel() { $('#selbar').classList.add('hidden') }
const cleanText = t => t.replace(/­/g, '').replace(/[ \t]+\n/g, '\n').replace(/(\w)-\n(\w)/g, '$1$2').replace(/\n{3,}/g, '\n\n').trim()

function clearDocSelection() { try { S.view.deselect() } catch {} }

/* ---------------- text extraction ---------------- */
const BLOCK = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'PRE', 'TR', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'FIGCAPTION', 'DT', 'DD', 'TABLE', 'UL', 'OL', 'ASIDE', 'NAV', 'FIGURE', 'HR', 'BODY', 'MAIN', 'ADDRESS', 'TD', 'TH'])
function nodeText(root) {
  const out = []; let buf = ''
  const flush = tag => {
    const t = buf.replace(/[ \t\r\n ]+/g, ' ').trim(); buf = ''
    if (!t) return
    const h = /^H([1-6])$/.exec(tag || '')
    out.push(h ? '#'.repeat(Math.min(+h[1] + 1, 4)) + ' ' + t : tag === 'LI' ? '- ' + t : t)
  }
  const walk = n => {
    if (n.nodeType === 3) { buf += n.data; return }
    if (n.nodeType === 11) { for (const c of n.childNodes) walk(c); return }
    if (n.nodeType !== 1) return
    const tag = n.localName.toUpperCase()
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'HEAD' || tag === 'TITLE') return
    if (tag === 'BR') { buf += '\n'; return }
    if (tag === 'IMG') { const alt = n.getAttribute('alt'); if (alt?.trim()) buf += ` [image: ${alt.trim()}] `; return }
    const block = BLOCK.has(tag)
    if (block) flush()
    for (const c of n.childNodes) walk(c)
    if (block) flush(tag)
  }
  walk(root)
  flush()
  return out.join('\n\n').replace(/­/g, '')
}
async function sectionText(i) {
  const sec = S.book.sections[i]
  let doc
  if (sec.createDocument) doc = await sec.createDocument()
  else { const url = await sec.load(); doc = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html') }
  return nodeText(doc.body ?? doc.documentElement)
}
async function pdfPageText(n) { // n is 1-based
  const page = await S.book.pdf.getPage(n)
  const tc = await page.getTextContent()
  const lines = []; let line = '', lastY = null, lastH = 10
  for (const it of tc.items) {
    if (!('str' in it)) continue
    const y = it.transform?.[5]
    if (lastY != null && y != null && Math.abs(y - lastY) > 2 && line) { lines.push({ t: line, y: lastY, h: lastH }); line = '' }
    line += it.str
    if (it.hasEOL) { lines.push({ t: line, y: y ?? lastY, h: it.height || lastH }); line = ''; lastY = null; continue }
    if (y != null) lastY = y
    if (it.height) lastH = it.height
  }
  if (line) lines.push({ t: line, y: lastY, h: lastH })
  let txt = '', prev = null
  for (const l of lines) {
    const t = l.t.replace(/\s+/g, ' ').trim(); if (!t) continue
    if (prev) {
      const gap = prev.y != null && l.y != null ? Math.abs(prev.y - l.y) : 0
      const para = gap > Math.min(prev.h, l.h) * 1.5
      if (para) txt += '\n\n'
      else if (/[A-Za-z]-$/.test(txt)) txt = txt.slice(0, -1)
      else txt += ' '
    }
    txt += t; prev = l
  }
  return txt.trim()
}
function parseRanges(s, max) {
  const set = new Set()
  for (const part of s.split(/[,;\s]+/).filter(Boolean)) {
    const m = /^(\d+)(?:\s*[-–]\s*(\d+|end))?$/i.exec(part)
    if (!m) return null
    let a = +m[1], b = m[2] ? (/end/i.test(m[2]) ? max : +m[2]) : a
    if (a > b) [a, b] = [b, a]
    for (let i = Math.max(1, a); i <= Math.min(max, b); i++) set.add(i)
  }
  return [...set].sort((x, y) => x - y)
}
const runs = nums => nums.reduce((r, n) => { const l = r.at(-1); if (l && n === l[1] + 1) l[1] = n; else r.push([n, n]); return r }, [])

/* ---------------- clips ---------------- */
let uid = Date.now() * 10 + Math.floor(Math.random() * 10)
function addClip(c) {
  S.clips.push({ id: ++uid, on: true, note: '', book: S.meta.title, author: S.meta.author, bookId: S.bookId, t: Date.now(), ...c })
  saveClips(); renderClips()
}
function saveClips(touched) {
  if (touched) touched.t = Date.now()
  if (!store.set('rx.clips', S.clips)) toast('Extracts are too large to remember after closing — copy them before you leave.')
  store.set('rx.gone', S.gone); Sync.later(3000)
}
const dropClip = c => { S.gone[c.id] = Date.now(); S.clips = S.clips.filter(x => x !== c) }
const fmtNum = n => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n)
function renderClips() {
  const box = $('#clips')
  $('#empty').classList.toggle('hidden', S.clips.length > 0)
  $('#clipCount').textContent = S.clips.length || ''
  box.innerHTML = S.clips.map((c, i) => `<div class="clip" data-i="${i}">
    <input type="checkbox" ${c.on ? 'checked' : ''} aria-label="Include in copy">
    <div class="src">${esc(c.book)}${c.where ? ` — ${c.cfi != null || c.goto != null ? `<a href="#" data-go>${esc(c.where)}</a>` : esc(c.where)}` : ''}</div>
    <button class="del" aria-label="Remove extract"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <div class="txt" title="Click to expand"></div>
    <div class="meta"><span>${fmtNum(c.text.split(/\s+/).length)} words</span>·<button data-note>${c.note ? 'Edit note' : 'Add note'}</button>·<button data-copy1>Copy</button></div>
    ${c.note || c.noting ? `<textarea placeholder="Your note for Claude about this extract" aria-label="Note">${esc(c.note)}</textarea>` : ''}
  </div>`).join('')
  box.querySelectorAll('.clip').forEach(el => {
    const c = S.clips[+el.dataset.i]
    el.querySelector('.txt').textContent = c.text
    el.querySelector('.txt').onclick = () => el.classList.toggle('open')
    el.querySelector('input').onchange = e => { c.on = e.target.checked; saveClips(c); updatePreview() }
    el.querySelector('.del').onclick = () => { dropClip(c); saveClips(); renderClips() }
    el.querySelector('[data-go]')?.addEventListener('click', async e => {
      e.preventDefault()
      if (c.bookId !== S.bookId) return toast(`Open “${c.book}” to jump to this extract.`)
      if (c.cfi) S.view.goTo(c.cfi); else if (c.goto != null) S.view.goTo(c.goto)
    })
    el.querySelector('[data-note]').onclick = () => { c.noting = true; renderClips(); setTimeout(() => $(`.clip[data-i="${el.dataset.i}"] textarea`)?.focus(), 0) }
    el.querySelector('[data-copy1]').onclick = () => copy(buildOutput([c]), 'Extract copied')
    const ta = el.querySelector('textarea')
    if (ta) ta.oninput = () => { c.note = ta.value; saveClips(c); updatePreview() }
  })
  updatePreview()
}

/* ---------------- output ---------------- */
const attr = s => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
function buildOutput(list) {
  const prompt = S.prompt.trim()
  const groups = []
  for (const c of list) {
    let g = groups.find(g => g.book === c.book && g.author === c.author)
    if (!g) groups.push(g = { book: c.book, author: c.author, items: [] })
    g.items.push(c)
  }
  const src = S.withSrc
  let out = ''
  if (S.fmt === 'xml') {
    let n = 0
    const docs = groups.map(g => {
      const head = src ? `<source title="${attr(g.book)}"${g.author ? ` author="${attr(g.author)}"` : ''}>` : '<source>'
      const body = g.items.map(c => {
        n++
        const open = `<excerpt index="${n}"${src && c.where ? ` location="${attr(c.where)}"` : ''}>`
        return `${open}\n${c.text}\n</excerpt>${c.note?.trim() ? `\n<my_note index="${n}">${c.note.trim()}</my_note>` : ''}`
      }).join('\n\n')
      return `${head}\n${body}\n</source>`
    }).join('\n\n')
    out = prompt ? `<excerpts>\n${docs}\n</excerpts>\n\n${prompt}` : docs
  } else if (S.fmt === 'md') {
    out = groups.map(g => {
      const head = src ? `## ${g.book}${g.author ? ` — ${g.author}` : ''}\n\n` : ''
      return head + g.items.map(c => {
        const q = c.text.split('\n').map(l => '> ' + l).join('\n')
        return `${q}${src && c.where ? `\n\n*${c.where}*` : ''}${c.note?.trim() ? `\n\n**My note:** ${c.note.trim()}` : ''}`
      }).join('\n\n---\n\n')
    }).join('\n\n')
    if (prompt) out = `${prompt}\n\n${out}`
  } else {
    out = groups.map(g => {
      const head = src ? `${g.book}${g.author ? ` by ${g.author}` : ''}\n\n` : ''
      return head + g.items.map(c => `${src && c.where ? `[${c.where}]\n` : ''}${c.text}${c.note?.trim() ? `\n(My note: ${c.note.trim()})` : ''}`).join('\n\n* * *\n\n')
    }).join('\n\n')
    if (prompt) out = `${prompt}\n\n${out}`
  }
  return out
}
function updatePreview() {
  const list = S.clips.filter(c => c.on)
  const out = list.length ? buildOutput(list) : ''
  $('#preview').textContent = out || 'Nothing selected yet.'
  const tok = Math.ceil(out.length / 4)
  const t = $('#tok')
  t.textContent = list.length ? `· ${list.length} extract${list.length > 1 ? 's' : ''} · ~${fmtNum(tok)} tokens${tok > 150000 ? ' — long; consider fewer' : ''}` : ''
  t.classList.toggle('warn', tok > 150000)
  $('#copyAll').textContent = list.length ? `Copy ${list.length} for Claude` : 'Copy for Claude'
}
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg) }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'
    document.body.append(ta); ta.select()
    let ok = false; try { ok = document.execCommand('copy') } catch {}
    ta.remove(); toast(ok ? msg : 'Copy was blocked — open Preview and copy the text from there.')
  }
}
let toastT
function toast(m, ms = 2600) { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), ms) }

/* ---------------- grab: this page / range ---------------- */
async function grabScreen() {
  if (!S.view) return
  if (S.isPDF) {
    const p = (S.loc?.section?.current ?? 0) + 1
    const text = await pdfPageText(p)
    if (!text) return toast('No text on this page — it may be a scanned image.')
    addClip({ text, where: `Page ${p}`, goto: p - 1, kind: 'page' })
    return toast(`Page ${p} added`)
  }
  const range = S.loc?.range
  let text = ''
  try { text = range ? nodeText(range.cloneContents()) : '' } catch {}
  if (!text.trim()) return toast('Nothing to extract on this screen.')
  addClip({ text: cleanText(text), where: locLabel() || `${Math.round((S.loc?.fraction ?? 0) * 100)}% through`, cfi: S.loc?.cfi, kind: 'screen' })
  toast('Screen added to extracts')
}

function sectionLabels() {
  const labels = new Map()
  const walk = items => items?.forEach(it => {
    try {
      const r = S.book.splitTOCHref?.(it.href)
      const id = Array.isArray(r) ? r[0] : null
      const idx = S.book.sections.findIndex(s => s.id === id)
      if (idx > -1 && !labels.has(idx)) labels.set(idx, it.label?.trim())
    } catch {}
    walk(it.subitems)
  })
  walk(S.book.toc)
  return labels
}

async function openRange() {
  if (!S.view) return
  const body = $('#rangeBody'); const info = $('#rangeInfo')
  if (S.isPDF) {
    const total = S.book.sections.length, cur = (S.loc?.section?.current ?? 0) + 1
    $('#rangeTitle').textContent = 'Extract pages'
    body.innerHTML = `<label class="lab" for="rangeIn">Pages (of ${total}) — e.g. 12-15, 20, 31-end</label>
      <input id="rangeIn" inputmode="numeric" autocomplete="off" value="${cur}">
      <div class="row"><button type="button" class="btn sm" data-r="${cur}">This page</button><button type="button" class="btn sm" data-r="${cur}-${Math.min(total, cur + 4)}">Next 5</button><button type="button" class="btn sm" data-r="1-end">Whole document</button></div>
      <label class="chk"><input type="checkbox" id="splitPages"> One extract per page</label>`
    body.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { $('#rangeIn').value = b.dataset.r; upd() })
    const upd = () => { const r = parseRanges($('#rangeIn').value, total); info.textContent = r ? `${r.length} page${r.length === 1 ? '' : 's'}` : 'Use numbers like 3-7, 10' ; $('#rangeGo').disabled = !r?.length }
    $('#rangeIn').oninput = upd; upd()
  } else {
    $('#rangeTitle').textContent = 'Extract chapters'
    const labels = sectionLabels()
    const cur = S.loc?.section?.current ?? -1
    const secs = S.book.sections.map((s, i) => ({ i, s })).filter(({ s }) => s.linear !== 'no')
    let n = 0
    body.innerHTML = `<div class="row"><button type="button" class="btn sm" id="pickCur">Current chapter</button><button type="button" class="btn sm" id="pickNone">Clear</button></div>
      <div class="chaps">${secs.map(({ i, s }) => `<label><input type="checkbox" value="${i}" ${i === cur ? 'checked' : ''}><span>${esc(labels.get(i) || `Section ${++n}`)}${i === cur ? ' <span class="cur">You are here</span>' : ''}</span><span class="sz">~${fmtNum(Math.max(1, Math.round((s.size || 0) / 7)))} words</span></label>`).join('')}</div>`
    const boxes = [...body.querySelectorAll('.chaps input')]
    const upd = () => { const k = boxes.filter(b => b.checked).length; info.textContent = `${k} selected`; $('#rangeGo').disabled = !k }
    boxes.forEach(b => b.onchange = upd)
    $('#pickCur').onclick = () => { boxes.forEach(b => b.checked = +b.value === cur); upd() }
    $('#pickNone').onclick = () => { boxes.forEach(b => b.checked = false); upd() }
    upd()
    setTimeout(() => body.querySelector('.chaps input:checked')?.scrollIntoView({ block: 'center' }), 0)
  }
  $('#rangeDlg').showModal()
}

async function runRange() {
  const go = $('#rangeGo'); go.disabled = true
  try {
    if (S.isPDF) {
      const total = S.book.sections.length
      const pages = parseRanges($('#rangeIn').value, total) ?? []
      const split = $('#splitPages').checked
      const texts = new Map()
      for (const [k, p] of pages.entries()) { go.textContent = `Reading ${k + 1}/${pages.length}…`; texts.set(p, await pdfPageText(p)) }
      const groups = split ? pages.map(p => [p, p]) : runs(pages)
      let empty = 0
      for (const [a, b] of groups) {
        const parts = []
        for (let p = a; p <= b; p++) { const t = texts.get(p); if (t) parts.push(a === b ? t : `[Page ${p}]\n${t}`); else empty++ }
        if (parts.length) addClip({ text: parts.join('\n\n'), where: a === b ? `Page ${a}` : `Pages ${a}–${b}`, goto: a - 1, kind: 'pages' })
      }
      toast(empty === pages.length ? 'No text found — these pages may be scanned images.' : `Added ${pages.length} page${pages.length > 1 ? 's' : ''}${empty ? ` (${empty} had no text)` : ''}`)
    } else {
      const labels = sectionLabels()
      const picked = [...document.querySelectorAll('.chaps input:checked')].map(b => +b.value)
      for (const [k, i] of picked.entries()) {
        go.textContent = `Reading ${k + 1}/${picked.length}…`
        const text = cleanText(await sectionText(i))
        if (text) addClip({ text, where: labels.get(i) || `Section ${i + 1}`, goto: i, kind: 'chapter' })
      }
      toast(`Added ${picked.length} chapter${picked.length > 1 ? 's' : ''}`)
    }
  } catch (e) { console.error(e); toast('Extraction failed: ' + (e.message || e)) }
  go.textContent = 'Extract'; go.disabled = false
  $('#rangeDlg').close()
  toggleRight(true)
}

/* ---------------- search ---------------- */
let searchToken = 0
async function search(q) {
  const tok = ++searchToken
  const box = $('#results')
  box.innerHTML = '<p class="note">Searching…</p>'
  const found = []
  const render = done => {
    if (tok !== searchToken) return
    box.innerHTML = (found.length ? '' : `<p class="note">${done ? 'No matches.' : 'Searching…'}</p>`) +
      found.slice(0, 300).map((r, i) => `<button data-i="${i}"><span class="loc">${esc(r.label)}</span>${esc(r.pre)}<mark>${esc(r.match)}</mark>${esc(r.post)}</button>`).join('') +
      (found.length > 300 ? `<p class="note">Showing the first 300 of ${found.length} matches.</p>` : done && found.length ? `<p class="note">${found.length} match${found.length > 1 ? 'es' : ''}</p>` : '')
    box.querySelectorAll('button').forEach(b => b.onclick = () => { const r = found[+b.dataset.i]; S.view.goTo(r.target); if (matchMedia('(max-width:900px)').matches) toggleLeft(false) })
  }
  if (S.isPDF) {
    const ql = q.toLowerCase(), n = S.book.sections.length
    for (let p = 1; p <= n; p++) {
      if (tok !== searchToken) return
      const t = await pdfPageText(p); const tl = t.toLowerCase()
      let at = tl.indexOf(ql), k = 0
      while (at > -1 && k++ < 20) { found.push({ label: `Page ${p}`, pre: '…' + t.slice(Math.max(0, at - 50), at), match: t.slice(at, at + q.length), post: t.slice(at + q.length, at + q.length + 60) + '…', target: p - 1 }); at = tl.indexOf(ql, at + 1) }
      if (p % 10 === 0) render(false)
    }
    return render(true)
  }
  try {
    for await (const r of S.view.search({ query: q })) {
      if (tok !== searchToken) return
      if (r === 'done') break
      if (r.subitems) { for (const s of r.subitems) found.push({ label: r.label || '', pre: s.excerpt?.pre ?? '', match: s.excerpt?.match ?? q, post: s.excerpt?.post ?? '', target: s.cfi }); render(false) }
    }
  } catch (e) { console.error(e) }
  render(true)
}

/* ---------------- panels ---------------- */
function toggleLeft(on) {
  on ??= $('#left').classList.contains('hidden')
  $('#left').classList.toggle('hidden', !on); $('#tocBtn').setAttribute('aria-pressed', on)
  if (on && matchMedia('(max-width:1100px)').matches) toggleRight(false)
}
function toggleRight(on) {
  on ??= $('#right').classList.contains('hidden')
  $('#right').classList.toggle('hidden', !on); $('#clipBtn').setAttribute('aria-pressed', on)
  if (on && matchMedia('(max-width:900px)').matches) toggleLeft(false)
  store.set('rx.right', on)
}
function onKey(e) {
  if (!S.view || e.target?.closest?.('input,textarea,select,dialog')) return
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault?.(); S.view.goLeft() }
  else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault?.(); S.view.goRight() }
  else if ((e.key === 'a' || e.key === 'A') && !e.metaKey && !e.ctrlKey && !$('#selbar').classList.contains('hidden')) $('#selClip').click()
}

/* ---------------- GitHub library ---------------- */
const GH = {
  cfg: store.get('rx.gh', null),
  on() { return !IN_CLAUDE && !!this.cfg?.token && !!this.cfg?.repo },
  async api(path, { method = 'GET', body, accept = 'application/vnd.github+json', raw = false } = {}) {
    const r = await fetch('https://api.github.com' + path, {
      method, body: body ? JSON.stringify(body) : undefined, cache: 'no-store',
      headers: { Authorization: `Bearer ${this.cfg.token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    })
    if (!r.ok) { const j = await r.json().catch(() => ({})); const e = new Error(j.message || r.statusText); e.status = r.status; throw e }
    return raw ? r : r.status === 204 ? null : r.json()
  },
}
let ghQueue = Promise.resolve()
const ghSerial = fn => (ghQueue = ghQueue.then(fn, fn))
const R = () => GH.cfg.repo
const b64utf8 = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(o) }
const unb64utf8 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)))
const fileB64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(f) })
const fmtSize = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'
const ghErr = e => e?.status === 401 ? 'GitHub rejected the token — it may have expired. Reconnect in Library settings.'
  : e?.status === 404 ? 'GitHub can\'t find that repository with this token.' : e?.status === 403 ? 'GitHub refused — check the token can read and write Contents.' : `GitHub: ${e?.message || e}`

async function commitFiles(files, message) { // files: [{path, sha}] blobs already created, or {path, sha:null} to delete
  const repo = await GH.api(`/repos/${R()}`)
  const br = repo.default_branch
  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = await GH.api(`/repos/${R()}/git/ref/heads/${encodeURIComponent(br)}`)
    const head = await GH.api(`/repos/${R()}/git/commits/${ref.object.sha}`)
    const tree = await GH.api(`/repos/${R()}/git/trees`, { method: 'POST', body: { base_tree: head.tree.sha, tree: files.map(f => ({ path: f.path, mode: '100644', type: 'blob', sha: f.sha })) } })
    const c = await GH.api(`/repos/${R()}/git/commits`, { method: 'POST', body: { message, tree: tree.sha, parents: [ref.object.sha] } })
    try { await GH.api(`/repos/${R()}/git/refs/heads/${encodeURIComponent(br)}`, { method: 'PATCH', body: { sha: c.sha } }); return c }
    catch (e) { if (e.status !== 422 || attempt === 2) throw e }
  }
}

async function libList() {
  try {
    const items = await GH.api(`/repos/${R()}/contents/books`)
    S.lib = (Array.isArray(items) ? items : []).filter(i => i.type === 'file' && !i.name.startsWith('.'))
      .map(i => ({ name: i.name, path: i.path, sha: i.sha, size: i.size }))
  } catch (e) { if (e.status === 404) S.lib = []; else throw e }
  store.set('rx.liblist', S.lib)
  return S.lib
}

const safeName = n => n.replace(/[\\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, ' ').trim() || 'book'
async function libUpload(files, { quiet = false, meta } = {}) {
  if (!GH.on()) return
  let done = 0
  for (const f of files) {
    if (f.size > 95e6) { toast(`“${f.name}” is over GitHub's 100 MB limit, so it stays on this device only.`); continue }
    const name = safeName(f.name)
    if (S.lib.some(b => b.name === name && b.size === f.size)) continue
    try {
      if (!quiet) toast(`Saving “${name}” to your library…`, 60000)
      const blob = await GH.api(`/repos/${R()}/git/blobs`, { method: 'POST', body: { content: await fileB64(f), encoding: 'base64' } })
      let path = `books/${name}`
      if (S.lib.some(b => b.path === path)) path = `books/${name.replace(/(\.[^.]+)?$/, ` (${new Date().toISOString().slice(0, 10)})$1`)}`
      await ghSerial(() => commitFiles([{ path, sha: blob.sha }], `Add ${name}`))
      S.lib.push({ name: path.split('/').pop(), path, sha: blob.sha, size: f.size })
      try { await idb.cachePut({ sha: blob.sha, blob: f, name: f.name, type: f.type, used: Date.now() }) } catch {}
      if (meta && files.length === 1) { S.libMeta[path] = meta; store.set('rx.libmeta', S.libMeta); if (S.bookId === meta.bookId) S.libPath = path; Sync.later(1500) }
      done++
    } catch (e) { console.error(e); toast(ghErr(e)); return }
  }
  if (done) toast(done === 1 ? 'Saved to your library' : `Saved ${done} books to your library`)
  store.set('rx.liblist', S.lib); renderLibrary(false)
}

async function libOpen(b) {
  let rec = null
  try { rec = await idb.cacheGet(b.sha) } catch {}
  if (!rec) {
    $('#busy').classList.remove('hidden'); $('#welcome').classList.add('hidden')
    $('#busy').textContent = `Downloading ${b.name}…`
    try {
      const r = await GH.api(`/repos/${R()}/git/blobs/${b.sha}`, { accept: 'application/vnd.github.raw+json', raw: true })
      const total = +r.headers.get('content-length') || b.size
      const reader = r.body.getReader(); const parts = []; let got = 0
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; $('#busy').textContent = `Downloading ${b.name}… ${Math.min(99, Math.round(got / total * 100))}%` }
      rec = { sha: b.sha, blob: new Blob(parts), name: b.name, type: '', used: Date.now() }
      try {
        await idb.cachePut(rec)
        const all = (await idb.cacheAll()) ?? []
        for (const old of all.sort((x, y) => y.used - x.used).slice(15)) await idb.cacheDel(old.sha)
      } catch {}
    } catch (e) { console.error(e); $('#busy').classList.add('hidden'); $('#welcome').classList.remove('hidden'); return toast(ghErr(e)) }
  } else { try { rec.used = Date.now(); await idb.cachePut(rec) } catch {} }
  openFile(new File([rec.blob], b.name, { type: rec.type }), { path: b.path, noSave: true })
}

async function libDelete(b) {
  try {
    await ghSerial(() => commitFiles([{ path: b.path, sha: null }], `Remove ${b.name}`))
    S.lib = S.lib.filter(x => x.path !== b.path); delete S.libMeta[b.path]; store.set('rx.libmeta', S.libMeta); store.set('rx.liblist', S.lib)
    try { await idb.cacheDel(b.sha) } catch {}
    toast('Removed from your library'); Sync.later(1500); renderLibrary(false)
  } catch (e) { toast(ghErr(e)) }
}

/* sync of reading positions, extracts and library titles through reader/state.json */
const Sync = {
  t: null, sha: null, busy: false,
  later(ms) { if (!GH.on()) return; clearTimeout(this.t); this.t = setTimeout(() => this.push().catch(e => console.warn('sync', e)), ms) },
  merge(remote) {
    if (!remote) return false
    let changed = false
    for (const [k, v] of Object.entries(remote.pos ?? {})) if (!S.pos[k] || v.t > S.pos[k].t) { S.pos[k] = v; changed = true }
    for (const [k, v] of Object.entries(remote.gone ?? {})) if (!S.gone[k]) { S.gone[k] = v; changed = true }
    const byId = new Map(S.clips.map(c => [String(c.id), c]))
    for (const c of remote.clips ?? []) { const mine = byId.get(String(c.id)); if (!mine || (c.t ?? 0) > (mine.t ?? 0)) { byId.set(String(c.id), c); changed = true } }
    const before = S.clips.length
    S.clips = [...byId.values()].filter(c => !S.gone[c.id]).sort((a, b) => a.id - b.id)
    if (S.clips.length !== before) changed = true
    for (const [k, v] of Object.entries(remote.meta ?? {})) if (!S.libMeta[k]) { S.libMeta[k] = v; changed = true }
    if (changed) { store.set('rx.pos', S.pos); store.set('rx.gone', S.gone); store.set('rx.clips', S.clips); store.set('rx.libmeta', S.libMeta); renderClips() }
    return changed
  },
  async pull() {
    if (!GH.on()) return
    try {
      const dir = await GH.api(`/repos/${R()}/contents/reader`)
      const f = Array.isArray(dir) && dir.find(x => x.name === 'state.json')
      if (!f) { this.sha = null; return }
      if (f.sha === this.sha) return
      const r = await GH.api(`/repos/${R()}/git/blobs/${f.sha}`, { accept: 'application/vnd.github.raw+json', raw: true })
      this.merge(JSON.parse(await r.text()))
      this.sha = f.sha
    } catch (e) { if (e.status !== 404) throw e; this.sha = null }
  },
  async push() {
    if (!GH.on()) return
    return ghSerial(async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        await this.pull()
        const cutoff = Date.now() - 90 * 864e5
        const gone = Object.fromEntries(Object.entries(S.gone).filter(([, t]) => t > cutoff))
        const body = { message: 'Update reading state', content: b64utf8(JSON.stringify({ v: 1, pos: S.pos, clips: S.clips, gone, meta: S.libMeta })), ...(this.sha ? { sha: this.sha } : {}) }
        try { const r = await GH.api(`/repos/${R()}/contents/reader/state.json`, { method: 'PUT', body }); this.sha = r.content.sha; return }
        catch (e) { if (![409, 422].includes(e.status) || attempt === 2) throw e }
      }
    })
  },
}

let libQuery = '', libArm = null
async function renderLibrary(refresh = true) {
  const box = $('#libBox'); if (!box) return
  if (IN_CLAUDE) return box.classList.add('hidden')
  $('#welcome').classList.toggle('connected', GH.on())
  const dt = $('#dropTxt'); if (dt) dt.textContent = GH.on()
    ? (store.get('rx.autosave', true) ? 'Drop ebooks anywhere on this page, or choose them. One book opens here; several are added straight to your private library.' : 'Drop ebooks anywhere on this page, or choose them. Several at once go into your library; use Add books to save a single one.')
    : 'Drop ebooks anywhere on this page, or choose them. One book opens here; pick several to add them all to Recent books. Nothing is uploaded.'
  box.classList.remove('hidden')
  if (!GH.on()) {
    box.innerHTML = `<div class="libcta"><div><h2>Keep your books in one place</h2><p>Connect a private GitHub repository and every book you open is saved there. Then open any of them on your phone or laptop, and your place and extracts follow you.</p></div><button class="btn" id="libConnect">Set up library</button></div>`
    $('#libConnect').onclick = openGhDlg
    return
  }
  if (!S.lib.length) S.lib = store.get('rx.liblist', [])
  const q = libQuery.toLowerCase()
  const covers = store.get('rx.covers', {})
  const last = b => S.pos[S.libMeta[b.path]?.bookId]?.t ?? 0
  const items = S.lib.map(b => ({ ...b, m: S.libMeta[b.path] ?? {} }))
    .filter(b => !q || `${b.name} ${b.m.title ?? ''} ${b.m.author ?? ''}`.toLowerCase().includes(q))
    .sort((a, b) => last(b) - last(a) || (a.m.title || a.name).localeCompare(b.m.title || b.name))
  box.innerHTML = `<div class="libhead"><h2>Your library <span class="muted">${S.lib.length} book${S.lib.length === 1 ? '' : 's'}</span></h2>
    <div class="row"><input id="libq" type="search" placeholder="Search your library" aria-label="Search your library" value="${esc(libQuery)}">
    <button class="btn sm" id="libAdd">Add books</button><button class="btn sm" id="libSync" title="Refresh from GitHub">Refresh</button><button class="ico" id="libSet" aria-label="Library settings"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg></button></div></div>
    <div id="libList">${items.length ? items.map(b => {
      const ext = b.name.split('.').pop().toUpperCase(), cv = covers[b.path]
      const p = S.pos[b.m.bookId]
      return `<div class="rb"><button data-lib="${esc(b.path)}" style="display:grid;gap:6px;text-align:left">
        <div class="cov ${cv ? '' : 'f-' + esc(ext.toLowerCase())}" style="${cv ? `background-image:url('${esc(cv)}')` : ''}">${cv ? '' : `<span>${esc(b.m.title || b.name.replace(/\.[^.]+$/, ''))}</span><em>${esc(ext)}</em>`}</div>
        <span class="t">${esc(b.m.title || b.name.replace(/\.[^.]+$/, ''))}</span><span class="a">${esc(b.m.author || fmtSize(b.size))}${p ? ' · read ' + esc(ago(p.t)) : ''}</span></button>
        <button class="rbx" data-libdel="${esc(b.path)}" aria-label="Delete from library">${libArm === b.path ? 'Delete?' : '×'}</button></div>`
    }).join('') : `<p class="muted" style="grid-column:1/-1;margin:0">${q ? 'No books match.' : 'No books yet. Open or add one and it is saved here.'}</p>`}</div>`
  const qi = $('#libq'); qi.oninput = () => { libQuery = qi.value; renderLibrary(false); const n = $('#libq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length) }
  $('#libAdd').onclick = () => $('#libFile').click()
  $('#libSync').onclick = () => renderLibrary(true)
  $('#libSet').onclick = openGhDlg
  box.querySelectorAll('[data-lib]').forEach(el => el.onclick = () => libOpen(S.lib.find(b => b.path === el.dataset.lib)))
  box.querySelectorAll('[data-libdel]').forEach(el => el.onclick = () => {
    const b = S.lib.find(x => x.path === el.dataset.libdel)
    if (libArm === b.path) { libArm = null; libDelete(b) } else { libArm = b.path; renderLibrary(false); setTimeout(() => { if (libArm === b.path) { libArm = null; renderLibrary(false) } }, 4000) }
  })
  if (refresh) {
    try { await Promise.all([libList(), Sync.pull()]); renderLibrary(false) }
    catch (e) { toast(ghErr(e)) }
  }
}
function ago(t) {
  const m = (Date.now() - t) / 6e4
  return m < 2 ? 'just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
}

function openGhDlg() {
  const c = GH.cfg ?? {}
  $('#ghRepo').value = c.repo ?? ''
  $('#ghToken').value = c.token ?? ''
  $('#ghAuto').checked = store.get('rx.autosave', true)
  $('#ghMsg').textContent = ''
  $('#ghOff').classList.toggle('hidden', !GH.on())
  $('#ghDlg').showModal()
}
async function ghConnect() {
  const repo = $('#ghRepo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$|\/$/g, '')
  const token = $('#ghToken').value.trim()
  const msg = $('#ghMsg')
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return msg.textContent = 'Repository should look like username/books.'
  if (!token) return msg.textContent = 'Paste the token from GitHub.'
  msg.textContent = 'Checking…'
  const prev = GH.cfg; GH.cfg = { repo, token }
  try {
    const r = await GH.api(`/repos/${repo}`)
    if (!r.private) msg.textContent = 'Connected — but note this repository is public, so anyone could download your books.'
    if (!r.permissions?.push && r.permissions) throw Object.assign(new Error('no write'), { status: 403 })
    store.set('rx.gh', GH.cfg); store.set('rx.autosave', $('#ghAuto').checked)
    if (r.private) $('#ghDlg').close(); else setTimeout(() => $('#ghDlg').close(), 2500)
    toast('Library connected')
    await renderLibrary(true)
    Sync.later(500)
  } catch (e) { GH.cfg = prev; msg.textContent = ghErr(e) }
}

/* ---------------- wire up ---------------- */
{
  renderWelcome()
  $('#preset').innerHTML = PRESETS.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')
  $('#preset').value = S.preset
  $('#prompt').value = S.prompt
  $('#preset').onchange = e => { S.preset = e.target.value; S.prompt = PRESETS.find(p => p[0] === S.preset)[2]; $('#prompt').value = S.prompt; store.set('rx.preset', S.preset); store.set('rx.prompt', S.prompt); updatePreview() }
  $('#prompt').oninput = e => { S.prompt = e.target.value; store.set('rx.prompt', S.prompt); updatePreview() }
  document.querySelectorAll('[data-fmt]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.fmt === S.fmt); b.onclick = () => { S.fmt = b.dataset.fmt; store.set('rx.fmt', S.fmt); document.querySelectorAll('[data-fmt]').forEach(x => x.setAttribute('aria-pressed', x === b)); updatePreview() } })
  $('#withSrc').checked = S.withSrc
  $('#withSrc').onchange = e => { S.withSrc = e.target.checked; store.set('rx.src', S.withSrc); updatePreview() }
  $('#copyAll').onclick = () => { const l = S.clips.filter(c => c.on); if (!l.length) return toast('Add or tick some extracts first.'); copy(buildOutput(l), `Copied ${l.length} extract${l.length > 1 ? 's' : ''} — paste into Claude`) }
  let clearArm = 0
  $('#clearAll').onclick = () => {
    if (!S.clips.length) return
    if (Date.now() - clearArm > 3000) { clearArm = Date.now(); $('#clearAll').textContent = 'Sure?'; setTimeout(() => $('#clearAll').textContent = 'Clear', 3000); return }
    for (const c of [...S.clips]) dropClip(c)
    saveClips(); renderClips(); $('#clearAll').textContent = 'Clear'
  }
  $('#dlAll').onclick = async () => {
    const l = S.clips.filter(c => c.on); if (!l.length) return toast('Add or tick some extracts first.')
    const fmt = S.fmt; S.fmt = 'md'; const md = buildOutput(l); S.fmt = fmt
    const name = (l[0].book || 'extracts').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 60) + ' extracts.md'
    const blob = new Blob([md], { type: 'text/markdown' })
    if (S.downloads) { try { await S.downloads.save({ filename: name, data: blob }) } catch (e) { if (e?.code !== 'declined') toast('Download didn\'t go through.') } return }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }

  $('#openBtn').onclick = () => $('#file').click()
  $('#libFile').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) libUpload(fs) }
  $('#ghForm').onsubmit = e => { if (e.submitter?.value === 'go') { e.preventDefault(); ghConnect() } }
  $('#ghOff').onclick = () => { GH.cfg = null; store.set('rx.gh', null); $('#ghDlg').close(); S.lib = []; renderLibrary(); renderRecent(); toast('Library disconnected on this device') }
  const showHome = () => { $('#welcome').classList.remove('hidden'); $('#backRow').classList.toggle('hidden', !S.view); hideSel(); renderLibrary(true); renderRecent() }
  $('#homeBtn').onclick = () => {
    const w = $('#welcome'), showing = !w.classList.contains('hidden')
    if (showing && S.view) { w.classList.add('hidden'); return }
    showHome()
  }

  // Back button / back gesture: reading a book is one step in the browser's history, so Back
  // returns to the home screen (your shelf) instead of leaving the app. Forward goes back to the book.
  const syncHistory = () => {
    const reading = $('#welcome').classList.contains('hidden')
    if (reading && history.state?.rx !== 'book') history.pushState({ rx: 'book' }, '')
    else if (!reading && history.state?.rx === 'book') history.back()
  }
  new MutationObserver(syncHistory).observe($('#welcome'), { attributes: true, attributeFilter: ['class'] })
  addEventListener('popstate', e => {
    const reading = $('#welcome').classList.contains('hidden')
    if (e.state?.rx === 'book') { if (!S.view) history.back(); else if (!reading) $('#welcome').classList.add('hidden') }
    else if (reading) { document.querySelector('dialog[open]')?.close(); showHome() }
  })
  $('#welcome').addEventListener('click', e => { if (e.target.id === 'backBtn') $('#welcome').classList.add('hidden') })
  addEventListener('visibilitychange', () => {
    if (!GH.on()) return
    if (document.visibilityState === 'hidden') { clearTimeout(Sync.t); Sync.push().catch(() => {}) }
    else Sync.pull().catch(() => {})
  })
  if (GH.on()) Sync.pull().catch(() => {})
  $('#file').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; addFiles(fs) }
  $('#tocBtn').onclick = () => toggleLeft()
  $('#clipBtn').onclick = () => toggleRight()
  $('#closeRight').onclick = () => toggleRight(false)
  $('#setBtn').onclick = e => { e.stopPropagation(); const on = $('#settings').classList.toggle('hidden'); $('#setBtn').setAttribute('aria-pressed', !on) }
  document.addEventListener('click', e => { if (!e.target.closest('#settings,#setBtn')) { $('#settings').classList.add('hidden'); $('#setBtn').setAttribute('aria-pressed', false) } })
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b))
    $('#toc').classList.toggle('hidden', b.dataset.tab !== 'toc'); $('#searchPane').classList.toggle('hidden', b.dataset.tab !== 'search')
    if (b.dataset.tab === 'search') $('#q').focus()
  })
  $('#searchForm').onsubmit = e => { e.preventDefault(); const q = $('#q').value.trim(); if (q && S.view) search(q) }

  document.querySelectorAll('.themes button').forEach(b => b.onclick = () => { S.theme = b.dataset.th; store.set('rx.theme', S.theme); applyDisplay() })
  $('#fs').oninput = e => { S.fs = +e.target.value; store.set('rx.fs', S.fs); applyDisplay() }
  $('#lh').oninput = e => { S.lh = +e.target.value; store.set('rx.lh', S.lh); applyDisplay() }
  document.querySelectorAll('#flowSeg button').forEach(b => b.onclick = () => { S.flow = b.dataset.flow; store.set('rx.flow', S.flow); applyDisplay() })
  document.querySelectorAll('#zoomSeg button').forEach(b => b.onclick = () => { S.zoom = b.dataset.zoom; store.set('rx.zoom', S.zoom); applyDisplay() })

  $('#prev').onclick = () => S.view?.goLeft()
  $('#next').onclick = () => S.view?.goRight()
  $('#slider').oninput = e => S.view?.goToFraction(parseFloat(e.target.value))
  document.addEventListener('keydown', onKey)

  $('#selClip').onclick = () => { if (!S.sel) return; addClip({ text: S.sel.text, where: S.sel.where, cfi: S.sel.cfi, goto: S.sel.index, kind: 'quote' }); hideSel(); clearDocSelection(); toast('Added to extracts') }
  const share = async text => { try { await navigator.share({ text }) } catch (e) { if (e?.name !== 'AbortError') copy(text, 'Copied — paste into Claude') } }
  if (CAN_SHARE) {
    $('#shareAll').classList.remove('hidden'); $('#selShare').classList.remove('hidden')
    $('#shareAll').onclick = () => { const l = S.clips.filter(c => c.on); if (!l.length) return toast('Add or tick some extracts first.'); share(buildOutput(l)) }
    $('#selShare').onclick = () => { if (!S.sel) return; share(buildOutput([{ text: S.sel.text, where: S.sel.where, book: S.meta.title, author: S.meta.author }])); hideSel() }
  }
  $('#selCopy').onclick = () => { if (!S.sel) return; copy(buildOutput([{ text: S.sel.text, where: S.sel.where, book: S.meta.title, author: S.meta.author }]), 'Copied — paste into Claude'); hideSel() }

  $('#grabScreen').onclick = grabScreen
  $('#grabRange').onclick = openRange
  $('#rangeForm').onsubmit = e => { if (e.submitter?.value === 'go') { e.preventDefault(); runRange() } }

  // drag and drop anywhere
  let dragN = 0
  addEventListener('dragenter', e => { e.preventDefault(); dragN++; $('#drop')?.classList.add('over') })
  addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('#drop')?.classList.remove('over') } })
  addEventListener('dragover', e => e.preventDefault())
  addEventListener('drop', e => { e.preventDefault(); dragN = 0; $('#drop')?.classList.remove('over'); addFiles(e.dataTransfer?.files) })

  if (store.get('rx.right', false) || S.clips.length) toggleRight(!matchMedia('(max-width:1100px)').matches)
  renderClips()

  // installed app: files opened with it from the desktop, and the install prompt
  if ('launchQueue' in window) launchQueue.setConsumer(async p => { const fs = await Promise.all((p.files ?? []).map(h => h.getFile())); addFiles(fs) })
  let installEvt
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#installRow').classList.remove('hidden'); $('#installBtn').textContent = 'Install as an app'; $('#installBtn').onclick = async () => { installEvt.prompt(); await installEvt.userChoice; $('#installRow').classList.add('hidden') } })
  if (!IN_CLAUDE && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {})

  // optional platform features
  const use = name => window.claude?.use ? window.claude.use(name).catch(() => null) : Promise.resolve(null)
  if (IN_CLAUDE) use('downloads').then(d => { S.downloads = d; $('#dlAll').classList.toggle('hidden', !d) })
  else $('#dlAll').classList.remove('hidden')
  use('desktop').then(async d => {
    try {
      const st = await d?.install?.state()
      if (st === 'available') { $('#installRow').classList.remove('hidden'); $('#installBtn').onclick = () => d.install.request() }
    } catch {}
  })
}
