// M3D AI VIDEO STORY ANALYZER — secure Gemini proxy for Vercel
// Set GEMINI_API_KEY in Vercel Project > Settings > Environment Variables.

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const MAX_FRAMES = 12;
const MAX_TOTAL_BASE64 = 3_500_000;

function json(res, status, data) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.send(JSON.stringify(data));
}

function safeText(value, fallback = 'Tidak dapat dipastikan dari frame yang tersedia.') {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  // Escape HTML because the existing dashboard renders analysis text into HTML templates.
  return value.trim().slice(0, 1800)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function normalizeAnalysis(data) {
  const fields = {
    overview: ['summary', 'mainTheme', 'genre', 'mood', 'storyMessage'],
    characterAnalysis: ['appearance', 'clothing', 'facialExpression', 'bodyLanguage', 'characterRole', 'relationship'],
    cinematicAnalysis: ['cameraShot', 'cameraAngle', 'cameraMovement', 'lighting', 'composition', 'atmosphere', 'visualStyle'],
    emotionAnalysis: ['progression', 'changes', 'peak'],
    storyDNA: ['mainCharacter', 'goal', 'conflict', 'obstacle', 'emotionalJourney', 'climax', 'resolution', 'moralMessage', 'coreStoryConcept']
  };
  const result = {};
  for (const [group, keys] of Object.entries(fields)) {
    if (!data[group] || typeof data[group] !== 'object') throw new Error(`Bagian ${group} tidak ditemukan.`);
    result[group] = {};
    for (const key of keys) result[group][key] = safeText(data[group][key]);
  }
  if (!Array.isArray(data.sceneBreakdown) || data.sceneBreakdown.length === 0) {
    throw new Error('AI tidak menghasilkan rincian scene.');
  }
  result.sceneBreakdown = data.sceneBreakdown.slice(0, 12).map((s, i) => ({
    sceneNumber: Number.isFinite(Number(s.sceneNumber)) ? Number(s.sceneNumber) : i + 1,
    timestamp: safeText(s.timestamp, 'Waktu tidak teridentifikasi'),
    visualDescription: safeText(s.visualDescription),
    action: safeText(s.action),
    characters: safeText(s.characters),
    emotion: safeText(s.emotion),
    location: safeText(s.location)
  }));
  result.analysisConfidence = safeText(data.analysisConfidence, 'Tidak dinilai.');
  result.evidenceNotes = safeText(data.evidenceNotes, 'Analisis didasarkan pada keyframe yang berhasil diekstrak.');
  return result;
}

module.exports = async function handler(req, res) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (req.method === 'GET') return json(res, 200, { configured: Boolean(apiKey), model: MODEL });
  if (req.method !== 'POST') return json(res, 405, { error: 'Metode tidak diizinkan.' });
  if (!apiKey) return json(res, 500, { error: 'GEMINI_API_KEY belum dipasang di Vercel Environment Variables.' });

  try {
    const body = req.body || {};
    const frames = Array.isArray(body.frames) ? body.frames : [];
    if (frames.length < 3 || frames.length > MAX_FRAMES) {
      return json(res, 400, { error: `Jumlah frame harus 3 sampai ${MAX_FRAMES}. Unggah ulang video jika perlu.` });
    }
    let totalSize = 0;
    const imageParts = [];
    for (let i = 0; i < frames.length; i++) {
      const frame = frames[i];
      if (!frame || typeof frame.dataUrl !== 'string' || !frame.dataUrl.startsWith('data:image/jpeg;base64,')) {
        return json(res, 400, { error: `Format frame ke-${i + 1} tidak valid.` });
      }
      const base64 = frame.dataUrl.split(',')[1] || '';
      totalSize += base64.length;
      if (!base64 || totalSize > MAX_TOTAL_BASE64) {
        return json(res, 413, { error: 'Ukuran frame terlalu besar. Coba video dengan durasi atau resolusi lebih kecil.' });
      }
      imageParts.push({ text: `KEYFRAME ${i + 1} — timestamp ${Number(frame.sec || 0).toFixed(1)} detik.` });
      imageParts.push({ inlineData: { mimeType: 'image/jpeg', data: base64 } });
    }

    const title = safeText(String(body.title || 'Video Referensi'), 'Video Referensi');
    const hint = safeText(String(body.topicHint || ''), 'Tidak ada konteks tambahan.');
    const meta = body.videoMeta || {};
    const prompt = `Anda adalah analis video profesional. Analisis hanya bukti visual yang benar-benar tampak pada ${frames.length} keyframe dari video "${title}". Durasi: ${Number(meta.durationSec || 0)} detik. Resolusi: ${String(meta.resolution || 'tidak diketahui')}. Konteks tambahan pengguna: ${hint}.

ATURAN WAJIB:
- Jangan mengarang nama, identitas, hubungan, lokasi, dialog, kejadian, atau motif yang tidak dapat dibuktikan dari gambar.
- Jika detail tidak terlihat, tulis "Tidak dapat dipastikan dari frame yang tersedia".
- Bedakan fakta visual dari interpretasi. Jangan mengubah topik tambahan pengguna menjadi fakta visual.
- Buat sceneBreakdown berdasarkan perubahan visual yang terlihat pada urutan timestamp. Jangan mengklaim ada gerakan di antara frame jika tidak tampak.
- Untuk kamera bergerak, audio, dialog, dan suara: jika tidak dapat diketahui dari gambar diam, nyatakan tidak dapat dipastikan.
- Bahasa Indonesia. Kembalikan JSON valid saja, tanpa markdown.

Struktur JSON wajib:
{
 "overview":{"summary":"","mainTheme":"","genre":"","mood":"","storyMessage":""},
 "sceneBreakdown":[{"sceneNumber":1,"timestamp":"","visualDescription":"","action":"","characters":"","emotion":"","location":""}],
 "characterAnalysis":{"appearance":"","clothing":"","facialExpression":"","bodyLanguage":"","characterRole":"","relationship":""},
 "cinematicAnalysis":{"cameraShot":"","cameraAngle":"","cameraMovement":"","lighting":"","composition":"","atmosphere":"","visualStyle":""},
 "emotionAnalysis":{"progression":"","changes":"","peak":""},
 "storyDNA":{"mainCharacter":"","goal":"","conflict":"","obstacle":"","emotionalJourney":"","climax":"","resolution":"","moralMessage":"","coreStoryConcept":""},
 "analysisConfidence":"","evidenceNotes":""
}

Untuk Story DNA, bila alur cerita tidak jelas dari keyframe, jelaskan keterbatasannya dan jangan membuat plot fiktif.`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
    const geminiResponse = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }, ...imageParts] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: 7000 }
      })
    });
    const geminiData = await geminiResponse.json().catch(() => ({}));
    if (!geminiResponse.ok) {
      const message = geminiData.error?.message || `Gemini API error ${geminiResponse.status}`;
      return json(res, 502, { error: `Gemini gagal memproses video: ${message}` });
    }
    const raw = geminiData.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    if (!raw) return json(res, 502, { error: 'Gemini tidak mengembalikan hasil analisis.' });
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
    const analysis = normalizeAnalysis(parsed);
    return json(res, 200, { analysis, model: MODEL, frameCount: frames.length });
  } catch (error) {
    console.error('M3D analyze function error:', error);
    return json(res, 500, { error: error.message || 'Terjadi kesalahan pada server analisis.' });
  }
};

