import { useState, useRef } from 'react';

export default function App() {
  const [file,      setFile]      = useState(null);
  const [summary,   setSummary]   = useState('');
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');
  const [remaining, setRemaining] = useState(3);
  const [copied,    setCopied]    = useState(false);
  const inputRef = useRef(null);

  const handleFileChange = (e) => {
    const f = e.target.files[0];
    if (f && f.type === 'application/pdf') {
      setFile(f);
      setError('');
      setSummary('');
    } else {
      setError('PDFファイルを選択してください');
    }
  };

  const handleSummarize = async () => {
    if (!file) {
      setError('PDFファイルを選択してください');
      return;
    }
    setLoading(true);
    setError('');
    setSummary('');

    try {
      // FileをBase64に変換
      const base64 = await fileToBase64(file);

      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pdfBase64: base64 }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '処理に失敗しました');
      setSummary(data.summary);
      setRemaining(data.remaining);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fileToBase64 = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: '2rem 1rem' }}>
      <h1 style={{ fontSize: 22, fontWeight: 500, marginBottom: 4 }}>
        PDF議事録まとめツール
      </h1>
      <p style={{ fontSize: 14, color: '#666', marginBottom: 8 }}>
        PDFをアップするだけでAIが議事録を自動整理します
      </p>
      <p style={{
        fontSize: 12,
        color: remaining <= 1 ? '#e74c3c' : '#999',
        marginBottom: 24,
      }}>
        今日の残り回数：{remaining} / 3回
      </p>

      {/* アップロードエリア */}
      <div
        onClick={() => inputRef.current.click()}
        style={{
          border: `2px dashed ${file ? '#2d2d2d' : '#ddd'}`,
          borderRadius: 12, padding: '40px 20px',
          textAlign: 'center', cursor: 'pointer',
          marginBottom: 20, transition: 'border-color .15s',
          background: file ? '#f8f8f8' : '#fff',
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
        {file ? (
          <>
            <p style={{ fontSize: 16, fontWeight: 500, margin: '0 0 4px' }}>
              {file.name}
            </p>
            <p style={{ fontSize: 12, color: '#999', margin: 0 }}>
              {(file.size / 1024).toFixed(0)} KB
            </p>
          </>
        ) : (
          <>
            <p style={{ fontSize: 14, color: '#666', margin: '0 0 4px' }}>
              クリックしてPDFを選択
            </p>
            <p style={{ fontSize: 12, color: '#bbb', margin: 0 }}>
              テキストPDF・スキャンPDF両対応
            </p>
          </>
        )}
      </div>

      {/* 要約ボタン */}
      <button
        onClick={handleSummarize}
        disabled={loading || !file}
        style={{
          width: '100%', padding: '12px 0',
          background: loading || !file ? '#ccc' : '#2d2d2d',
          color: '#fff', border: 'none', borderRadius: 8,
          fontSize: 14, fontWeight: 500,
          cursor: loading || !file ? 'not-allowed' : 'pointer',
        }}
      >
        {loading ? '解析中...' : '議事録をまとめる'}
      </button>

      {error && (
        <p style={{ color: '#c0392b', fontSize: 13, marginTop: 12 }}>{error}</p>
      )}

      {/* 結果表示 */}
      {summary && (
        <div style={{
          marginTop: 32, border: '1px solid #eee',
          borderRadius: 10, padding: '20px',
          background: '#fff',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <span style={{ fontSize: 13, color: '#666' }}>まとめ結果</span>
            <button
              onClick={handleCopy}
              style={{
                padding: '4px 14px', fontSize: 12,
                border: '1px solid #ddd', borderRadius: 12,
                background: copied ? '#e8f5e9' : '#fff',
                color: copied ? '#2e7d32' : '#666',
                cursor: 'pointer',
              }}
            >
              {copied ? 'コピー済み' : 'コピー'}
            </button>
          </div>
          <div style={{
            fontSize: 14, lineHeight: 1.8,
            whiteSpace: 'pre-wrap', color: '#333',
          }}>
            {summary}
          </div>
        </div>
      )}
    </div>
  );
}