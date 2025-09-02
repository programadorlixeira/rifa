(() => {
  const authBtn = document.getElementById('authBtn');
  const buyBtn = document.getElementById('buyBtn');
  const qtyBtns = document.querySelectorAll('.btn.qty');
  const minusBtn = document.getElementById('minusBtn');
  const plusBtn = document.getElementById('plusBtn');
  const qtyInput = document.getElementById('qtyInput');
  const soldCountEl = document.getElementById('soldCount');
  const remainingEl = document.getElementById('remaining');
  const progressBar = document.getElementById('progressBar');
  const purchaseResult = document.getElementById('purchaseResult');
  const numbersList = document.getElementById('numbersList');
  const totalEl = document.getElementById('total');
  const priceEl = document.getElementById('price');

  const modal = document.getElementById('authModal');
  const closeModal = document.getElementById('closeModal');
  const phoneInput = document.getElementById('phoneInput');
  const sendCodeBtn = document.getElementById('sendCodeBtn');
  const codeArea = document.getElementById('codeArea');
  const codeInput = document.getElementById('codeInput');
  const verifyBtn = document.getElementById('verifyBtn');
  const authMsg = document.getElementById('authMsg');

  let me = null;
  let priceCents = 30; // default, will sync with server

  const fmtBRL = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  function updateTotal() {
    const qty = Math.max(1, parseInt(qtyInput.value, 10) || 1);
    const total = (qty * priceCents) / 100;
    if (totalEl) totalEl.textContent = fmtBRL(total);
  }

  function setAuthUI() {
    if (me) {
      authBtn.textContent = 'Perfil';
      authBtn.onclick = () => { window.location.href = '/profile.html'; };
    } else {
      authBtn.textContent = 'Entrar';
      authBtn.onclick = () => { showModal(); };
    }
  }

  function showModal() {
    modal.hidden = false;
    codeArea.hidden = true;
    codeInput.value = '';
    phoneInput.focus();
  }
  function hideModal() { modal.hidden = true; }

  closeModal.onclick = hideModal;

  qtyBtns.forEach((b) => b.addEventListener('click', () => {
    qtyInput.value = b.dataset.qty;
    updateTotal();
  }));
  minusBtn.addEventListener('click', () => {
    const n = Math.max(1, (parseInt(qtyInput.value, 10) || 1) - 1);
    qtyInput.value = n;
    updateTotal();
  });
  plusBtn.addEventListener('click', () => {
    const n = Math.max(1, (parseInt(qtyInput.value, 10) || 1) + 1);
    qtyInput.value = n;
    updateTotal();
  });
  qtyInput.addEventListener('input', updateTotal);

  sendCodeBtn.addEventListener('click', async () => {
    const phone = (phoneInput.value || '').replace(/\D/g, '');
    if (!phone) { authMsg.textContent = 'Informe um telefone válido.'; return; }
    try {
      authMsg.textContent = 'Enviando...';
      await sendCode(phone);
      authMsg.textContent = 'Código enviado. Verifique seu SMS (simulado).';
      codeArea.hidden = false;
      codeInput.focus();
    } catch (e) {
      authMsg.textContent = 'Falha ao enviar código.';
    }
  });

  verifyBtn.addEventListener('click', async () => {
    const phone = (phoneInput.value || '').replace(/\D/g, '');
    const code = (codeInput.value || '').trim();
    if (!phone || !code) return;
    try {
      authMsg.textContent = 'Verificando...';
      me = await verifyCode(phone, code);
      setAuthUI();
      authMsg.textContent = 'Autenticado com sucesso!';
      setTimeout(hideModal, 400);
    } catch (e) {
      authMsg.textContent = 'Código inválido.';
    }
  });

  buyBtn.addEventListener('click', async () => {
    if (!me) { showModal(); return; }
    let qty = parseInt(qtyInput.value, 10);
    if (!Number.isFinite(qty) || qty < 1) qty = 1;
    buyBtn.disabled = true;
    buyBtn.textContent = 'Processando...';
    try {
      const res = await purchase(qty);
      numbersList.innerHTML = '';
      for (const n of res.numbers) {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.textContent = n;
        numbersList.appendChild(chip);
      }
      purchaseResult.hidden = false;
      buyBtn.textContent = 'Comprar aleatoriamente';
    } catch (e) {
      alert('Não foi possível concluir a compra (pode ter esgotado).');
      buyBtn.textContent = 'Comprar aleatoriamente';
    } finally {
      buyBtn.disabled = false;
    }
  });

  function updateStats(s) {
    soldCountEl.textContent = s.soldCount;
    remainingEl.textContent = s.remaining;
    const pct = Math.max(0, Math.min(100, (s.soldCount / s.total) * 100));
    progressBar.style.width = pct.toFixed(2) + '%';
  }

  async function init() {
    try { me = await getMe(); } catch {}
    setAuthUI();
    try {
      const s = await getStats();
      updateStats(s);
      if (typeof s.priceCents === 'number') {
        priceCents = s.priceCents;
        if (priceEl) {
          // Show price per number like 0,30
          const per = (priceCents / 100).toFixed(2).replace('.', ',');
          priceEl.textContent = per;
        }
      }
    } catch {}

    updateTotal();

    // Live updates via SSE
    try {
      const es = new EventSource('/api/stream');
      es.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === 'hello' || data.type === 'stats') {
            updateStats(data);
            if (typeof data.priceCents === 'number') {
              priceCents = data.priceCents;
              if (priceEl) {
                const per = (priceCents / 100).toFixed(2).replace('.', ',');
                priceEl.textContent = per;
              }
              updateTotal();
            }
          }
        } catch {}
      };
    } catch {}
  }

  init();
})();
