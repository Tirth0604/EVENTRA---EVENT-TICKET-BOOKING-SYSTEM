// Applies the saved theme before first paint (a file, not inline, so the CSP needs no 'unsafe-inline').
try {
  if (localStorage.getItem('eventra-theme') === 'dark') document.documentElement.classList.add('dark');
} catch {
  /* storage blocked: keep the default theme */
}
