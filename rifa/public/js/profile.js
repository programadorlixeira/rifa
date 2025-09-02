(() => {
  const phoneLabel = document.getElementById('phoneLabel');
  const nameInput = document.getElementById('nameInput');
  const saveProfileBtn = document.getElementById('saveProfileBtn');
  const myNumbers = document.getElementById('myNumbers');
  const logoutBtn = document.getElementById('logoutBtn');
  const msg = document.getElementById('profileMsg');

  async function load() {
    let me = null;
    try { me = await getMe(); } catch {}
    if (!me) {
      window.location.href = '/';
      return;
    }
    phoneLabel.textContent = me.phone;
    nameInput.value = me.name || '';

    try {
      const data = await getMyNumbers();
      myNumbers.innerHTML = '';
      for (const n of data.numbers) {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.textContent = n;
        myNumbers.appendChild(chip);
      }
    } catch {}
  }

  saveProfileBtn.addEventListener('click', async () => {
    try {
      msg.textContent = 'Salvando...';
      await updateProfile(nameInput.value);
      msg.textContent = 'Dados salvos.';
    } catch {
      msg.textContent = 'Falha ao salvar.';
    }
  });

  logoutBtn.addEventListener('click', async () => {
    try { await logout(); } catch {}
    window.location.href = '/';
  });

  load();
})();

