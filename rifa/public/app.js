const soldEl = document.getElementById('sold');
const buyBtn = document.getElementById('buyBtn');
const totalPrice = document.getElementById('totalPrice');
const qtyInput = document.getElementById('quantity');
const minus = document.getElementById('minus');
const plus = document.getElementById('plus');
const presets = document.querySelectorAll('.presets .chip');
const result = document.getElementById('result');
const numbersBox = document.getElementById('numbers');
const authBtn = document.getElementById('authBtn');
const authDialog = document.getElementById('authDialog');
const phoneInput = document.getElementById('phone');
const codeArea = document.getElementById('codeArea');
const sendCodeBtn = document.getElementById('sendCode');
const verifyCodeBtn = document.getElementById('verifyCode');
const codeInput = document.getElementById('code');
const authMsg = document.getElementById('authMsg');

const PRICE = 0.30;

function formatBRL(n){
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function updateTotal(){
  const q = Math.max(1, Math.min(1000, Number(qtyInput.value||1)));
  qtyInput.value = q;
  totalPrice.textContent = `(total: ${formatBRL(q*PRICE)})`;
}
updateTotal();

minus?.addEventListener('click', ()=>{ qtyInput.stepDown(); updateTotal(); });
plus?.addEventListener('click', ()=>{ qtyInput.stepUp(); updateTotal(); });
qtyInput?.addEventListener('input', updateTotal);
presets.forEach(b => b.addEventListener('click', ()=>{ qtyInput.value = b.dataset.qtd; updateTotal(); }));

async function getJSON(url){ const r = await fetch(url); return r.json(); }
async function postJSON(url, data){
  const r = await fetch(url, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(data||{}) });
  return r.json();
}

// Auth flow
authBtn?.addEventListener('click', async ()=>{
  const me = await getJSON('/api/me');
  if (me.user) { location.href = '/perfil.html'; return; }
  authDialog.showModal();
});

sendCodeBtn?.addEventListener('click', async (e)=>{
  e.preventDefault();
  const phone = phoneInput.value.trim();
  if (!phone) return;
  const res = await postJSON('/api/signup-sms', { phone });
  if (res.ok){
    codeArea.hidden = false;
    authMsg.textContent = `Código enviado! (dev: ${res.devCode})`;
  } else {
    authMsg.textContent = res.error || 'Erro ao enviar código';
  }
});

verifyCodeBtn?.addEventListener('click', async (e)=>{
  e.preventDefault();
  const phone = phoneInput.value.trim();
  const code = codeInput.value.trim();
  if (!phone || !code) return;
  const res = await postJSON('/api/verify-sms', { phone, code });
  if (res.ok){
    authMsg.textContent = 'Verificado!';
    authDialog.close();
    authBtn.textContent = 'Minha conta';
    location.href = '/perfil.html';
  } else {
    authMsg.textContent = res.error || 'Código inválido';
  }
});

buyBtn?.addEventListener('click', async ()=>{
  const me = await getJSON('/api/me');
  if (!me.user){
    authDialog.showModal();
    return;
  }
  const quantity = Math.max(1, Math.min(1000, Number(qtyInput.value||1)));
  buyBtn.disabled = true; buyBtn.textContent = 'Processando…';
  try{
    const res = await postJSON('/api/purchase', { quantity });
    if (!res.ok) throw new Error(res.error || 'Falha na compra');
    numbersBox.innerHTML = '';
    res.numbers.forEach(n =>{
      const span = document.createElement('span');
      span.className = 'num-chip';
      span.textContent = n;
      numbersBox.appendChild(span);
    });
    result.hidden = false;
  }catch(err){
    alert(err.message);
  }finally{
    buyBtn.disabled = false; buyBtn.textContent = 'Comprar agora';
  }
});

// Live updates via SSE
try {
  const ev = new EventSource('/events');
  ev.addEventListener('stats', (e)=>{
    const d = JSON.parse(e.data);
    soldEl.textContent = String(d.sold);
  });
  ev.addEventListener('purchase', (e)=>{
    const d = JSON.parse(e.data);
    soldEl.textContent = String(d.sold);
  });
} catch(_) {}

// Initial stats
(async ()=>{
  try{
    const s = await getJSON('/api/stats');
    soldEl.textContent = String(s.sold);
  }catch(_){/* noop */}
})();

