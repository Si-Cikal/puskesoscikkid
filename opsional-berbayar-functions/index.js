/**
 * E PUSKESOS — pengiriman WhatsApp otomatis saat nomor antrian dipanggil.
 *
 * Berjalan sebagai Cloud Function Firestore. Setiap kali status antrian berubah
 * menjadi "dipanggil" dan mode WhatsApp di pengaturan adalah 1 (otomatis oleh server),
 * fungsi ini mengirim pesan template lewat WhatsApp Business Cloud API.
 *
 * Template yang harus dibuat dan disetujui Meta terlebih dulu (kategori UTILITY):
 *
 *  panggilan_zoom (6 variabel):
 *    Halo {{1}}, nomor antrian {{2}} sudah dipanggil untuk layanan BPJS ({{3}}).
 *    Silakan gabung Zoom sekarang: {{4}}
 *    Meeting ID: {{5}}
 *    Kode sandi: {{6}}
 *    Puskesos Desa Cikulak Kidul
 *
 *  panggilan_loket (3 variabel):
 *    Halo {{1}}, nomor antrian {{2}} sudah dipanggil untuk layanan BPJS ({{3}}).
 *    Silakan menuju loket pelayanan BPJS, Puskesos Desa Cikulak Kidul.
 */
const { onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();

const WA_TOKEN = defineSecret('WA_TOKEN');       // token akses permanen dari Meta
const WA_PHONE_ID = defineSecret('WA_PHONE_ID'); // Phone Number ID pengirim
const TPL_ZOOM = 'panggilan_zoom';
const TPL_LOKET = 'panggilan_loket';
const LANG = 'id';
const GRAPH_VERSION = 'v20.0';

const pad = n => 'A' + String(n).padStart(3, '0');

// 0812... -> 62812..., 812... -> 62812..., +62 812... -> 62812...
function nomorWa(hp) {
  let d = String(hp || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (/^8\d{8,}$/.test(d)) d = '62' + d;
  return d.length >= 10 ? d : '';
}

// Nilai parameter template tidak boleh kosong dan tidak boleh berisi baris baru.
const param = t => ({ type: 'text', text: String(t || '-').replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, '   ').slice(0, 1000) });

function modeWa(ps) {
  if (ps.waMode != null) return Number(ps.waMode);
  return ps.waAuto ? 2 : 0;
}

exports.kirimWaPanggilan = onDocumentUpdated({
  document: 'antrian/{id}',
  region: 'asia-southeast2',
  secrets: [WA_TOKEN, WA_PHONE_ID],
}, async (event) => {
  const before = event.data.before.data();
  const after = event.data.after.data();
  const ref = event.data.after.ref;

  // Hanya saat transisi ke "dipanggil", bukan setiap pembaruan (mencegah kirim ganda).
  if (!after || after.status !== 'dipanggil' || (before && before.status === 'dipanggil')) return;

  const ps = (await db.collection('publik').doc('status').get()).data() || {};
  if (modeWa(ps) !== 1) return;

  const no = nomorWa(after.hp);
  if (!no) {
    await ref.update({ waStatus: 'gagal', waKet: 'Nomor HP tidak valid' });
    return;
  }

  const zoomOn = !!ps.zoomOn && /^https:\/\//.test(String(ps.zoomUrl || ''));
  const dasar = [after.nama, pad(after.nomor), after.layanan || 'BPJS'];
  const parameter = zoomOn
    ? [...dasar, ps.zoomUrl, ps.zoomId || '-', ps.zoomPw || '-'].map(param)
    : dasar.map(param);

  const body = {
    messaging_product: 'whatsapp',
    to: no,
    type: 'template',
    template: {
      name: zoomOn ? TPL_ZOOM : TPL_LOKET,
      language: { code: LANG },
      components: [{ type: 'body', parameters: parameter }],
    },
  };

  try {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${WA_PHONE_ID.value()}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${WA_TOKEN.value()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (json.error && json.error.message) || `HTTP ${res.status}`;
      await ref.update({ waStatus: 'gagal', waKet: msg.slice(0, 200) });
      console.error('WhatsApp gagal', after.id, msg);
      return;
    }
    await ref.update({
      waStatus: 'terkirim',
      waId: (json.messages && json.messages[0] && json.messages[0].id) || '',
      waSentAt: admin.firestore.FieldValue.serverTimestamp(),
      waKet: '',
    });
  } catch (err) {
    await ref.update({ waStatus: 'gagal', waKet: String(err.message || err).slice(0, 200) });
    console.error('WhatsApp error', after.id, err);
  }
});

/* ===== Pendaftaran antrian warga (nomor dan kuota diatur di server) ===== */
const LAY_DEFAULT = ['Ubah data peserta', 'Daftar BPJS mandiri', 'Pindah faskes', 'Aktivasi Mobile JKN', 'Update data keluarga', 'Aktivasi BPJS PBI', 'Lainnya'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

// Tanggal dan jam menurut zona waktu Jakarta (WIB), bukan zona server.
function waktuJakarta(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map(x => [x.type, x.value]));
  return {
    tgl: `${p.year}-${p.month}-${p.day}`,
    jam: `${p.hour}:${p.minute}`,
    hari: new Date(Date.UTC(+p.year, +p.month - 1, +p.day)).getUTCDay(),
  };
}

const bersih = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

exports.daftarAntrian = onCall({ region: 'asia-southeast2' }, async (req) => {
  const d = req.data || {};
  const ps = (await db.collection('publik').doc('status').get()).data() || {};

  // Aturan pendaftaran dari pengaturan petugas
  if (ps.aqBuka === false) {
    throw new HttpsError('failed-precondition', 'Pendaftaran antrian sedang ditutup oleh petugas.');
  }
  const w = waktuJakarta();
  if (ps.batas) {
    const hariSet = ps.hari != null ? +ps.hari : 2;
    const mulai = ps.mulai || '08:00', selesai = ps.selesai || '12:00';
    if (w.hari !== hariSet) {
      throw new HttpsError('failed-precondition', 'Pendaftaran antrian hanya dibuka pada hari ' + HARI[hariSet] + '.');
    }
    if (w.jam < mulai || w.jam >= selesai) {
      throw new HttpsError('failed-precondition', 'Pendaftaran antrian dibuka pukul ' + mulai + ' sampai ' + selesai + '.');
    }
  }

  // Validasi isi formulir
  const layList = Array.isArray(ps.layanan) && ps.layanan.length ? ps.layanan : LAY_DEFAULT;
  const nama = bersih(d.nama, 100), nik = bersih(d.nik, 16), alamat = bersih(d.alamat, 200);
  const desa = bersih(d.desa, 60), kec = bersih(d.kec, 60), hp = bersih(d.hp, 20);
  const layanan = bersih(d.layanan, 60), catatan = bersih(d.catatan, 200);
  if (d.setuju !== true) throw new HttpsError('invalid-argument', 'Persetujuan data pribadi belum dicentang.');
  if (!nama || !/^\d{16}$/.test(nik) || !alamat || !desa || hp.replace(/\D/g, '').length < 10 || !layList.includes(layanan)) {
    throw new HttpsError('invalid-argument', 'Data pendaftaran belum lengkap atau tidak valid.');
  }

  const counterRef = db.collection('counter').doc(w.tgl);
  const cariDup = db.collection('antrian').where('tgl', '==', w.tgl).where('nik', '==', nik).limit(1);
  const aqRef = db.collection('antrian').doc();

  // Transaksi: cek NIK ganda, naikkan nomor, dan cek kuota dalam satu langkah
  return db.runTransaction(async (t) => {
    const dup = await t.get(cariDup);
    if (!dup.empty) {
      throw new HttpsError('already-exists', 'NIK ini sudah terdaftar di antrian hari ini. Tidak bisa didaftarkan dua kali.');
    }
    const c = await t.get(counterRef);
    const n = (c.exists ? Number(c.data().n) || 0 : 0) + 1;
    const kuota = Number(ps.kuota) || 0;
    if (kuota > 0 && n > kuota) {
      throw new HttpsError('resource-exhausted', 'Kuota antrian hari ini sudah penuh. Silakan datang pada jadwal berikutnya.');
    }
    t.set(counterRef, { n });
    const data = {
      id: aqRef.id, tgl: w.tgl, jam: w.jam, nomor: n,
      nama, nik, alamat, desa, kec, hp, layanan, catatan,
      status: 'menunggu', persetujuan: true, waktuSetuju: new Date().toISOString(),
    };
    t.set(aqRef, data);
    return { id: aqRef.id, nomor: n };
  });
});
