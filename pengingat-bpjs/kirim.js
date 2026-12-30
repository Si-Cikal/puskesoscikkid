/**
 * E PUSKESOS - pengingat jadwal petugas BPJS.
 *
 * Dijalankan terjadwal (GitHub Actions) pada:
 *   - Senin 18.00 WIB  -> mengirim pengingat "besok Selasa"
 *   - Selasa 07.00 WIB -> mengirim pengingat "hari ini"
 *
 * Membaca jadwal dari publik/status.petugasBpjs.minggu dan token perangkat dari koleksi fcm.
 * Setiap pengiriman dicatat di pengingat_log agar tidak terkirim dua kali.
 *
 * Variabel lingkungan:
 *   FIREBASE_SERVICE_ACCOUNT  isi JSON akun layanan Firebase (rahasia GitHub)
 *   APP_URL                   alamat aplikasi, mis. https://puskesos.example.com/
 */
const WIB = 7 * 3600e3;
const BUL = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const ymd = d => d.toISOString().slice(0, 10);

/** Menentukan pengingat yang harus dikirim pada saat tertentu (ms), berdasarkan hari WIB. */
function tentukan(nowMs) {
  const w = new Date(nowMs + WIB);
  const dow = w.getUTCDay();
  if (dow === 1) return { jenis: 'senin', target: ymd(new Date(w.getTime() + 864e5)) };
  if (dow === 2) return { jenis: 'selasa', target: ymd(w) };
  return null;
}

function tglIndo(s) {
  const [y, m, d] = s.split('-').map(Number);
  return `Selasa, ${d} ${BUL[m]} ${y}`;
}

const NAMA = ['Dede Janudin', 'Tata Suminta', 'Alex Badrussoleh', 'Dhiya Romiz Albasith'];
const MULAI = Date.UTC(2026, 11, 29);

/** Posisi petugas [Operator 1, Antrian, Operator 2, Antrian]; digilir jika admin belum menyimpan jadwal. */
function petugasMinggu(c, target) {
  if (c && c.versi === 2 && c.minggu) return (c.minggu.find(x => x.tgl === target) || {}).p || [];
  const k = (Date.parse(target) - MULAI) / (7 * 864e5);
  if (!Number.isInteger(k) || k < 0) return [];
  return NAMA.map((_, i) => NAMA[(i - k % 4 + 4) % 4]);
}

/** Isi pesan notifikasi (data saja, agar tampil sekali di HP). */
function pesan(jenis, target, petugas, jadwal, op2) {
  const antri = [petugas[1], petugas[3]].filter(Boolean).join(' & ');
  const nama = [['Operator BPJS 1', petugas[0]], [op2 ? 'Operator BPJS 2' : 'Operator BPJS 2 (jika ramai)', petugas[2]], ['Daftar antrian', antri]]
    .filter(x => x[1]).map(x => `${x[0]}: ${x[1]}`).join('; ');
  if (jenis === 'senin') {
    return {
      title: '🔔 Besok pelayanan BPJS',
      body: `Petugas BPJS besok, ${tglIndo(target)}: ${nama}. Jadwal: ${jadwal}. Siapkan KTP dan KK asli.`,
    };
  }
  return {
    title: '🔔 Hari ini pelayanan BPJS',
    body: `Petugas BPJS hari ini: ${nama}. Jadwal: ${jadwal}. Ambil nomor antrian lewat aplikasi.`,
  };
}

/** Workflow dimulai 30 menit lebih awal (GitHub sering terlambat), lalu menunggu sampai jam kirim. */
function jedaMs(nowMs) {
  const w = new Date(nowMs + WIB);
  const jam = w.getUTCDay() === 1 ? 18 : 7;
  const sisa = Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), jam) - w.getTime();
  return sisa > 0 && sisa <= 3600e3 ? sisa : 0;
}

async function main(nowMs = Date.now()) {
  const t = tentukan(nowMs);
  if (!t) { console.log('Hari ini bukan jadwal pengingat.'); return; }

  await new Promise(r => setTimeout(r, jedaMs(nowMs)));

  const admin = require('firebase-admin');
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  const db = admin.firestore();

  const logId = `${t.target}_${t.jenis}`;
  const logRef = db.collection('pengingat_log').doc(logId);
  if ((await logRef.get()).exists) { console.log('Sudah dikirim sebelumnya:', logId); return; }

  const st = (await db.collection('publik').doc('status').get()).data() || {};
  const petugas = petugasMinggu(st.petugasBpjs, t.target);
  if (!petugas.some(Boolean)) { console.log('Belum ada petugas terjadwal untuk', t.target); return; }

  const { title, body } = pesan(t.jenis, t.target, petugas, st.jadwal || 'Selasa pukul 08.00 sampai 12.00 WIB', st.op2Tgl === t.target);
  const link = (process.env.APP_URL || 'https://localhost/') + '#antrian';

  const tokens = (await db.collection('fcm').get()).docs.map(d => d.id);
  let ok = 0, gagal = 0;
  for (let i = 0; i < tokens.length; i += 500) {
    const potong = tokens.slice(i, i + 500);
    const res = await admin.messaging().sendEachForMulticast({
      tokens: potong,
      data: { title, body, link },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    });
    res.responses.forEach((r, k) => {
      if (r.success) { ok++; return; }
      gagal++;
      const kode = (r.error && r.error.code) || '';
      if (/registration-token-not-registered|invalid-argument/.test(kode)) db.collection('fcm').doc(potong[k]).delete().catch(() => {});
    });
  }
  await logRef.set({ dikirim: new Date().toISOString(), berhasil: ok, gagal, jenis: t.jenis, target: t.target });
  console.log(`Pengingat ${t.jenis} untuk ${t.target}: berhasil ${ok}, gagal ${gagal}`);
}

module.exports = { tentukan, pesan, tglIndo, jedaMs };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
