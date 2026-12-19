// The browser and Unreal laptops share this URL. The desk needs no WebGL context.
if (new URLSearchParams(location.search).get('from') === 'venue') {
  void import('./research/desk')
} else {
  document.getElementById('loading')!.textContent = 'RESEARCHVAULT  /  VAULT 01'
  void import('./main')
}
