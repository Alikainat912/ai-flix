import React, { useState } from 'react';
import * as tus from 'tus-js-client';
import { supabase } from './supabase';

export default function Studio({ onPublished }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [genre, setGenre] = useState('Original Cinema');
  const [description, setDescription] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const upload = async () => {
    if (!file || !title.trim()) { setMessage('Choose a video and enter its title.'); return; }
    const releaseYear = Number(year);
    if (!Number.isInteger(releaseYear) || releaseYear < 1888 || releaseYear > 2200) { setMessage('Enter a valid release year.'); return; }
    setBusy(true); setProgress(0); setMessage('Preparing secure upload…');
    try {
      const { data: init, error: initError } = await supabase.functions.invoke('create-stream-upload', { body: { fileSize: file.size, fileName: file.name, maxDurationSeconds: 14400 } });
      if (initError || !init?.uploadUrl || !init?.videoUid) throw new Error(init?.error || initError?.message || 'Could not prepare upload.');
      setMessage('Uploading… Keep AI FLIX open until complete.');
      await new Promise((resolve, reject) => {
        const job = new tus.Upload(file, {
          uploadUrl: init.uploadUrl,
          chunkSize: 50 * 1024 * 1024,
          retryDelays: [0, 1000, 3000, 5000, 10000, 20000],
          onError: reject,
          onProgress: (sent, total) => setProgress(Math.round(sent / total * 100)),
          onSuccess: resolve
        });
        job.start();
      });
      setMessage('Upload complete. Publishing film…');
      const { data, error } = await supabase.functions.invoke('publish-stream-video', { body: { videoUid: init.videoUid, title: title.trim(), description: description.trim(), year: releaseYear, genre: genre.trim(), posterUrl: posterUrl.trim() } });
      if (error || !data?.video) throw new Error(data?.error || error?.message || 'Uploaded, but publishing failed.');
      if (onPublished) onPublished(data.video);
      setMessage('Published successfully. Your film is now in the AI FLIX catalogue.');
      setFile(null); setTitle(''); setDescription(''); setPosterUrl(''); setProgress(100);
    } catch (error) { setMessage(error.message || 'Upload failed. Please try again.'); }
    finally { setBusy(false); }
  };

  return <section className="section" style={{ maxWidth: 850, margin: '0 auto' }}>
    <div className="eyebrow">AI FLIX CREATOR TOOLS</div>
    <h1 style={{ fontSize: 'clamp(30px, 5vw, 46px)', marginTop: 0 }}>Video Studio</h1>
    <p className="description">Upload your own films directly from your phone. Large files use resumable upload with automatic retry.</p>
    <div style={{ display: 'grid', gap: 14, background: '#14161d', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
      <label style={{ display: 'grid', gap: 8, color: '#ddd', fontSize: 13 }}>Video file<input type="file" accept="video/*,.mkv,.mov,.mp4,.webm" onChange={e => setFile(e.target.files?.[0] || null)} disabled={busy} /></label>
      {file && <p style={{ margin: 0, color: '#aaa', fontSize: 12 }}>{file.name} · {(file.size / 1048576).toFixed(1)} MB</p>}
      <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Film title" disabled={busy} />
      <input value={year} onChange={e => setYear(e.target.value)} type="number" placeholder="Release year" disabled={busy} />
      <input value={genre} onChange={e => setGenre(e.target.value)} placeholder="Genre" disabled={busy} />
      <input value={posterUrl} onChange={e => setPosterUrl(e.target.value)} placeholder="Poster image URL (optional)" disabled={busy} />
      <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Film description (optional)" rows={4} disabled={busy} />
      {busy && <div style={{ height: 8, background: '#30323a', borderRadius: 20, overflow: 'hidden' }}><div style={{ height: '100%', width: progress + '%', background: 'var(--red)' }} /></div>}
      {busy && <p style={{ margin: 0, color: '#ddd', fontSize: 13 }}>{progress}% uploaded</p>}
      {message && <p role="status" style={{ margin: 0, color: '#ddd', fontSize: 13, lineHeight: 1.6 }}>{message}</p>}
      <button className="primary" onClick={upload} disabled={busy || !file || !title.trim()}>{busy ? 'Uploading…' : 'Upload and Publish Film'}</button>
      <p style={{ margin: 0, color: '#858792', fontSize: 11, lineHeight: 1.6 }}>Only the AI FLIX administrator account can complete uploads. Keep this screen open during transfer. Cloudflare may need additional time to process the video.</p>
    </div>
  </section>;
}