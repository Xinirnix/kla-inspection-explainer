import './style.css';
const q = document.getElementById('q');
q.addEventListener('input', () => {
  const s = q.value.trim().toLowerCase();
  document.querySelectorAll('.term').forEach((el) => { el.style.display = !s || el.textContent.toLowerCase().includes(s) ? '' : 'none'; });
});
