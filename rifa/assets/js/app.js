// Simple local 'backend' using localStorage for demo purposes only.
// Notes: Replace with real backend + SMS + Pix integrations in production.

(function () {
  const PRICE = 0.35; // R$ 0,35 por número
  const CAMPAIGN_ID = "ps5-ou-5k";

  const fmtBRL = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  function sel(q, root = document) { return root.querySelector(q); }
  function all(q, root = document) { return Array.from(root.querySelectorAll(q)); }

  function loadState() {
    const raw = localStorage.getItem("rifa_state");
    if (!raw) return { user: null, carts: {}, purchases: [] };
    try { return JSON.parse(raw); } catch { return { user: null, carts: {}, purchases: [] }; }
  }
  function saveState(st) { localStorage.setItem("rifa_state", JSON.stringify(st)); }

  function ensureCart() {
    const st = loadState();
    if (!st.carts[CAMPAIGN_ID]) st.carts[CAMPAIGN_ID] = { qty: 10, numbers: [], amount: PRICE * 10, txid: makeTxid() };
    saveState(st);
    return st.carts[CAMPAIGN_ID];
  }

  function makeTxid() {
    return "TX" + Math.random().toString(36).slice(2, 12).toUpperCase();
  }

  // Pseudo SMS flow for demo
  function startPhoneLogin(phone) {
    const st = loadState();
    const code = ("" + Math.floor(100000 + Math.random() * 899999));
    st.pendingLogin = { phone, code, createdAt: Date.now() };
    saveState(st);
    alert("Código SMS (simulado): " + code);
  }
  function verifyPhoneCode(code) {
    const st = loadState();
    if (!st.pendingLogin) return false;
    if (st.pendingLogin.code === code) {
      const phone = st.pendingLogin.phone;
      st.user = st.user || {};
      st.user.id = st.user.id || ("U" + Math.random().toString(36).slice(2, 10));
      st.user.phone = phone;
      st.user.name = st.user.name || "";
      st.user.email = st.user.email || "";
      st.user.doc = st.user.doc || "";
      delete st.pendingLogin;
      saveState(st);
      return true;
    }
    return false;
  }
  function requireAuth(redirectIfMissing = true) {
    const st = loadState();
    if (!st.user && redirectIfMissing) {
      const ok = confirm("Você precisa fazer login por telefone para continuar. Fazer agora?");
      if (ok) showLoginModal();
    }
    return !!st.user;
  }
  function logout() {
    const st = loadState();
    st.user = null;
    saveState(st);
    location.href = "index.html";
  }

  // Very simplified Pix payload generator (EMVCo-style minimal, not certified)
  function emv(id, value) {
    const len = (value || "").length.toString().padStart(2, "0");
    return id + len + (value || "");
  }
  function crc16(str) {
    // CRC-16/CCITT-FALSE
    let crc = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        if (crc & 0x8000) crc = (crc << 1) ^ 0x1021; else crc <<= 1;
        crc &= 0xFFFF;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }
  function buildPixPayload({ pixKey, name, city, amount, txid, msg }) {
    // Merchant Account Information: GUI + Key + Description
    const gui = emv("00", "br.gov.bcb.pix");
    const key = emv("01", pixKey);
    const desc = msg ? emv("02", msg) : "";
    const mai = emv("26", gui + key + desc);
    const tx = emv("05", txid);
    const merchant = emv("59", (name || "Rifa")) + emv("60", (city || "SAO PAULO"));
    const amt = amount ? emv("54", amount.toFixed(2)) : "";
    const country = emv("58", "BR");
    const payload = emv("00", "01") + // Payload Format Indicator
                    emv("01", "12") + // Point of Initiation Method (dynamic)
                    mai +
                    merchant + country + amt +
                    emv("52", "0000") + // Merchant Category Code (default)
                    emv("53", "986") + // Currency BRL
                    emv("62", tx) +
                    "6304"; // CRC placeholder
    const crc = crc16(payload);
    return payload + crc;
  }

  // Optional naive QR render: draw squares based on string hash (placeholder, not a real QR)
  function drawPlaceholderQR(el, seed) {
    const size = 240, cells = 24; // 10px per cell
    const canvas = document.createElement("canvas");
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, size, size);
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    // Draw finder-like corners
    ctx.fillStyle = "#0f172a";
    const cell = size / cells;
    const squares = [ [1,1,6], [cells-7,1,6], [1,cells-7,6] ];
    squares.forEach(([x,y,w]) => { ctx.fillRect(x*cell, y*cell, w*cell, w*cell); ctx.fillStyle="#fff"; ctx.fillRect((x+1)*cell,(y+1)*cell,(w-2)*cell,(w-2)*cell); ctx.fillStyle="#0f172a"; ctx.fillRect((x+2)*cell,(y+2)*cell,(w-4)*cell,(w-4)*cell); });
    // Fill random pattern based on seed
    ctx.fillStyle = "#0f172a";
    for (let y=0; y<cells; y++) {
      for (let x=0; x<cells; x++) {
        const inFinder = (x<7&&y<7) || (x>cells-8&&y<7) || (x<7&&y>cells-8);
        if (inFinder) continue;
        if (rnd() > 0.6) ctx.fillRect(x*cell, y*cell, cell, cell);
      }
    }
    el.innerHTML = "";
    el.appendChild(canvas);
  }

  function updateYear() {
    const y = sel("#year"); if (y) y.textContent = new Date().getFullYear();
  }

  function moneyFromQty(qty) { return Math.max(1, qty) * PRICE; }

  function initIndex() {
    const qtyInput = sel("#qtyInput");
    const btnPlus = sel("#btnPlus");
    const btnMinus = sel("#btnMinus");
    const totalPrice = sel("#totalPrice");
    const btnComprar = sel("#btnComprar");
    const cart = ensureCart();

    if (qtyInput) qtyInput.value = cart.qty;
    if (totalPrice) totalPrice.textContent = fmtBRL(cart.amount);

    all(".pill").forEach(p => p.addEventListener("click", () => {
      const qty = parseInt(p.dataset.qty, 10);
      qtyInput.value = qty; onQtyChange();
    }));

    function onQtyChange() {
      const qty = Math.max(1, parseInt(qtyInput.value || "1", 10));
      const st = loadState();
      const cart = ensureCart();
      cart.qty = qty;
      cart.amount = moneyFromQty(qty);
      st.carts[CAMPAIGN_ID] = cart; saveState(st);
      totalPrice.textContent = fmtBRL(cart.amount);
    }

    if (btnPlus) btnPlus.addEventListener("click", () => { qtyInput.stepUp(); onQtyChange(); });
    if (btnMinus) btnMinus.addEventListener("click", () => { qtyInput.stepDown(); onQtyChange(); });
    if (qtyInput) qtyInput.addEventListener("input", onQtyChange);

    if (btnComprar) btnComprar.addEventListener("click", () => {
      // Simulate number allocation
      const st = loadState();
      const cart = ensureCart();
      const allocated = [];
      for (let i = 0; i < cart.qty; i++) {
        const n = Math.floor(Math.random() * 100000); // 00000 a 99999
        allocated.push(n.toString().padStart(5, "0"));
      }
      cart.numbers = allocated;
      cart.amount = moneyFromQty(cart.qty);
      cart.txid = makeTxid();
      st.carts[CAMPAIGN_ID] = cart; saveState(st);

      if (!requireAuth(false)) {
        showLoginModal(() => { location.href = "pagamento.html"; });
      } else {
        location.href = "pagamento.html";
      }
    });
  }

  function initPerfil() {
    const st = loadState();
    const box = sel("#profileBox");
    const myCampaigns = sel("#myCampaigns");
    const myNumbers = sel("#myNumbers");
    const btnEdit = sel("#btnEditProfile");
    const btnLogout = sel("#btnLogout");

    if (!st.user) { showLoginModal(() => location.reload()); return; }

    function renderProfile() {
      const u = loadState().user;
      box.innerHTML = `
        <div><div class="label">Nome</div><div>${u.name || '<span class="muted">Não informado</span>'}</div></div>
        <div><div class="label">Telefone</div><div>${u.phone}</div></div>
        <div><div class="label">E-mail</div><div>${u.email || '<span class="muted">Não informado</span>'}</div></div>
        <div><div class="label">Documento</div><div>${u.doc || '<span class="muted">Não informado</span>'}</div></div>
      `;
    }
    renderProfile();

    btnEdit?.addEventListener("click", () => {
      const st = loadState();
      const name = prompt("Seu nome:", st.user?.name || "");
      if (name === null) return;
      const email = prompt("Seu e-mail:", st.user?.email || "");
      if (email === null) return;
      const doc = prompt("Seu CPF:", st.user?.doc || "");
      if (doc === null) return;
      st.user.name = name; st.user.email = email; st.user.doc = doc; saveState(st); renderProfile();
    });

    btnLogout?.addEventListener("click", logout);

    // Render purchases
    const my = st.purchases.filter(p => p.userId === st.user.id);
    myCampaigns.innerHTML = my.length
      ? my.map(p => `<div class="row between"><div>${p.title}</div><div class="muted">${fmtBRL(p.amount)}</div></div>`).join("")
      : '<div class="muted">Você ainda não participou de nenhuma campanha.</div>';

    const allNumbers = my.flatMap(p => p.numbers);
    myNumbers.innerHTML = allNumbers.length
      ? allNumbers.map(n => `<span class="chip">${n}</span>`).join("")
      : '<div class="muted">Sem números no momento.</div>';
  }

  function initPagamento() {
    const st = loadState();
    if (!st.user) { showLoginModal(() => location.reload()); return; }
    const cart = st.carts[CAMPAIGN_ID];
    if (!cart || !cart.numbers?.length) { alert("Selecione seus números primeiro."); location.href = "index.html#campanha"; return; }

    const summary = sel("#paymentSummary");
    summary.innerHTML = `
      <div class="row between"><span>Campanha</span><strong>PS5 ou R$ 5.000</strong></div>
      <div class="row between"><span>Qtde de números</span><strong>${cart.qty}</strong></div>
      <div class="row between"><span>Números</span><strong>${cart.numbers.slice(0,6).join(', ')}${cart.numbers.length>6?'…':''}</strong></div>
      <div class="row between"><span>Total</span><strong>${fmtBRL(cart.amount)}</strong></div>
      <div class="row between"><span>TXID</span><code>${cart.txid}</code></div>
    `;

    const cfg = (window.APP_CONFIG || {});
    const pixParams = {
      pixKey: cfg.pixKey || "SUA-CHAVE-PIX-AQUI", // configure em assets/js/config.js
      name: cfg.merchantName || "RIFA PREMIADA",
      city: cfg.merchantCity || "SAO PAULO",
      amount: cart.amount,
      txid: cart.txid,
      msg: (cfg.pixMessagePrefix || "Rifa ") + CAMPAIGN_ID,
    };
    const payload = buildPixPayload(pixParams);
    const ta = sel("#pixCode");
    ta.value = payload;

    const qrBox = sel("#qrBox");
    // Placeholder QR using seeded noise, not scannable; replace with real QR lib in prod
    drawPlaceholderQR(qrBox, payload.split("").reduce((a,c)=>a+c.charCodeAt(0),0));

    sel("#btnCopyPix")?.addEventListener("click", async () => {
      await navigator.clipboard.writeText(ta.value);
      sel("#btnCopyPix").textContent = "Copiado!";
      setTimeout(() => sel("#btnCopyPix").textContent = "Copiar código", 1400);
    });
    sel("#btnRefreshPix")?.addEventListener("click", () => {
      const st = loadState();
      st.carts[CAMPAIGN_ID].txid = makeTxid();
      saveState(st);
      location.reload();
    });

    sel("#btnIpaid")?.addEventListener("click", () => {
      // Simulate confirmation: move cart to purchases
      const st = loadState();
      const cart = st.carts[CAMPAIGN_ID];
      st.purchases.push({
        id: "P" + Date.now(),
        userId: st.user.id,
        title: "PS5 ou R$ 5.000",
        numbers: cart.numbers,
        amount: cart.amount,
        txid: cart.txid,
        paidAt: new Date().toISOString(),
      });
      // Clear cart
      st.carts[CAMPAIGN_ID] = { qty: 10, numbers: [], amount: PRICE * 10, txid: makeTxid() };
      saveState(st);
      alert("Pagamento confirmado (simulado). Seus números foram vinculados ao seu perfil.");
      location.href = "perfil.html";
    });
  }

  function showLoginModal(onSuccess) {
    const modal = document.createElement("div");
    modal.innerHTML = `
      <div style="position:fixed;inset:0;background:#0f172a80;display:grid;place-items:center;z-index:9999;">
        <div class="card" style="width:min(520px, 92vw);">
          <h3>Entrar com telefone</h3>
          <div id="step1">
            <label class="muted">Telefone (com DDD)</label>
            <input id="loginPhone" type="tel" placeholder="(11) 99999-9999" style="width:100%;padding:10px;border:1px solid #cbd5e1;border-radius:8px;margin:6px 0 12px;"/>
            <button id="btnSendCode" class="btn">Enviar SMS</button>
            <button id="btnCancel" class="btn btn-ghost" style="float:right;">Cancelar</button>
            <p class="micro muted">SMS de verificação é simulado nesta demonstração.</p>
          </div>
          <div id="step2" style="display:none;">
            <label class="muted">Código recebido</label>
            <input id="loginCode" inputmode="numeric" maxlength="6" placeholder="000000" style="width:100%;padding:10px;border:1px solid #cbd5e1;border-radius:8px;margin:6px 0 12px;"/>
            <button id="btnVerify" class="btn">Validar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    const step1 = modal.querySelector("#step1");
    const step2 = modal.querySelector("#step2");
    modal.querySelector("#btnCancel").onclick = () => modal.remove();
    modal.querySelector("#btnSendCode").onclick = () => {
      const phone = modal.querySelector("#loginPhone").value.trim();
      if (!phone) return alert("Informe o telefone.");
      startPhoneLogin(phone);
      step1.style.display = "none"; step2.style.display = "block";
    };
    modal.querySelector("#btnVerify").onclick = () => {
      const code = modal.querySelector("#loginCode").value.trim();
      if (!code) return alert("Informe o código.");
      if (verifyPhoneCode(code)) { modal.remove(); onSuccess && onSuccess(); }
      else alert("Código inválido.");
    };
  }

  function wireNavProfile() {
    const st = loadState();
    const nav = document.getElementById("navPerfil");
    if (!nav) return;
    if (st.user) nav.textContent = "Olá, " + (st.user.name || st.user.phone);
  }

  // Boot per page
  document.addEventListener("DOMContentLoaded", () => {
    updateYear();
    wireNavProfile();
    const path = location.pathname.split("/").pop();
    if (path === "" || path === "index.html") initIndex();
    if (path === "perfil.html") initPerfil();
    if (path === "pagamento.html") initPagamento();
  });
})();
