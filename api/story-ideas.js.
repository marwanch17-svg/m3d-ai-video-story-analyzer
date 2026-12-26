// M3D AI VIDEO STORY ANALYZER — Story Ideas Gemini endpoint for Vercel
// Keep GEMINI_API_KEY in Vercel Environment Variables. Never expose it in index.html.

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

function send(res, status, data) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.send(JSON.stringify(data));
}

function clean(value, max = 2500) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return send(res, 405, { error: 'Metode tidak diizinkan.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return send(res, 500, { error: 'GEMINI_API_KEY belum dipasang pada Vercel Environment Variables.' });
  }

  try {
    const body = req.body || {};
    const analysis = body.analysis || {};
    const overview = analysis.overview || {};
    const dna = analysis.storyDNA || analysis.storyDna || {};
    const scenes = Array.isArray(analysis.sceneBreakdown) ? analysis.sceneBreakdown.slice(0, 8) : [];
    const characters = analysis.characterAnalysis || {};

    const count = Math.min(5, Math.max(3, Number.parseInt(body.count, 10) || 3));
    const originality = clean(body.originality, 80) || 'Preserve Core DNA';
    const title = clean(body.title, 120) || 'Video Referensi';
    const requestId = clean(body.requestId, 100) || String(Date.now());
    const avoid = Array.isArray(body.avoid) ? body.avoid.slice(0, 10).map(x =>
      `- ${clean(x.title, 150)} | ${clean(x.premise, 220)} | ${clean(x.conflict, 180)}`
    ).join('\n') : '';

    const evidence = `
Judul referensi: ${title}
Ringkasan: ${clean(overview.summary)}
Tema: ${clean(overview.mainTheme)}
Genre: ${clean(overview.genre)}
Mood: ${clean(overview.mood)}
Karakter utama: ${clean(dna.mainCharacter || characters.appearance)}
Tujuan: ${clean(dna.goal)}
Konflik: ${clean(dna.conflict)}
Hambatan: ${clean(dna.obstacle)}
Perjalanan emosi: ${clean(dna.emotionalJourney)}
Klimaks: ${clean(dna.climax)}
Resolusi: ${clean(dna.resolution)}
Pesan moral: ${clean(dna.moralMessage)}
Konsep inti: ${clean(dna.coreStoryConcept)}
Adegan terpilih:
${scenes.map((s, i) => `${i + 1}. ${clean(s.timestamp, 60)} — ${clean(s.visualDescription, 350)} Aksi: ${clean(s.action, 200)} Tokoh: ${clean(s.characters, 150)} Lokasi: ${clean(s.location, 120)}`).join('\n')}
`;

    const prompt = `Anda adalah penulis dan pengembang cerita profesional untuk M3D AI STUDIO.
Buat tepat ${count} ide cerita yang benar-benar baru dalam Bahasa Indonesia berdasarkan bukti dan Story DNA video referensi berikut.

DATA VIDEO:
${evidence}

MODE ORISINALITAS: ${originality}

ATURAN KREATIF:
- Setiap ide harus memiliki premis, konflik utama, karakter, dan arah akhir yang berbeda satu sama lain.
- Jangan hanya mengganti judul dari ide lama. Ubah situasi, pilihan tokoh, konflik, dan konsekuensi.
- Hindari kemiripan dengan ide-ide sebelumnya berikut:
${avoid || '- Belum ada ide sebelumnya.'}
- Preserve Core DNA: pertahankan tema, emosi, dan pola konflik inti, tetapi ciptakan kejadian dan plot baru.
- Reimagine: pertahankan satu atau dua unsur DNA utama, lalu ubah sudut pandang dan perkembangan konflik.
- Completely New Story: gunakan hanya inspirasi tematik umum; ciptakan premis, karakter, konflik, dan penyelesaian yang jauh berbeda.
- Jangan mengklaim detail yang tidak tampak di video sebagai fakta; ide cerita boleh bersifat fiksi baru.
- Jangan gunakan judul generik atau placeholder.
- Variasikan hasil setiap permintaan. ID permintaan unik: ${requestId}
- Kembalikan JSON valid saja, tanpa markdown, dengan format array:
[
  {
    "title": "",
    "genre": "",
    "premise": "",
    "logline": "",
    "mainCharacter": "",
    "conflict": "",
    "emotionalHook": "",
    "endingConcept": "",
    "moralMessage": ""
  }
]`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.9,
          maxOutputTokens: 5000
        }
      })
    });

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const detail = data.error && data.error.message ? data.error.message : `Gemini API error ${upstream.status}`;
      console.error('M3D story-ideas Gemini error:', detail);
      return send(res, 502, { error: `Gemini gagal membuat ide: ${detail}` });
    }

    const raw = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    if (!raw) return send(res, 502, { error: 'Gemini tidak mengembalikan teks ide cerita.' });

    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
    if (!Array.isArray(parsed) || parsed.length < 1) {
      return send(res, 502, { error: 'Format ide cerita dari Gemini tidak valid.' });
    }

    const ideas = parsed.slice(0, count).map(item => ({
      title: clean(item.title, 180),
      genre: clean(item.genre, 100),
      premise: clean(item.premise, 1200),
      logline: clean(item.logline, 1200),
      mainCharacter: clean(item.mainCharacter, 600),
      conflict: clean(item.conflict, 900),
      emotionalHook: clean(item.emotionalHook, 900),
      endingConcept: clean(item.endingConcept, 900),
      moralMessage: clean(item.moralMessage, 600)
    }));

    if (ideas.some(item => !item.title || !item.premise || !item.conflict)) {
      return send(res, 502, { error: 'Sebagian ide dari Gemini tidak lengkap. Tekan Generate sekali lagi.' });
    }

    return send(res, 200, { ideas, model: MODEL });
  } catch (error) {
    console.error('M3D story-ideas endpoint error:', error);
    return send(res, 500, { error: error.message || 'Kesalahan server saat membuat ide cerita.' });
  }
};

