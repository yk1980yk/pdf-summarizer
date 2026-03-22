import pdfParse from 'pdf-parse/lib/pdf-parse.js';

const usageMap = new Map();

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = req.headers['x-forwarded-for'] || 'unknown';
  const today = new Date().toISOString().split('T')[0];
  const key = `${ip}-${today}`;
  const count = usageMap.get(key) || 0;

  if (count >= 3) {
    return res.status(429).json({ error: '1日の無料利用回数（3回）に達しました。明日また使えます。' });
  }

  usageMap.set(key, count + 1);

  try {
    // リクエストボディからbase64エンコードされたPDFを受け取る
    const { pdfBase64 } = req.body;
    if (!pdfBase64) {
      return res.status(400).json({ error: 'PDFファイルが必要です' });
    }

    // base64をバッファに変換
    const pdfBuffer = Buffer.from(pdfBase64, 'base64');

    let extractedText = '';
    let isImagePdf = false;

    // テキスト抽出を試みる
    try {
      const pdfData = await pdfParse(pdfBuffer);
      extractedText = pdfData.text.trim();
    } catch (e) {
      isImagePdf = true;
    }

    // テキストが少ない場合は画像PDFとして扱う
    if (extractedText.length < 100) {
      isImagePdf = true;
    }

    let summary = '';

    if (!isImagePdf) {
      // テキストPDFの場合：テキストをClaudeに送る
      summary = await summarizeText(extractedText);
    } else {
      // 画像PDFの場合：Claude Visionで読み込む
      summary = await summarizeImagePdf(pdfBase64);
    }

    const remaining = 3 - (count + 1);
    return res.status(200).json({ summary, remaining });

  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ error: '処理に失敗しました。もう一度お試しください。' });
  }
}

// テキストPDFの要約
async function summarizeText(text) {
  const prompt = `以下の議事録・文章を分析して、日本語で整理してください。

【出力形式】
## 概要
（2〜3文で全体をまとめる）

## 主な議題・内容
（箇条書きで3〜5項目）

## 決定事項
（箇条書き。なければ「なし」）

## アクションアイテム
（誰が何をするか。なければ「なし」）

【文章】
${text.slice(0, 8000)}`;

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  const data = await response.json();
  if (data.error) throw new Error(data.error.message);
  return data.content?.[0]?.text ?? '';
}

// 画像PDFの要約（Claude Vision）
async function summarizeImagePdf(pdfBase64) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: [
          {
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: pdfBase64,
            },
          },
          {
            type: 'text',
            text: `このPDFの内容を分析して、日本語で整理してください。

【出力形式】
## 概要
（2〜3文で全体をまとめる）

## 主な議題・内容
（箇条書きで3〜5項目）

## 決定事項
（箇条書き。なければ「なし」）

## アクションアイテム
（誰が何をするか。なければ「なし」）`,
          },
        ],
      }],
    }),
  });

  const data = await response.json();
  if (data.error) throw new Error(data.error.message);
  return data.content?.[0]?.text ?? '';
}