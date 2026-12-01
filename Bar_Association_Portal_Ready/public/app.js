const $ = (selector, parent = document) => parent.querySelector(selector);
const main = $('#main');
const dialog = $('#dialog');
const dialogBody = $('#dialog-body');
const state = { public: null, user: null, dashboard: null, routeVersion: 0 };

const glyph = {
  scale: '<path d="M12 3v17m-5 1h10M4 7h16M6 7l-4 8h8L6 7zm12 0-4 8h8l-4-8zM2 15c.4 2 2 3 4 3s3.6-1 4-3m4 0c.4 2 2 3 4 3s3.6-1 4-3"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3m-4 4v2"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4.2 4.2"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  flag: '<path d="M4 21V4m0 1c5-3 10 3 16 0v10c-6 3-11-3-16 0"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
  document: '<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h6"/>',
  user: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>',
  users: '<circle cx="10" cy="8" r="3"/><path d="M4 20v-1a6 6 0 0 1 12 0v1m0-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v5m8-5v5M3 10h18m-13 5h2m4 0h2"/>',
  message: '<path d="M4 4h16v12H9l-5 4zM8 8h8m-8 4h5"/>',
  shield: '<path d="M12 3c3 2 6 3 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6c2 0 5-1 8-3zM9 12l2 2 4-5"/>',
  building: '<path d="m3 8 9-5 9 5H3zm1 13h16M6 10v8m4-8v8m4-8v8m4-8v8"/>',
  map: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  print: '<path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zm11-2h1"/>',
  report: '<path d="M4 4v16h16M8 15v2m4-6v6m4-10v10"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m3 17 5-4 4 3 4-6 5 7"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16m-11-14v4m6 2v4m-7 2v4"/>'
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyph[name] || glyph.document}</svg>`;
const escape = (value = '') => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain = (value) => `<div class="article-body">${escape(value)}</div>`;
const route = (path) => `#/${path}`;
const href = (value) => /^https:\/\//i.test(value || '') ? escape(value) : '';
const action = (label, path, theme = 'primary', mark = '') => `<a class="button ${theme}" href="${route(path)}">${mark ? icon(mark) : ''}${escape(label)}</a>`;
const link = (label, path) => `<a class="text-link" href="${route(path)}">${escape(label)}</a>`;
const titleCase = (value = '') => String(value).replace(/(^| )\w/g, (s) => s.toUpperCase());
const badge = (value = '') => `<span class="status ${String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-')}">${escape(titleCase(value))}</span>`;
const empty = (message) => `<p class="empty">${escape(message)}</p>`;
const humanDate = (value) => {
  if (!value) return '—';
  const d = new Date(value.length === 10 ? `${value}T12:00:00Z` : value);
  return Number.isNaN(+d) ? '—' : new Intl.DateTimeFormat('en-IN', {day:'2-digit',month:'short',year:'numeric', timeZone:'Asia/Kolkata'}).format(d);
};
const params = (obj) => new URLSearchParams(obj).toString();

