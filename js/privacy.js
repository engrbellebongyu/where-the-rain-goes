/* Where the rain goes: clears the items this site keeps in local storage (keys start with "wtrg-"). */
{
  const btn = document.getElementById('clearData');
  const msg = document.getElementById('clearMsg');
  btn.addEventListener('click', () => {
    let n = 0;
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('wtrg-')) keys.push(k);
      }
      keys.forEach((k) => { localStorage.removeItem(k); n++; });
      msg.textContent = n ? `Cleared ${n} saved item${n === 1 ? '' : 's'}. The site will start fresh on your next visit.` : 'There was nothing saved in this browser.';
    } catch (e) {
      msg.textContent = 'This browser is blocking local storage, so nothing was saved here in the first place.';
    }
  });
}
