// Apply the saved theme before first paint to avoid a flash (kept out of index.html so the
// Content-Security-Policy can forbid inline scripts).
try {
  var t = localStorage.getItem('ascend.theme') || 'midnight';
  if (t === 'redblack') t = 'midnight';
  if (t === 'system') t = matchMedia('(prefers-color-scheme: light)').matches ? 'bluewhite' : 'midnight';
  document.documentElement.dataset.theme = t;
} catch (e) {}