async function api(path, options = {}) {
  const { data, ...rest } = options;
  const headers = new Headers(rest.headers);
  if (data && !(data instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(`/api/${path}`, {
    ...rest, headers, credentials: 'same-origin',
    body: data instanceof FormData ? data : data ? JSON.stringify(data) : undefined
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The request could not be completed. Please try again.');
  return result;
}

function toast(message) {
  $('#toast').textContent = message;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { $('#toast').textContent = ''; }, 4300);
}

function openDialog(title, body) {
  dialogBody.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${escape(title)}</h2>
    <button type="button" class="icon-button" data-close aria-label="Close dialog">${icon('close')}</button></div>${body}`;
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  if (!dialog.open) dialog.showModal();
}

const navigation = [
  ['','Home'], ['about','About Us'], ['office-bearers','Office Bearers'], ['notices','Notices'],
  ['directory','Advocate Directory'], ['events','Events & Gallery'], ['downloads','Downloads'], ['contact','Contact']
];
const publicPages = {
  about: 'About Us', 'office-bearers': 'Office Bearers', committees: 'Committees',
  notices: 'Notices & Circulars', directory: 'Advocate Directory', events: 'Events & Gallery',
  downloads: 'Downloads', contact: 'Contact Us', faq: 'Frequently Asked Questions', policies: 'Website Policies',
  verify: 'Verify a Document', track: 'Track an Application'
};
const serviceItems = [
  ['user','Advocate Registration','Contact the office to get your member user ID.','register'],
  ['grid','Advocate Directory','Find authorized advocate profiles.','directory'],
  ['document','Application Tracking','Check progress with a reference number.','track'],
  ['download','Forms & Downloads','Find applications and office documents.','downloads'],
  ['document','Submit a File','Sign in to send a document to the office.','portal/files'],
  ['shield','Verify a Document','Check a portal-issued document number.','verify']
];
const portalPages = [
  ['','Notices','bell'],['files','My Uploads','document'],['account','My Account','user'],['chat','Message Admin','message'],['payment','Payments','report']
];
const adminPages = [
  ['','Overview','grid'],['accounts','Member Accounts','users'],['chat','Member Messages','message'],['payment-link','Payment Setup','settings'],['applications','Applications','document'],['uploads','Advocate Files','document'],['members','Members','users'],
  ['notices','Notices','bell'],['content','Content & Files','image'],['meetings','Meetings','calendar'],
  ['grievances','Grievances','message'],['appointments','Appointments','clock'],['documents','Issued Documents','shield'],
  ['payments','Payments','report'],['reports','Reports','report'],['settings','Settings','settings'],['audit','Audit Log','lock']
];

const entries = (type) => (state.public?.entries || []).filter((entry) => entry.type === type);
const setting = (key) => state.public?.settings?.[key] || '';
const institutionName = () => setting('name') || 'District Court Bar Association';
const staff = () => (state.user?.role && state.user.role !== 'advocate');
const permissions = (key) => state.user?.permissions?.includes(key) || state.user?.role === 'superadmin';

function brand() {
  const logo = href(setting('logo_url'));
  return `<a href="${route('')}" class="brand"><span class="brand-mark">${logo ? `<img src="${logo}" alt="">` : icon('scale')}</span>
    <span class="brand-copy"><span class="brand-title">${escape(institutionName())}</span><span class="brand-sub">Bar Association &amp; Member Services</span></span></a>`;
}

function renderChrome(page = '', sub = '') {
  const advocate = state.user?.role === 'advocate';
  const activePage = advocate && page === 'portal' && sub ? page + '/' + sub : page;
  const menu = advocate ? [['portal','Notices'],['portal/files','My Uploads']] : navigation;
  const preview = state.public?.preview;
  const portalLabel = staff() ? 'Office Dashboard' : advocate ? 'Advocate Portal' : 'Advocate Login';
  $('#masthead').innerHTML = `<header>
    <div class="topbar"><div class="wrap"><div class="topbar-left">
      <span>${icon('clock')} ${escape(setting('hours') || 'Office hours')}</span>
      ${preview ? '<span class="preview-state">Preview · Sample records</span>' : ''}
    </div><div class="topbar-right">${advocate ? '<button type="button" data-logout>Sign out</button>' : `<a href="${route('contact')}">${icon('mail')} Contact office</a>`}
    <button type="button" data-font aria-label="Toggle larger text">A+</button><button type="button" data-contrast aria-label="Toggle high contrast">Contrast</button></div></div></div>
    <div class="brandbar"><div class="wrap">${brand()}<div class="head-actions">
      <button type="button" class="icon-button" data-search aria-label="Search the website">${icon('search')}</button>
      ${action(portalLabel, staff() ? 'admin' : state.user ? 'portal' : 'login', 'primary', 'lock')}
      <button type="button" class="icon-button mobile-toggle" data-menu aria-label="Toggle navigation" aria-expanded="false" aria-controls="primary-nav">${icon('menu')}</button>
    </div></div></div>
    <nav class="navbar" id="primary-nav" aria-label="Main navigation"><div class="wrap">
      ${menu.map(([url,label]) => `<a href="${route(url)}" ${activePage === url ? 'aria-current="page"' : ''}>${label}</a>`).join('')}
      <a class="mobile-toggle" href="${route(staff() ? 'admin' : state.user ? 'portal' : 'login')}">${portalLabel}</a>
    </div></nav></header>`;
  if (advocate) {
    $('#footer').innerHTML = `<div class="site-footer"><div class="wrap"><div class="foot-bottom">© ${new Date().getFullYear()} ${escape(institutionName())}</div></div></div>`;
    return;
  }
  const footLinks = (pairs) => pairs.map(([label, path]) => `<a href="${route(path)}">${escape(label)}</a>`).join('');
  $('#footer').innerHTML = `<div class="site-footer"><div class="wrap"><div class="foot-grid">
    <div class="foot-brand">${brand()}<p>${escape(setting('footer_text') || 'Information, membership services and office resources for the Bar Association.')}</p></div>
    <div><h3>Association</h3><div class="foot-links">${footLinks([['About us','about'],['Office bearers','office-bearers'],['Committees','committees'],['Events & gallery','events']])}</div></div>
    <div><h3>Resources</h3><div class="foot-links">${footLinks([['Forms & downloads','downloads'],['Verify a document','verify'],['Frequently asked questions','faq'],['Website policies','policies']])}</div></div>
    <div><h3>Office</h3><div class="foot-links">${footLinks([['Contact us','contact'],['Office sign-in','office-login']])}
      ${entries('link').slice(0,4).filter((x) => href(x.url)).map((x) => `<a href="${href(x.url)}" rel="noopener noreferrer">${escape(x.title)}</a>`).join('')}</div></div>
  </div><div class="foot-bottom"><span>© ${new Date().getFullYear()} ${escape(institutionName())}</span>
    <span>${preview ? 'Private preview for evaluation. Use sample information only.' : 'Maintained by the Bar Association office.'}</span></div></div></div>`;
}

function initials(value) {
  return escape(String(value || 'BA').split(/\s+/).slice(0,2).map((piece) => piece[0]).join(''));
}
function dateTile(value) {
  const formatted = humanDate(value).split(' ');
  return `<span class="date-tile" aria-label="${escape(humanDate(value))}"><span>${escape(formatted[0])}</span><span>${escape(formatted[1] || '')}</span></span>`;
}
function noticeRows(notices) {
  return notices.length ? `<div class="notice-board">${notices.map((item) => `<a class="notice-row" href="${route('notices/' + item.id)}">
    ${dateTile(item.event_date || item.published_at || item.created_at)}
    <span class="notice-copy"><strong>${escape(item.title)}</strong><span>${escape(item.category || 'Notice')}</span></span>
    ${icon(item.file_id ? 'download' : 'document')}
  </a>`).join('')}</div>` : empty('No notices match this selection.');
}

function home() {
  const notices = entries('notice').filter((item) => item.status !== 'archived');
  const featured = notices.find((item) => item.category === 'Announcement') || notices[0];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const upcoming = [...entries('event'), ...entries('meeting')].filter((item) => (item.event_date || '') >= today)
    .sort((a,b) => a.event_date.localeCompare(b.event_date)).slice(0,3);
  const copy = setting('welcome_title') || 'District Court Bar Association';
  const welcomeParts = copy === 'District Court Bar Association' ? 'District Court<br>Bar Association' : escape(copy);
  main.innerHTML = `<section class="hero"><svg class="hero-photo" aria-hidden="true" viewBox="0 0 597 335" preserveAspectRatio="xMidYMid slice"><image href="/assets/patna-high-court.jpg" width="335" height="597" transform="translate(0 335) rotate(-90)"/></svg><div class="wrap"><div class="hero-copy">
    <div class="eyebrow">${escape(setting('welcome_label') || 'Bar Association & Member Services')}</div>
    <h1>${welcomeParts}</h1><p class="description">${escape(setting('welcome_body') || 'Access notices, membership services and essential office resources in one place.')}</p>
    <div class="actions">${action('Get a Member Account','register','gold','user')}${action('View Latest Notices','notices','light-outline','document')}</div>
  </div></div></section>
  ${featured ? `<div class="announcement"><div class="wrap"><span class="announce-label">${icon('bell')} Latest announcement</span>
    <a class="announce-item" href="${route('notices/' + featured.id)}">${escape(featured.title)}</a>${link('Read notice','notices/' + featured.id)}</div></div>` : ''}
  <section class="section"><div class="wrap home-grid">
    <div><div class="section-top"><div><h2>Notices &amp; Circulars</h2><p>Announcements and updates from the office</p></div>${link('All notices','notices')}</div>${noticeRows(notices.slice(0,4))}</div>
    <div><div class="section-top"><div><h2>Quick Services</h2><p>Find the service you need</p></div></div><div class="services-grid">
      ${serviceItems.map(([mark, label, desc, path]) => `<a class="service-card" href="${route(path)}"><span class="service-icon">${icon(mark)}</span><span><strong>${label}</strong><p>${desc}</p></span></a>`).join('')}
    </div></div>
  </div></section>
  <section class="section tint"><div class="wrap"><div class="section-top"><div><h2>Meetings &amp; Events</h2><p>Upcoming meetings, workshops and association events</p></div>${link('Events calendar','events')}</div>
    ${upcoming.length ? `<div class="cards">${upcoming.map(eventCard).join('')}</div>` : empty('The office has no upcoming events listed.')}
  </div></section>
  <section class="section"><div class="wrap split"><div><h2>About the Association</h2><p class="muted">${escape(setting('introduction') || 'The association supports its members through office administration, meetings and member services.')}</p>${link('About the association','about')}</div>
  <div class="card"><span class="service-icon">${icon('map')}</span><h3>Contact the office</h3><p class="muted">${escape(setting('address') || 'Contact details will be published by the association office.')}</p>${link('Office details and enquiries','contact')}</div></div></section>`;
}

function pageShell(title, subtitle, body, breadcrumb = title) {
  main.innerHTML = `<header class="page-top"><div class="wrap"><nav class="breadcrumb" aria-label="Breadcrumb"><a href="${route('')}">Home</a><span aria-hidden="true">›</span><span aria-current="page">${escape(breadcrumb)}</span></nav>
    <h1>${escape(title)}</h1>${subtitle ? `<p>${escape(subtitle)}</p>` : ''}</div></header><div class="wrap content">${body}</div>`;
}
function field(label, name, options = {}) {
  const { type = 'text', value = '', required = true, full = false, list, attrs = '' } = options;
  const opt = (required ? ' required' : '') + (attrs ? ` ${attrs}` : '');
  const element = list ? `<select name="${name}"${opt}>${list.map((entry) => {
    const [key, text] = Array.isArray(entry) ? entry : [entry, entry];
    return `<option value="${escape(key)}"${key === value ? ' selected' : ''}>${escape(text)}</option>`;
  }).join('')}</select>` : type === 'textarea' ? `<textarea name="${name}" ${attrs.includes('maxlength=') ? '' : 'maxlength="5000"'}${opt}>${escape(value)}</textarea>` :
    `<input type="${type}" name="${name}"${type === 'file' ? '' : ` value="${escape(value)}"`}${opt}>`;
  return `<label${full ? ' class="full"' : ''}>${escape(label)}${element}</label>`;
}
function checkbox(label, name, checked = false, attrs = '') {
  return `<label class="check full"><input type="checkbox" name="${name}"${checked ? ' checked' : ''} ${attrs}>${escape(label)}</label>`;
}
function form(key, fields, label, options = '') {
  return `<form class="form-grid" data-form="${key}" ${options}>${fields}<p class="error full" data-error role="alert"></p><div class="actions full"><button class="button primary" type="submit">${escape(label)}</button></div></form>`;
}
function fileControl(label = 'Supporting document (optional)', required = false) {
  return field(label,'file',{type:'file',required,full:true,attrs:'accept=".pdf,.png,.jpg,.jpeg" aria-describedby="file-help"'}) + '<p class="meta full" id="file-help">PDF, PNG or JPEG, up to 3 MB.</p>';
}
function fileLink(id, label = 'Download file') {
  return id ? `<a class="button small outline" href="/api/files/${encodeURIComponent(id)}" download>${icon('download')}${escape(label)}</a>` : '';
}
function eventCard(item) {
  const photo = item.file_id && /^(image|gallery)/.test(item.type) ? `<img src="/api/files/${encodeURIComponent(item.file_id)}" alt="${escape(item.title)}" loading="lazy">` : href(item.url) && item.type === 'gallery' ? `<img src="${href(item.url)}" alt="${escape(item.title)}" loading="lazy">` : '';
  return `<article class="card">${photo || `<div class="service-icon">${icon(item.type === 'gallery' ? 'image' : 'calendar')}</div>`}
    <h3>${escape(item.title)}</h3><p class="muted">${escape(item.body)}</p>
    ${item.event_date ? `<p class="meta event-time">${humanDate(item.event_date)}${item.subtitle ? ` · ${escape(item.subtitle)}` : ''}</p>` : ''}
    ${item.type === 'meeting' && item.file_id ? fileLink(item.file_id,'Meeting document') : ''}</article>`;
}

function publicView(page, sub = '', query = {}) {
  if (page === '') return home();
  if (page === 'about') {
    const sections = entries('about');
    return pageShell(publicPages[page], setting('introduction'), `<div class="content-narrow stack">
      ${sections.length ? sections.map((x) => `<article class="card"><h3>${escape(x.title)}</h3>${plain(x.body)}</article>`).join('') : empty('The office has not published association information yet.')}
      <div class="actions">${action('Office Bearers','office-bearers','outline')}${action('Committees','committees','outline')}</div></div>`);
  }
  if (['office-bearers','committees'].includes(page)) {
    const rows = entries(page === 'committees' ? 'committee' : 'officer');
    return pageShell(publicPages[page], 'Profiles and information approved for public display.', rows.length ? `<div class="cards">${rows.map((x) => `<article class="card">
      ${x.file_id ? `<img class="avatar" src="/api/files/${encodeURIComponent(x.file_id)}" alt="" loading="lazy">` : `<span class="service-icon">${page === 'committees' ? icon('users') : initials(x.title)}</span>`}
      <h3>${escape(x.title)}</h3>${x.subtitle ? `<p class="meta">${escape(x.subtitle)}</p>` : ''}${plain(x.body)}</article>`).join('')}</div>` : empty('No approved entries are available.'));
  }
  if (page === 'notices') {
    if (sub) {
      const item = entries('notice').find((x) => x.id === sub);
      if (!item) return pageShell('Notice unavailable','',empty('This notice is unavailable.') + link('All notices','notices'));
      return pageShell(item.title, `${item.category || 'Notice'} · ${humanDate(item.event_date || item.published_at)}`, `<article class="content-narrow stack">${plain(item.body)}
        <div class="actions">${fileLink(item.file_id,'Download attachment')}<a class="button outline" download href="/api/public/notice/${encodeURIComponent(item.id)}.pdf">${icon('download')} Download notice PDF</a>
        <button type="button" class="button outline" data-print>${icon('print')} Print</button>${link('All notices','notices')}</div></article>`, 'Notices & Circulars');
    }
    const notices = entries('notice');
    const categories = ['', ...new Set(notices.map((x) => x.category).filter(Boolean))];
    const search = `<form class="filter-bar" data-public-filter="notices">
      ${field('Search notices','q',{value:query.q,required:false})}${field('Category','category',{required:false,value:query.category,list:categories.map((x) => [x,x || 'All categories'])})}
      ${field('From date','date',{value:query.date,type:'date',required:false})}${field('Publication','archive',{value:query.archive || '',list:[['','Current notices'],['yes','Archived notices']],required:false})}
      <button class="button primary" type="submit">Search</button></form>`;
    const matches = notices.filter((x) => (query.archive === 'yes') === (x.status === 'archived')
      && (!query.q || `${x.title} ${x.body} ${x.category}`.toLowerCase().includes(query.q.toLowerCase()))
      && (!query.category || x.category === query.category) && (!query.date || (x.event_date || x.published_at || '') >= query.date));
    return pageShell(publicPages[page], 'Search office notices, meetings and announcements.', search + noticeRows(matches));
  }
  if (page === 'directory') return directoryView(sub, query);
  if (page === 'events') {
    const rows = [...entries('event'), ...entries('meeting')].sort((a,b) => (b.event_date || '').localeCompare(a.event_date || ''));
    const gallery = entries('gallery');
    return pageShell(publicPages[page], 'Browse association meetings, seminars, workshops and published photographs.',
      (rows.length ? `<div class="cards">${rows.map(eventCard).join('')}</div>` : empty('No events have been published.'))
      + `<section class="section"><h2>Gallery</h2>${gallery.length ? `<div class="cards">${gallery.map(eventCard).join('')}</div>` : empty('No gallery photographs have been published.')}</section>`);
  }
  if (page === 'downloads') {
    const list = entries('download');
    const categories = [...new Set(list.map((x) => x.category).filter(Boolean))];
    const search = `<form class="filter-bar" data-public-filter="downloads">${field('Search forms','q',{value:query.q,required:false})}
      ${field('Category','category',{value:query.category,required:false,list:[['','All categories'],...categories]})}<button class="button primary" type="submit">Search</button></form>`;
    const matches = list.filter((x) => (!query.category || x.category === query.category)
      && (!query.q || `${x.title} ${x.body}`.toLowerCase().includes(query.q.toLowerCase())));
    return pageShell(publicPages[page], 'Application forms, office resources and approved reference material.',
      search + (matches.length ? `<div class="cards">${matches.map((x) => `<article class="card"><span class="service-icon">${icon('document')}</span><h3>${escape(x.title)}</h3>
      <p class="meta">${escape(x.category)}</p><p class="muted">${escape(x.body)}</p>${x.file_id ? fileLink(x.file_id) : `<a class="button small outline" href="/api/public/download/${encodeURIComponent(x.id)}.pdf" download>${icon('download')} Download PDF</a>`}</article>`).join('')}</div>` : empty('No documents match this selection.')));
  }
  if (page === 'contact') {
    const map = href(setting('map_url'));
    const phone = setting('phone');
    const email = setting('email');
    return pageShell(publicPages[page], 'Contact the association office or send an enquiry.', `<div class="split"><section class="card">
      <h2>Office details</h2><p>${escape(setting('address') || 'Office address pending publication.')}</p><p>${icon('clock')} ${escape(setting('hours') || 'Hours pending publication.')}</p>
      ${email ? `<p>${icon('mail')} <a href="mailto:${escape(email)}">${escape(email)}</a></p>` : ''}
      ${phone ? `<p><a href="tel:${escape(phone.replace(/[^+0-9]/g,''))}">${escape(phone)}</a></p>` : ''}
      ${map ? `<p><a class="text-link" href="${map}" rel="noopener noreferrer">View location map</a></p>` : ''}</section><section class="card"><h2>Send an enquiry</h2>
      ${form('enquiry',field('Full name','name') + field('Email address','email',{type:'email'}) + field('Subject','subject',{full:true}) + field('Message','message',{type:'textarea',full:true}),'Submit enquiry')}</section></div>`);
  }
  if (page === 'faq' || page === 'policies') {
    const rows = entries(page === 'faq' ? 'faq' : 'policy');
    return pageShell(publicPages[page], page === 'faq' ? 'Common questions about membership and office services.' : 'Website policy information and institutional approval status.', `<div class="content-narrow stack">
      ${rows.length ? rows.map((x) => `<details class="faq"><summary>${escape(x.title)}</summary><p class="article-body">${escape(x.body)}</p></details>`).join('') : empty('No entries have been published.')}</div>`);
  }
  if (['verify','track'].includes(page)) {
    const verify = page === 'verify';
    return pageShell(publicPages[page], verify ? 'Enter the verification code printed on the document.' : 'Enter the reference number and account email used on the application.',
      `<section class="card form-box"><div class="stack">${form(page,
        field(verify ? 'Verification code' : 'Application reference number','reference',{full:true,value:query.reference || '',attrs:'autocomplete="off" maxlength="100"'}) +
        (verify ? '' : field('Account email','email',{type:'email',full:true})), verify ? 'Verify document' : 'Check status')}<div id="lookup-result" aria-live="polite"></div></div></section>`);
  }
  return pageShell('Page unavailable','',empty('Choose a page from the main navigation.'));
}

async function directoryView(sub, query) {
  const stamp = state.routeVersion;
  pageShell(publicPages.directory, 'Search listings that the office has approved for public display.', '<div class="loading" role="status">Loading directory…</div>');
  const result = await api(`directory${sub ? '/' + encodeURIComponent(sub) : '?' + params(query)}`);
  if (state.routeVersion !== stamp) return;
  if (sub) {
    const x = result.member;
    return pageShell(x.name, 'Public advocate directory entry', `<section class="card content-narrow"><span class="service-icon">${icon('user')}</span><p>Enrollment number <strong>${escape(x.enrollment)}</strong></p>
      <p>Membership number <strong>${escape(x.membership)}</strong></p><p>Category <strong>${escape(x.category || 'General')}</strong></p>${link('Advocate directory','directory')}</section>`, 'Advocate Directory');
  }
  const filters = `<form class="filter-bar" data-public-filter="directory">${field('Name or reference number','q',{value:query.q,required:false})}
    ${field('Category','category',{value:query.category,required:false,list:[['','All categories'],...result.categories]})}
    <button class="button primary" type="submit">Search</button></form>`;
  const data = result.members.map((x) => [link(x.name,'directory/' + x.id), escape(x.enrollment),escape(x.membership),escape(x.category || 'General')]);
  pageShell(publicPages.directory, 'Search by name, enrollment number, membership number or category.',
    filters + table(['Advocate','Enrollment number','Membership number','Category'],data,'No approved advocate listings match this search.'));
}

function table(headers, rows, message = 'No records found.') {
  return rows.length ? `<div class="table-frame"><table><thead><tr>${headers.map((label) => `<th scope="col">${escape(label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((row) => `<tr>${row.map((value) => `<td>${value ?? '—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : empty(message);
}

function authView(page) {
  const office = page === 'office-login';
  if (page === 'register') {
    if (state.user && !staff()) return navigate('portal');
    if (staff()) return navigate('admin');
    return pageShell('Member Registration','Contact the Bar Association office to register.',
      `<section class="card form-box stack"><p>The administrator will give you a user ID and a temporary password. Use them to sign in, then change your password under My Account.</p>
      ${setting('phone') ? `<p>Office phone ${escape(setting('phone'))}</p>` : ''}
      ${setting('email') ? `<p>Office email ${escape(setting('email'))}</p>` : ''}
      ${action('Member Sign-in','login')}</section>`);
  }
  if (['login','office-login'].includes(page) && state.user && (office === Boolean(staff()))) return navigate(office ? 'admin' : 'portal');
  if (page === 'recover') {
    return pageShell('Reset Password','Request a reset link for an advocate account.', `<section class="card form-box stack">
      ${form('recovery',field('Email address','email',{type:'email',full:true}),'Request reset link')}${link('Return to sign-in','login')}</section>`);
  }
  if (page === 'reset') {
    const token = new URLSearchParams(location.hash.split('?')[1] || '').get('token') || '';
    return pageShell('Choose a New Password','',`<section class="card form-box">${form('reset',`<input type="hidden" name="token" value="${escape(token)}">` + field('New password','password',{type:'password',full:true,attrs:'minlength="12" autocomplete="new-password"'}),'Save password')}</section>`);
  }
  pageShell(
  office ? 'Office Sign-in' : 'Advocate Login',
  office
    ? 'Authorized office staff can sign in to manage records and publications.'
    : 'Sign in to read notices and submit your documents.',
  `<section class="card form-box stack">${form(
    office ? 'office-login' : 'login',
    (office
      ? field('Email address', 'email', {
          type: 'email',
          full: true,
          attrs: 'autocomplete="username"'
        })
      : field('User ID or registered email', 'login', {
          full: true,
          attrs: 'autocomplete="username" maxlength="254"'
        })) +
    field('Password', 'password', {
      type: 'password',
      full: true,
      attrs: 'autocomplete="current-password"'
    })
    /* + (office ? field('Authenticator code', 'otp', {
      full: true,
      attrs: 'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}"'
    }) : '') */,
    'Sign in'
  )}
  ${office ? '' : `<div class="actions">${link('Get a member account', 'register')}${link('Forgot password?', 'recover')}</div>`}
  </section>`
);
}

function navigate(path) {
  const hash = route(path);
  if (location.hash === hash) void render();
  else location.hash = hash;
}

const grievanceStatuses = ['Submitted','Under review','Assigned','Awaiting information','Resolved','Closed','Rejected'];
const applicationStatuses = ['Under review','Correction requested','Approved','Rejected'];
const roleName = {
  superadmin: 'Super Administrator', president: 'President / Chairman', secretary: 'Secretary / Office In-charge', staff: 'Office Staff', advocate: 'Advocate / Member'
};
const contentTypes = {
  notice: 'Notice', download: 'Download', officer: 'Office bearer', committee: 'Committee', event: 'Event', gallery: 'Gallery image',
  about: 'About section', faq: 'FAQ', link: 'External link', policy: 'Website policy', meeting: 'Meeting', archive: 'Private archive'
};
const settingsFields = {
  name:'Association name', court:'Court name', introduction:'Association introduction', address:'Office address', hours:'Office hours',
  phone:'Office phone', email:'Office email', map_url:'Location map URL', logo_url:'Logo URL', welcome_title:'Homepage title',
  welcome_label:'Homepage label', welcome_body:'Homepage welcome text', footer_text:'Footer description',
  signatory:'Authorized signatory and designation', document_footer:'Document footer', membership_fee:'Membership fee in rupees',
  renewal_fee:'Renewal fee in rupees', registration_fields:'Optional membership fields (comma-separated keys)', notification_submission:'Application submission template',
  notification_review:'Application review template', notification_grievance:'Grievance update template', notification_payment:'Payment confirmation template'
};
const officePermission = {
  applications:'applications', uploads:'applications', members:'members', notices:'content', content:'content', meetings:'content', grievances:'grievances',
  appointments:'appointments', documents:'documents', payments:'payments', reports:'reports', settings:'settings', audit:'audit'
};
const money = (paisa) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(paisa || 0) / 100);
const objectRows = (value) => Object.entries(value || {}).filter(([,x]) => x).map(([key,x]) => [titleCase(key.replaceAll('_',' ')),escape(x)]);
const versionLabel = (entry) => entry.status === 'scheduled' ? `Scheduled for ${humanDate(entry.published_at)}` : titleCase(entry.status);
const dashboardTitle = (office, sub) => (office ? adminPages : portalPages).find(([id]) => id === sub)?.[1] || 'Overview';

async function dashboardView(office, sub, query) {
  if (!state.user) return navigate(office ? 'office-login' : 'login');
  if (office !== Boolean(staff())) return navigate(office ? 'portal' : 'admin');
  const stamp = state.routeVersion;
  pageShell(office ? 'Office Dashboard' : 'Advocate Portal', '', '<p role="status">Loading dashboard…</p>');
  const base = office ? 'admin' : 'portal';
  const memberAdminPages = ['accounts','chat','payment-link'];
  const nav = office ? adminPages.filter(([id]) => !id || (memberAdminPages.includes(id)
    ? state.user.role === 'superadmin' : permissions(officePermission[id]))) : portalPages;
  const allowed = nav.some(([id]) => id === sub);
  let data = {};
  if (allowed) {
    const paging = '?' + params(query);
    if (office && memberAdminPages.includes(sub)) {
      data = await api('admin/' + sub + (sub === 'chat' && query.member ? '/' + encodeURIComponent(query.member) : '') + paging);
    } else if (office) {
      data = await api('admin');
      if (state.routeVersion === stamp) state.dashboard = data;
    } else if (sub === 'chat') data = await api('chat' + paging);
    else if (sub === 'payment') data = await api('member-payment');
    else if (sub === 'files') data = await api('dashboard');
  }
  if (state.routeVersion !== stamp) return;
  const title = dashboardTitle(office, sub);
  const body = !allowed ? empty('This account does not have access to this section.') :
    office && memberAdminPages.includes(sub) ? memberAdminBody(sub,data,query) :
    office ? officeBody(sub,data) : memberBody(sub,data,query);
  pageShell(office ? 'Office Dashboard' : 'Advocate Portal', `${state.user.name} · ${roleName[state.user.role] || 'Office account'}`,
  `<div class="portal-layout"><nav class="portal-nav" aria-label="${office ? 'Office' : 'Advocate'} dashboard">
    ${nav.map(([id,label,mark]) => `<a href="${route(base + (id ? '/' + id : ''))}" ${sub === id ? 'aria-current="page"' : ''}>${icon(mark)}${escape(label)}</a>`).join('')}</nav>
    <section><div class="portal-head"><h2>${escape(title)}</h2><button type="button" class="button small outline" data-logout>Sign out</button></div>${body}</section></div>`);
  if (allowed && sub === 'chat' && !query.before && (!office || query.member)) {
    refreshChat($('.chat-log'),office ? 'admin/chat/' + encodeURIComponent(query.member) : 'chat',data,office,stamp);
  }

}

function documentTable(rows, office = false) {
  return table(['Document','Number','Issued','Status','Actions'], rows.map((x) => [
    escape(x.kind),`<span class="verified">${escape(x.number)}</span>`,humanDate(x.created_at),badge(x.status),
    `<div class="actions"><a class="button small outline" href="/api/certificates/${encodeURIComponent(x.id)}.pdf" download>PDF</a>
    ${link('Verify','verify?' + params({ reference:x.token }))}${office && x.status === 'valid' ? `<button type="button" class="button small danger" data-open="revoke" data-id="${escape(x.id)}">Revoke</button>` : ''}</div>`
  ]), 'There are no issued documents to display.');
}
const reviewButton = (kind, id, label = 'View') => `<button type="button" class="button small outline" data-open="${kind}" data-id="${escape(id)}">${label}</button>`;
const appRows = (rows) => rows.map((x) => [
  escape(x.reference),escape(x.name),escape(x.kind),badge(x.status),humanDate(x.updated_at),
  reviewButton('application-review',x.id,'Review')
]);
const grievanceRows = (rows) => rows.map((x) => [
  escape(x.reference),escape(x.category),badge(x.status),humanDate(x.updated_at),
  reviewButton('grievance-review',x.id,'Review')
]);
const statGrid = (stats) => `<div class="stats">${stats.map(([name,value]) => `<div class="stat"><strong>${escape(value)}</strong><span>${escape(name)}</span></div>`).join('')}</div>`;
function timeline(rows) {
  return rows?.length ? `<div class="stack">${rows.map((x) => `<div class="workflow"><div>${badge(x.status)} <span class="meta">${humanDate(x.created_at)}</span></div>
    ${x.message ? `<div class="article-body">${escape(x.message)}</div>` : ''}</div>`).join('')}</div>` : '';
}
function buttonOpen(label, key, theme = 'primary') {
  return `<button type="button" class="button ${theme}" data-open="${key}">${escape(label)}</button>`;
}
const passwordField = (label = 'Temporary password') => field(label,'password',{type:'password',attrs:'autocomplete="new-password" minlength="12" maxlength="128"'});
const dateTime = (value) => new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Kolkata'});
function pageLinks(path,next) {
  return `<div class="actions">${action('Latest',path,'outline')}
    ${next ? action('Next page',path + '?' + params(next),'outline') : ''}</div>`;
}
function chatMessages(data,admin) {
  return data.rows.length ? data.rows.map((row) => `<article class="card chat-message ${Boolean(row.from_admin) === admin ? 'chat-own' : ''}">
      <strong>${row.from_admin ? 'Administrator' : admin ? escape(data.name) : 'You'}</strong>
      <span class="meta">${escape(dateTime(row.created_at))}</span>
      <div class="article-body">${escape(row.body)}</div></article>`).join('') : empty('No messages yet.');
}

function refreshChat(log,endpoint,data,admin,stamp) {
  if (!log) return;
  log.scrollTop = log.scrollHeight;
  let latest = data.rows.at(-1)?.sequence;
  async function refresh() {
    if (state.routeVersion !== stamp) return;
    if (!document.hidden) {
      const status = $('[data-chat-status]');
      try {
        const current = await api(endpoint);
        if (state.routeVersion !== stamp) return;
        const sequence = current.rows.at(-1)?.sequence;
        if (sequence !== latest) {
          latest = sequence;
          const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 32;
          log.innerHTML = chatMessages(current,admin);
          if (atEnd) log.scrollTop = log.scrollHeight;
        }
        status.textContent = '';
      } catch (problem) {
        if (state.routeVersion !== stamp) return;
        status.textContent = problem.message;
      }
    }
    setTimeout(refresh,12000);
  }
  setTimeout(refresh,12000);
}

function messageBox(data,query,admin = false) {
  const path = admin ? 'admin/chat?' + params({member:query.member}) : 'portal/chat';
  const older = path + (admin ? '&' : '?') + params({before:data.older});
  return `<div class="stack">
    ${admin ? `<div>${action('Back to inbox','admin/chat','outline')}</div><h3>${escape(data.name)}</h3>` : ''}
    <div class="actions">${action('Refresh messages',path,'outline')}${data.older ? action('Older messages',older,'outline') : ''}</div>
    <div class="chat-log" aria-label="Conversation">${chatMessages(data,admin)}</div>
    <p class="meta" data-chat-status role="status"></p>
    ${form(admin ? 'admin-chat-send' : 'chat-send',
      (admin ? hidden('id',query.member) : '') + field('Message','message',{type:'textarea',full:true,attrs:'maxlength="2000" rows="3"'}),'Send message')}
    </div>`;
}
function memberAdminBody(sub,data,query) {
  if (sub === 'chat') {
    if (query.member) return messageBox(data,query,true);
    return table(['Member','Last message','Conversation'],data.rows.map((row) => [
      escape(row.name),escape(dateTime(row.activity)),link('Open messages','admin/chat?' + params({member:row.id}))
    ]),'No member messages yet.') + pageLinks('admin/chat',data.next);
  }
  if (sub === 'payment-link') return `<section class="card stack">
    <p>Paste the HTTPS checkout link issued by your payment provider. Members will see it under Payments. Confirm payments in your provider dashboard.</p>
    ${form('payment-link',field('Hosted checkout URL','url',{type:'url',value:data.url,required:false,full:true,attrs:'maxlength="1000"'}),'Save payment link')}
    </section>`;
  return `<div class="stack"><section class="card">
    <h3>Register a Member</h3>
    ${form('account-new',field('Full name','name',{attrs:'maxlength="120"'}) +
      field('Email','email',{type:'email',attrs:'maxlength="254"'}) + field('Mobile','phone',{type:'tel',attrs:'pattern="[+]?[0-9]{10,15}"'}) +
      passwordField(),'Create member account')}
    </section>
    ${table(['Name','User ID and Email','Last Member Update','Access','Actions'],data.rows.map((row) => [
      escape(row.name),`<code>${escape(row.id)}</code><br>${escape(row.email)}`,escape(dateTime(row.activity)),badge(row.enabled ? 'Active' : 'Paused'),
      `<div class="stack">${form('account-status',hidden('id',row.id) + hidden('enabled',row.enabled ? '0' : '1'),row.enabled ? 'Pause' : 'Resume')}
      ${link('Open chat','admin/chat?' + params({member:row.id}))}
      ${reviewButton('account-password',row.id,'Set temporary password')}</div>`
    ]),'No member accounts yet.')}
    ${pageLinks('admin/accounts',data.next)}</div>`;
}

function memberBody(sub, data, query) {
  if (sub === 'chat') return messageBox(data,query);
  if (sub === 'payment') return data.url ? `<section class="card stack"><p>Continue to the payment provider’s checkout.</p>
    <div><a class="button primary" href="${escape(data.url)}" rel="noreferrer">Open checkout</a></div></section>` : empty('Online payments are awaiting office setup.');
  if (sub === 'account') return `<section class="card stack"><p>User ID <code>${escape(state.user.id)}</code><br>Registered email ${escape(state.user.email)}</p>
    ${form('member-password',field('Current password','current_password',{type:'password',attrs:'autocomplete="current-password" maxlength="128"'}) +
    passwordField('New password'),'Change password')}</section>`;
  if (sub === 'files') return `<div class="stack"><section class="card"><h3>Send a Document to the Office</h3>
    ${previewNote()}${form('advocate-upload',fileControl('Your document',true),'Submit file')}</section>
    <h3>Submitted Files</h3>${memberFileTable(data.files)}</div>`;
  const notices = entries('notice').filter((item) => item.status !== 'archived');
  return `<div class="stack">${noticeRows(notices.slice(0,12))}
    <div>${action('Browse All Notices','notices','outline')}</div></div>`;
}

function memberFileTable(rows = [], office = false) {
  const owner = (item) => `${escape(item.advocate_name)}<br><span class="meta">${escape(item.advocate_email)}</span>`;
  return table([...office ? ['Advocate'] : [],'File','Uploaded','Size','Download'],rows.map((item) => [
    ...office ? [owner(item)] : [],
    escape(item.name),humanDate(item.created_at),`${Math.ceil(item.size / 1000)} KB`,fileLink(item.id)
  ]),'No files have been uploaded.');
}

function appointmentTable(rows, office = false) {
  return table(['Reference',...(office ? ['Requester'] : []),'Preferred date','Purpose','Status','Office response',...(office ? ['Actions'] : [])],
    rows.map((x) => [escape(x.reference),...(office ? [escape(x.name)] : []),humanDate(x.requested_date),escape(x.purpose),badge(x.status),escape(x.note || '—'),...(office ? [reviewButton('appointment-review',x.id,'Review')] : [])]),
    'No appointments have been requested.');
}
function officeBody(sub, data) {
  const {stats = {}, activity = [], applications = [], grievances = [], documents = [], appointments = [], members = [], content = [], payments = [], enquiries = [], staff_accounts = [], audit = []} = data;
  if (!sub) return statGrid(Object.entries(stats).map(([name,value]) => [titleCase(name.replaceAll('_',' ')),typeof value === 'number' && name === 'payments_collected' ? money(value) : value])) +
    `<div class="stack"><h3>Recent office activity</h3>${table(['When','Activity','Record'],activity.map((x) => [humanDate(x.created_at),escape(x.action),escape(x.target || '—')]),'No recent office activity.')}</div>`;
  if (sub === 'uploads') return `<div class="stack">${adminFilter('Filter by advocate or file name')}${memberFileTable(data.advocate_uploads,true)}</div>`;
  if (sub === 'applications') return adminFilter('Filter applications by reference, name, type or status') + table(['Reference','Advocate','Application type','Status','Updated','Actions'],appRows(applications));
  if (sub === 'members') return `<div class="stack"><div class="actions">${state.user.role === 'superadmin' ? action('Register a Member','admin/accounts') + buttonOpen('Import member records','members-import','outline') : ''}</div>
    ${adminFilter('Filter members by name, number or status')}${table(['Name','Enrollment','Membership No.','Status','Directory','Actions'],members.map((x) => [
    escape(x.name),escape(x.enrollment || '—'),escape(x.number || '—'),badge(x.status || 'registered'),x.is_public ? 'Published' : 'Private',reviewButton('member-review',x.id,'Edit')
    ]))}</div>`;
  if (['notices','content','meetings'].includes(sub)) {
    const type = sub === 'notices' ? 'notice' : sub === 'meetings' ? 'meeting' : '';
    const rows = content.filter((x) => type ? x.type === type : !['notice','meeting'].includes(x.type));
    return `<div class="stack"><div class="actions">${buttonOpen(type ? `Create ${contentTypes[type].toLowerCase()}` : 'Add content','content-new-' + (type || 'download'))}
    ${sub === 'notices' ? buttonOpen('Import notices','notices-import','outline') : ''}${sub === 'content' ? buttonOpen('View enquiries','enquiries','outline') : ''}</div>
    ${adminFilter('Filter titles, categories or status')}
    ${table(['Title','Type','Category','Status','Updated','Actions'],rows.map((x) => [escape(x.title),escape(contentTypes[x.type]),escape(x.category || '—'),badge(versionLabel(x)),humanDate(x.updated_at),
      reviewButton('content-edit',x.id,'Edit')]))}</div>`;
  }
  if (sub === 'grievances') return adminFilter('Filter grievances by reference, category or status') + table(['Reference','Category','Status','Updated','Actions'],grievanceRows(grievances));
  if (sub === 'appointments') return appointmentTable(appointments,true);
  if (sub === 'documents') return `<div class="stack">
    <section class="stack"><h3>Private Member Credentials</h3><div>${buttonOpen('Upload credential','credential-upload')}</div>
      ${memberFileTable(data.member_credentials,true)}</section>
    <section class="stack"><h3>Issued Documents</h3><div>${buttonOpen('Issue document','document-new','outline')}</div>
      ${documentTable(documents,true)}</section></div>`;
  if (sub === 'payments') return `<div class="stack">${data.payment_enabled ? '' : '<p class="callout">Gateway credentials are pending. Payments and refunds are disabled.</p>'}
  ${table(['Reference','Purpose','Amount','Status','Date','Actions'],payments.map((x) => [
    escape(x.reference),escape(x.kind),money(x.amount),badge(x.status),humanDate(x.created_at),
    data.payment_enabled && x.status === 'confirmed' ? reviewButton('refund',x.id,'Request refund') : '—'
  ]))}</div>`;
  if (sub === 'reports') return `<div class="cards">${['members','applications','renewals','payments','grievances','notices','activity'].map((x) => `<article class="card"><span class="service-icon">${icon('report')}</span>
    <h3>${titleCase(x)} report</h3><div class="actions">${reviewButton('report',x,'Choose dates & export')}</div></article>`).join('')}</div>`;
  if (sub === 'settings') return `<div class="stack">
    <section class="card"><h3>Institutional details</h3>${form('settings',Object.entries(settingsFields).map(([key,label]) =>
      field(label,key,{value:setting(key),required:key === 'name',type:key.endsWith('_url') ? 'url' : key === 'email' ? 'email' : key === 'welcome_body' || key.startsWith('notification_') ? 'textarea' : 'text',attrs:'maxlength="1000"'})).join(''),'Save settings')}</section>
    <section class="card stack"><h3>Office accounts</h3><div class="actions">${buttonOpen('Add office account','staff-new')}${buttonOpen('Configure permissions','roles','outline')}</div>
    ${table(['Name','Email','Role','Status','Actions'],staff_accounts.map((x) => [escape(x.name),escape(x.email),escape(roleName[x.role]),badge(x.enabled ? 'active' : 'suspended'),
    x.id !== state.user.id ? reviewButton('staff-status',x.id,x.enabled ? 'Deactivate' : 'Activate') : 'Current account']))}</section></div>`;
  if (sub === 'audit') return adminFilter('Filter audit events') + table(['Time','Actor','Action','Target'],audit.map((x) =>
    [escape(new Intl.DateTimeFormat('en-IN',{dateStyle:'short',timeStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(x.created_at))),escape(x.actor_name || 'System'),escape(x.action),escape(x.target)]));
  return empty('This section is unavailable.');
}
function adminFilter(placeholder) {
  return `<label class="filter-bar">Search records<input data-table-filter type="search" placeholder="${escape(placeholder)}"></label>`;
}

const hidden = (name,value) => `<input type="hidden" name="${name}" value="${escape(value)}">`;
const previewNote = () => state.public.preview ? '<p class="callout warm">Use sample information and files for this preview.</p>' : '';
const refCards = (rows) => rows?.map((x) => fileLink(x.id,x.name || 'Download attachment')).join('') || '';
const personnel = () => [['','Unassigned'],...(state.dashboard?.assignees || []).map((x) => [x.id,x.name])];
const usersList = () => [['','Choose an advocate'],...(state.dashboard?.members || []).map((x) => [x.id,x.name])];
const qrKinds = ['Membership certificate','Renewal certificate','No-dues certificate','Identity card','Official letter'];
const permissionTitles = {applications:'Review applications',members:'Manage members',content:'Manage content',publish:'Publish content',
  grievances:'Review grievances',appointments:'Manage appointments',documents:'Issue documents',payments:'Manage payments',reports:'Export reports',settings:'Edit settings',audit:'View audit logs'};

function contentForm(item = {}, type = 'download') {
  const statuses = permissions('publish') ? ['draft','in review','published','scheduled','unpublished','archived'] : ['draft','in review'];
  const canPublish = permissions('publish');
  return form('content-save', (item.id ? hidden('id',item.id) : '') +
    field('Content type','type',{value:item.type || type,list:Object.entries(contentTypes)}) + field('Status','status',{value:item.status || 'draft',list:statuses.map((x) => [x,titleCase(x)])}) +
    field('Title','title',{value:item.title,full:true,attrs:'maxlength="180"'}) + field('Category','category',{value:item.category,required:false}) +
    field('Subtitle, term or venue','subtitle',{value:item.subtitle,required:false}) + field('Event or notice date','event_date',{type:'date',value:item.event_date,required:false}) +
    (canPublish ? field('Scheduled publication date and time (IST)','published_at',{type:'datetime-local',value:item.published_at ? new Date(new Date(item.published_at).getTime() + 19800000).toISOString().slice(0,16) : '',required:false}) : '') +
    field('Approved link or photo URL (HTTPS)','url',{type:'url',value:item.url,required:false,full:true}) +
    field('Description, agenda or text','body',{type:'textarea',full:true,value:item.body,required:false}) +
    (item.type === 'meeting' || type === 'meeting' ? field('Attendance record (office only)','attendance',{type:'textarea',value:item.attendance,required:false,full:true}) : '') +
    fileControl('Document, image or approved minutes') + (item.file_id ? `<div class="full">${fileLink(item.file_id,'Existing attachment')}</div>` : ''),'Save content');
}
function recordDetails(item) {
  return `<div class="stack"><p><strong class="verified">${escape(item.reference)}</strong> ${badge(item.status)}</p>
    ${item.name ? `<p>Submitted by ${escape(item.name)}</p>` : ''}
    ${item.data ? table(['Field','Value'],objectRows(item.data)) : plain(item.description)}
    ${item.files?.length ? `<div class="actions">${refCards(item.files)}</div>` : ''}${timeline(item.history)}</div>`;
}

async function showAction(key, id) {
  if (key === 'account-password') {
    openDialog('Set Temporary Password',form('account-password',hidden('id',id) + passwordField(),'Set password'));
    return;
  }
  const data = state.dashboard || {};
  if (key === 'application-review') {
    const item = await api('applications/' + encodeURIComponent(id));
    const editable = ['Submitted','Under review','Correction requested'].includes(item.status);
    return openDialog(item.kind, recordDetails(item) + (editable ? `<div class="section"><h3>Office decision</h3>${form('application-review',hidden('id',id) +
      field('Update status','status',{value:'Under review',list:applicationStatuses}) + field('Assign to','assignee',{value:item.assignee,list:personnel(),required:false}) +
      field('Enrollment verification','verification',{value:item.verification || '',list:[['','Pending'],['Verified','Verified'],['Unable to verify','Unable to verify']],required:false}) +
      field('Decision note (required for rejection or corrections)','message',{type:'textarea',full:true,required:false}) +
      (item.kind === 'New membership' ? checkbox('Approve listing in the public advocate directory','is_public') : '') +
      (item.kind === 'New membership' || item.kind === 'Membership renewal' ? field('Membership expiry date','expiry',{type:'date',required:false}) : ''),
      'Save decision')}</div>` : '') +
      `<p><a class="text-link" href="/api/applications/${encodeURIComponent(id)}/acknowledgement.pdf" download>Acknowledgement PDF</a></p>`);
  }
  if (key === 'grievance-review') {
    const item = await api('grievances/' + encodeURIComponent(id));
    return openDialog(item.category + ' grievance',recordDetails(item) + `<div class="section">${form(key,hidden('id',id) +
      field('Status','status',{value:item.status,list:grievanceStatuses}) +
      field('Assign to','assignee',{value:item.assignee,list:personnel(),required:false}) +
      field('Message to applicant or resolution','message',{type:'textarea',required:false,full:true}) +
      field('Office-only remarks','internal',{type:'textarea',required:false,full:true}),'Save update')}</div>`);
  }
  if (key === 'appointment-review') {
    const item = data.appointments?.find((x) => x.id === id);
    if (!item) return;
    return openDialog('Review Appointment',form(key,
      hidden('id',id) + field('Status','status',{value:item.status,list:['Requested','Confirmed','Declined','Completed']}) +
      field('Office response','note',{type:'textarea',value:item.note,full:true,required:false}),'Save decision'));
  }
  if (key.startsWith('content-new-')) return openDialog('Create ' + contentTypes[key.slice(12)],contentForm({},key.slice(12)));
  if (key === 'content-edit') {
    const item = data.content.find((x) => x.id === id);
    const versions = await api('admin/content/' + encodeURIComponent(id) + '/history');
    return openDialog('Edit ' + contentTypes[item.type],contentForm(item) + '<div class="section"><h3>Publication and version history</h3>' +
      table(['Version','Title','Status','Saved'],versions.rows.map((v) => [escape(v.version),escape(v.title),badge(v.status),humanDate(v.created_at)])) + '</div>');
  }
  if (key === 'notices-import' || key === 'members-import') {
    const notices = key === 'notices-import';
    return openDialog(notices ? 'Import Notice Drafts' : 'Import Member Records', `<p class="meta">Upload UTF-8 CSV with the header <code>${notices ? 'title,category,body,event_date' : 'name,email,enrollment,category'}</code>.</p>` +
      form(key,field('CSV file','file',{type:'file',full:true,attrs:'accept=".csv,text/csv"'}),'Import records'));
  }
  if (key === 'member-review') {
    const item = data.members?.find((x) => x.id === id);
    if (!item) return;
    return openDialog('Edit Member',form('member-save',hidden('id',id) +
      field('Full name','name',{value:item.name}) +
      field('Enrollment number','enrollment',{value:item?.enrollment,required:false}) + field('Directory category','category',{value:item?.category || 'General'}) +
      field('Membership status','status',{value:item?.status || 'active',list:['active','suspended','inactive','registered']}) +
      field('Renewal date','expiry',{type:'date',value:item?.expiry,required:false}) +
      checkbox('Show authorized name and reference numbers in the public directory','is_public',Boolean(item?.is_public)),
      'Save member'));
  }
  if (key === 'enquiries') return openDialog('Office Enquiries',
    table(['Received','Name','Email','Subject','Message'],data.enquiries.map((x) => [humanDate(x.created_at),escape(x.name),escape(x.email),escape(x.subject),escape(x.message)])));
  if (key === 'credential-upload') return openDialog('Upload a Member Credential',previewNote() +
    '<p>Uploaded credentials are available to authorized office staff.</p>' +
    form(key,field('Advocate','user_id',{list:usersList(),full:true}) + fileControl('Credential document',true),'Save private credential'));
  if (key === 'document-new') return openDialog('Issue a Document',previewNote() + form(key,field('Advocate','user_id',{list:usersList(),full:true}) +
    field('Document type','kind',{list:qrKinds,full:true}) + field('Document details','note',{type:'textarea',full:true,required:false}) +
    checkbox('I confirm that the office authorizes this issue.','consent',false,'required'),'Issue document'));
  if (key === 'revoke') return openDialog('Revoke Document',form(key,hidden('id',id) + field('Reason','reason',{type:'textarea',full:true}),'Revoke document'));
  if (key === 'refund') return openDialog('Request Refund',form(key,hidden('id',id) + field('Reason','reason',{type:'textarea',full:true}),'Request full refund'));
  if (key === 'report') return openDialog(titleCase(id) + ' Report',form('report',hidden('report',id) +
    field('From date','from',{type:'date',required:false}) + field('To date','to',{type:'date',required:false}) +
    field('Format','format',{value:'xlsx',list:[['xlsx','Excel (.xlsx)'],['csv','CSV'],['pdf','PDF']]}),'Download report'));
  if (key === 'staff-new') {
    return openDialog('Add Office Account',form(key,field('Full name','name') + field('Email address','email',{type:'email'}) +
      field('Temporary password','password',{type:'password',attrs:'minlength="12" autocomplete="new-password"'}) +
      field('Role','role',{list:Object.entries(roleName).filter(([role]) => role !== 'advocate')}) +
      '<p class="meta full">Share the password and the generated authenticator key through institution-approved channels.</p>','Create account'));
  }
  if (key === 'staff-status') {
    const item = data.staff_accounts?.find((x) => x.id === id);
    return openDialog(item.enabled ? 'Deactivate Office Account' : 'Activate Office Account',`<p>${escape(item.name)}</p>` +
      form(key,hidden('id',id) + hidden('enabled',item.enabled ? 'false' : 'true'),item.enabled ? 'Deactivate account' : 'Activate account'));
  }
  if (key === 'roles') return openDialog('Configure Office Permissions',form(key,['president','secretary','staff'].map((role) =>
    `<fieldset class="full"><legend>${escape(roleName[role])}</legend><div class="grid-two">${Object.entries(permissionTitles).map(([id,label]) =>
      checkbox(label,`${role}:${id}`,data.roles?.[role]?.includes(id))).join('')}</div></fieldset>`).join(''),'Save permissions'));
}

function searchDialog(query = '') {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const advocate = state.user?.role === 'advocate';
  const pages = advocate ? {notices:publicPages.notices,'portal/files':'My Uploads'} : publicPages;
  const categories = Object.entries(pages).map(([id,title]) => ({label:title,desc:'Website page',path:id}));
  const searchable = [['notice','notices']];
  if (!advocate) searchable.push(['download','downloads'],['event','events'],['faq','faq']);
  for (const [type,path] of searchable) for (const item of entries(type)) {
    categories.push({label:item.title,desc:titleCase(type),path: type === 'notice' ? `${path}/${item.id}` : path,body:item.body});
  }
  const results = categories.filter((x) => words.every((word) => `${x.label} ${x.body || ''}`.toLowerCase().includes(word))).slice(0,12);
  const rows = results.length ? `<div class="stack">${results.map((x) => `<div>${link(x.label,x.path)} <span class="meta">· ${escape(x.desc)}</span></div>`).join('')}</div>` : empty('No matching pages or records.');
  openDialog('Search Website',`<form class="filter-bar" data-search-form>${field('Search pages and notices','q',{value:query,required:false,type:'search'})}<button type="submit" class="button primary">Search</button></form>${rows}`);
  if (!query) $('input',dialog).focus();
}

const simpleForms = {
  'account-new':'admin/accounts','member-password':'auth/password','chat-send':'chat','payment-link':'admin/payment-link',
  login:'auth/login','office-login':'auth/login',recovery:'auth/recovery',reset:'auth/reset',enquiry:'enquiries',
  'advocate-upload':'uploads','credential-upload':'admin/documents/credentials','settings':'admin/settings',
  'content-save':'admin/content','member-save':'admin/members','members-import':'admin/members/import','notices-import':'admin/content/import',
  'document-new':'admin/documents','staff-new':'admin/staff','roles':'admin/roles'
};
const recordForms = {
  'account-status':['admin/accounts','status'],'account-password':['admin/accounts','password'],
  'application-review':['admin/applications','review'],
  'grievance-review':['admin/grievances','review'],
  'appointment-review':['admin/appointments','review'],revoke:['admin/documents','revoke'],
  refund:['admin/payments','refund'],'staff-status':['admin/staff','status']
};
async function submitPortal(event) {
  const element = event.target;
  const key = element.dataset.form;
  const original = new FormData(element);
  const attach = original.get('file');
  const data = attach?.size ? original : Object.fromEntries([...original].filter(([,value]) => !(value instanceof File)));
  const submit = $('button[type=submit]',element);
  const error = $('[data-error]',element);
  error.textContent = '';
  submit.disabled = true;
  try {
    if (key === 'report') {
      const {report,format,from,to} = data;
      const response = await fetch(`/api/admin/reports/${report}.${format}?${params({from,to})}`,{credentials:'same-origin'});
      if (!response.ok) throw new Error((await response.json()).error || 'Could not export report.');
      const object = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = object;
      anchor.download = `${report}.${format}`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(object), 1000);
      dialog.close();
      return;
    }
    if (key === 'verify' || key === 'track') {
      const lookup = await api(key,{method:'POST',data});
      $('#lookup-result').innerHTML = `<div class="callout ${lookup.status === 'valid' ? 'good' : ''}"><strong>${escape(lookup.kind)}</strong>
        <p>${escape(lookup.reference || lookup.number)} · ${escape(titleCase(lookup.status))}</p>
        <span>${lookup.date ? 'Date ' + humanDate(lookup.date) : ''}</span>${lookup.preview ? '<p>Sample record from the preview environment.</p>' : ''}</div>`;
      return;
    }
    const [prefix, suffix] = recordForms[key] || [];
    const endpoint = key === 'admin-chat-send' ? 'admin/chat/' + encodeURIComponent(data.id) : simpleForms[key] || prefix + '/' + encodeURIComponent(data instanceof FormData ? data.get('id') : data.id) + '/' + suffix;
    if (key === 'office-login') data.office = true;
    const result = await api(endpoint,{method:'POST', data});
    if (['login','office-login'].includes(key)) {
      state.user = result.user;
      state.public = await api('public');
      navigate(staff() ? 'admin' : 'portal');
      return;
    }
    if (key === 'recovery') {
      element.reset();
      if (result.preview_token) openDialog('Password Reset Preview',`<p>${escape(result.message)}</p>${action('Use sample reset link','reset?' + params({token:result.preview_token}))}`);
      else toast(result.message);
      return;
    }
    if (key === 'reset') {
      navigate('login');
      toast('Password updated.');
      return;
    }
    if (key === 'enquiry') { element.reset(); toast('Your enquiry was recorded.'); return; }
    if (key === 'account-new') {
      history.replaceState(null,'',route('admin/accounts'));
      await render(false);
      openDialog('Member Account Created',`<p>Share the user ID and temporary password privately with the member.</p>
        <p>User ID <code>${escape(result.id)}</code></p><p>Registered email ${escape(result.email)}</p>`);
      return;
    }
    if (key === 'chat-send' || key === 'admin-chat-send') {
      navigate(key === 'chat-send' ? 'portal/chat' : 'admin/chat?' + params({member:data.id}));
      return;
    }
    if (key === 'staff-new') {
      dialog.close();
      await render(false);
      openDialog('Office Account Created',`<p>Authenticator setup key</p><p class="callout verified">${escape(result.authenticator_key)}</p>`);
      return;
    }
    if (dialog.open) dialog.close();
    if (['settings','content-save','notices-import'].includes(key)) state.public = await api('public');
    toast(result.message || 'Changes saved.');
    await render(false);
  } catch (problem) {
    error.textContent = problem.message;
    if (key === 'verify' || key === 'track') $('#lookup-result').textContent = '';
  } finally {
    submit.disabled = false;
  }
}

async function render(scroll = true) {
  const stamp = ++state.routeVersion;
  const [path = '', queryString = ''] = location.hash.slice(2).split('?');
  const [page = '', sub = ''] = path.split('/');
  if (state.user?.role === 'advocate' && !(page === 'notices' || (page === 'portal' && portalPages.some(([id]) => id === sub)))) {
    return navigate('portal');
  }
  const query = Object.fromEntries(new URLSearchParams(queryString));
  if (scroll) {
    if (dialog.open) dialog.close();
    window.scrollTo(0,0);
  }
  renderChrome(page,sub);
  document.title = page ? `${publicPages[page] || (page === 'admin' ? 'Office Dashboard' : page === 'portal' ? 'Advocate Portal' : titleCase(page.replaceAll('-',' ')))} | ${institutionName()}` : `${institutionName()} | Member Services`;
  try {
    if (['register','login','office-login','recover','reset'].includes(page)) authView(page);
    else if (page === 'portal' || page === 'admin') await dashboardView(page === 'admin',sub,query);
    else await publicView(page,sub,query);
    if (scroll && stamp === state.routeVersion && page) main.focus({preventScroll:true});
  } catch (problem) {
    if (stamp === state.routeVersion) pageShell('Unable to load this page','',empty(problem.message) + link('Return home',''));
  }
}
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { dataset } = button;
  try {
    if ('close' in dataset) dialog.close();
    if ('menu' in dataset) button.setAttribute('aria-expanded',$('#primary-nav').classList.toggle('open'));
    if ('search' in dataset) searchDialog();
    if ('font' in dataset) {
      const big = document.documentElement.style.fontSize === '112%';
      document.documentElement.style.fontSize = big ? '' : '112%';
      button.setAttribute('aria-pressed',!big);
    }
    if ('contrast' in dataset) {
      const high = document.documentElement.dataset.contrast === 'high';
      document.documentElement.dataset.contrast = high ? '' : 'high';
      button.setAttribute('aria-pressed',!high);
    }
    if ('print' in dataset) window.print();
    if ('logout' in dataset) {
      await api('auth/logout',{method:'POST',data:{}});
      state.user = null;
      state.dashboard = null;
      state.public = await api('public');
      navigate('');
    }
    if ('open' in dataset) await showAction(dataset.open,dataset.id);
  } catch (problem) {
    button.disabled = false;
    toast(problem.message);
  }
});
document.addEventListener('input',(event) => {
  if (!event.target.matches('[data-table-filter]')) return;
  const query = event.target.value.toLowerCase();
  for (const tr of main.querySelectorAll('tbody tr')) tr.hidden = !tr.textContent.toLowerCase().includes(query);
});
document.addEventListener('submit',(event) => {
  const { dataset } = event.target;
  if ('searchForm' in dataset) {
    event.preventDefault();
    searchDialog(new FormData(event.target).get('q'));
  }
  if (dataset.publicFilter) {
    event.preventDefault();
    navigate(dataset.publicFilter + '?' + params(Object.fromEntries(new FormData(event.target))));
  }
  if (dataset.form) {
    event.preventDefault();
    void submitPortal(event);
  }
});
window.addEventListener('hashchange',() => { if (state.public) void render(); });
Promise.all([api('public'),api('session')]).then(([publicData,session]) => {
  state.public = publicData;
  state.user = session.user;
  return render();
}).catch((problem) => {
  renderChrome();
  main.innerHTML = `<div class="wrap loading"><h1>Service temporarily unavailable</h1><p>${escape(problem.message)}</p></div>`;
});
