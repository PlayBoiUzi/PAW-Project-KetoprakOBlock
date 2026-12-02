// Membersihkan teks dari pengguna sebelum divalidasi dan disimpan
function bersihkan(nilai) {
  if (typeof nilai !== 'string') return '';
  return nilai
    .replace(/[\u0000-\u001F\u007F]/g, ' ') // karakter kontrol
    .replace(/<[^>]*>/g, '')                // tag HTML lengkap
    .replace(/[<>]/g, '')                   // sisa simbol < dan >
    .replace(/\s+/g, ' ')                   // rapikan spasi berlebih
    .trim();
}

module.exports = { bersihkan };
