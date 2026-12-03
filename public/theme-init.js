// Apply the saved theme before first paint to avoid a flash (kept out of index.html so the
// Content-Security-Policy can forbid inline scripts).
try {
  var t = localStorage.getItem('ascend.theme') || 'redblack';
  if (t === 'system') t = matchMedia('(prefers-color-scheme: light)').matches ? 'bluewhite' : 'redblack';
  document.documentElement.dataset.theme = t;
} catch (e) {}
