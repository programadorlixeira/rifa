async function apiGet(path) {
  const res = await fetch(path, { credentials: 'include' });
  if (!res.ok) throw new Error('Request failed');
  return res.json();
}

async function apiPost(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body || {}),
  });
  if (!res.ok) {
    let err;
    try { err = await res.json(); } catch { err = { error: 'request_failed' }; }
    throw Object.assign(new Error(err.error || 'request_failed'), { details: err });
  }
  return res.json();
}

async function getMe() { return apiGet('/api/me'); }
async function sendCode(phone) { return apiPost('/api/send-code', { phone }); }
async function verifyCode(phone, code) { return apiPost('/api/verify-code', { phone, code }); }
async function logout() { return apiPost('/api/logout', {}); }
async function purchase(qty) { return apiPost('/api/purchase', { qty }); }
async function getStats() { return apiGet('/api/stats'); }
async function updateProfile(name) { return apiPost('/api/profile', { name }); }
async function getMyNumbers() { return apiGet('/api/my-numbers'); }

