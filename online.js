/* Autentikasi dan sinkronisasi cloud Absensi Kelas Guru. */
(function () {
  'use strict';
  var cfg = window.ABSEN_SUPABASE || {};
  var root = document.getElementById('loginOnline');
  var form = document.getElementById('formLoginOnline');
  var msg = document.getElementById('loginPesan');
  var client = null, user = null, profile = null, timer = null, saving = false;
  function pesan(t, error) { if (msg) { msg.textContent = t; msg.style.color = error ? '#b42318' : 'inherit'; } }
  function siapKonfigurasi() { return cfg.url && cfg.anonKey && cfg.url.indexOf('GANTI-') < 0 && cfg.anonKey.indexOf('GANTI_') < 0; }
  function tampilLogin(on) { if (root) root.hidden = !on; document.body.classList.toggle('terkunci-online', on); }
  function status(t) { var el = document.getElementById('statusOnline'); if (el) el.textContent = t; }
  function tampilAkun() {
    var box = document.getElementById('akunOnline'); if (box) box.hidden = false;
    var nama = document.getElementById('akunNama'); if (nama) nama.textContent = (profile && profile.full_name) || user.email;
    status('● Terhubung ke database online');
  }
  async function muatData() {
    var r = await client.from('app_state').select('data,updated_at').eq('user_id', user.id).maybeSingle();
    if (r.error) throw r.error;
    var marker = 'absen-cloud-version-' + user.id;
    var version = r.data ? String(r.data.updated_at) : 'baru';
    if (sessionStorage.getItem(marker) !== version) {
      if (r.data && r.data.data) localStorage.setItem('absensi-kelas-guru-v1', JSON.stringify(r.data.data));
      else localStorage.removeItem('absensi-kelas-guru-v1');
      sessionStorage.setItem(marker, version);
      if (!sessionStorage.getItem('absen-cloud-reloaded-' + user.id)) { sessionStorage.setItem('absen-cloud-reloaded-' + user.id, '1'); location.reload(); }
    }
  }
  async function simpanSekarang(data) {
    if (!user || !client || saving) return;
    saving = true; status('Menyinkronkan…');
    try {
      var r = await client.from('app_state').upsert({ user_id: user.id, school_id: profile.school_id, data: data, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (r.error) throw r.error;
      status('● Tersimpan online');
    } catch (e) { status('! Gagal sinkron: ' + (e.message || 'periksa koneksi')); console.error(e); }
    finally { saving = false; }
  }
  window.__onlineSave = function (data) {
    if (!user) return;
    clearTimeout(timer); timer = setTimeout(function () { simpanSekarang(data); }, 650);
  };
  window.__onlineUser = function () { return { user: user, profile: profile }; };
  async function masuk(session) {
    user = session.user;
    var p = await client.from('profiles').select('role,school_id,full_name,active').eq('id', user.id).single();
    if (p.error) throw p.error;
    profile = p.data;
    if (!profile.active) throw new Error('Akun dinonaktifkan. Hubungi kepala sekolah.');
    await muatData();
    tampilLogin(false); tampilAkun();
    // Reload agar seluruh modul aplikasi membaca data cloud terbaru.
    
  }
  async function mulai() {
    if (!siapKonfigurasi() || !window.supabase) {
      tampilLogin(true); pesan('Konfigurasi Supabase belum diisi. Ikuti PANDUAN-ONLINE-APK.md.', true); return;
    }
    client = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    var s = await client.auth.getSession();
    if (s.error) throw s.error;
    if (s.data.session) { await masuk(s.data.session); return; }
    tampilLogin(true);
  }
  if (form) form.addEventListener('submit', async function (e) {
    e.preventDefault(); if (!client) return pesan('Konfigurasi Supabase belum benar.', true);
    var b = form.querySelector('button[type=submit]'); b.disabled = true; pesan('Memeriksa akun…');
    try {
      var r = await client.auth.signInWithPassword({ email: document.getElementById('loginEmail').value.trim(), password: document.getElementById('loginPassword').value });
      if (r.error) throw r.error;
      await masuk(r.data.session);
    } catch (err) { pesan(err.message || 'Login gagal.', true); }
    finally { b.disabled = false; }
  });
  var out = document.getElementById('keluarAkun'); if (out) out.addEventListener('click', async function () { if (client) await client.auth.signOut(); location.reload(); });
  var lupa = document.getElementById('lupaPassword'); if (lupa) lupa.addEventListener('click', async function () {
    if (!client) return; var email = document.getElementById('loginEmail').value.trim(); if (!email) return pesan('Isi email terlebih dahulu.', true);
    var r = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); pesan(r.error ? r.error.message : 'Tautan pemulihan dikirim jika email terdaftar.', !!r.error);
  });
  document.addEventListener('DOMContentLoaded', function () { mulai().catch(function (e) { tampilLogin(true); pesan(e.message || 'Koneksi gagal.', true); }); });
})();
