const GeminiService = require('../services/geminiService');

const ChatController = {
  // POST /api/chat
  async kirim(req, res) {
    try {
      const hasil = await GeminiService.jawab(req.chatMessage);
      const data = { reply: hasil.reply, ditolak: hasil.ditolak };

      // Hanya untuk evaluasi (Tugas 13): sertakan model dan penggunaan token
      if (process.env.AI_DEBUG_USAGE === 'true') {
        data.meta = { model: hasil.model, usage: hasil.usage };
      }
      res.json({ success: true, data });
    } catch (err) {
      console.error('Gemini error:', err.message);

      let status = 502;
      let pesan = 'Layanan AI sedang tidak tersedia, coba lagi nanti.';

      if (err.kode === 'AI_NOT_CONFIGURED') {
        status = 503;
        pesan = 'Layanan AI belum dikonfigurasi (API key belum diatur). Hubungi admin aplikasi.';
      } else if (err.status === 429) {
        status = 429;
        pesan = 'Kuota AI sedang penuh, coba lagi sebentar lagi.';
      } else if (err.status === 503) {
        status = 503;
        pesan = 'Server AI sedang ramai, coba kirim ulang beberapa saat lagi.';
      } else if (err.status === 504) {
        status = 504;
        pesan = 'AI terlalu lama merespons, coba lagi.';
      } else if (err.status === 401 || err.status === 403) {
        status = 502;
        pesan = 'Layanan AI menolak akses (konfigurasi API key tidak valid). Hubungi admin aplikasi.';
      }

      res.status(status).json({ success: false, error: pesan });
    }
  },
};

module.exports = ChatController;
