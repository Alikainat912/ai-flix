import React, { useState } from 'react';
import * as tus from 'tus-js-client';
import { supabase } from './supabase';

const PENDING_KEY = 'aiflix_pending_stream_publish';

function readPending() {
  try {
    return typeof window !== 'undefined' ? JSON.parse(window.localStorage.getItem(PENDING_KEY) || 'null') : null;
  } catch { return null; }
}

export default function Studio({ onPublished }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [genre, setGenre] = useState('Original Cinema');
  const [contentType, setContentType] = useState('film');
  const [description, setDescription] = useState('');
  const [fullMovieTitle, setFullMovieTitle] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(readPending);
  const [existingUid, setExistingUid] = useState('');

  const publish = async (item) => {
    setBusy(true);
    setMessage('Checking Cloudflare processing and publishing…');
    try {
      const { data, error } = await supabase.functions.invoke('publish-stream-video', { body: item });
      if (error || !data?.video) {
        const status = error?.context?.status;
        if (status === 409 || data?.error?.toLowerCase?.().includes('still processing')) {
          setPending(item);
          setMessage('Your video is safely uploaded, but Cloudflare is still processing it. Wait a little, then tap “Retry publishing”. Do not upload the video again.');
          return;
        }
        throw new Error(data?.error || error?.message || 'Publishing failed. Your uploaded video has been kept for retry.');
      }
      if (onPublished) onPublished(data.video);
      setPending(null);
      try { window.localStorage.removeItem(PENDING_KEY); } catch {}
      setMessage(item.genre === 'Movie Clip' ? 'Published successfully. Your clip will appear in the Movie Clips section on the homepage.' : 'Published successfully. Your film is now in the AI FLIX catalogue.');
      setFile(null); setTitle(''); setDescription(''); setFullMovieTitle(''); setPosterUrl(''); setProgress(100);
    } catch (error) {
      setPending(item);
      setMessage((error.message || 'Publishing failed.') + ' Your uploaded video has been kept. Retry publishing; do not upload it again.');
    } finally {
      setBusy(false);
    }
  };

  const upload = async () => {
    if (!file || !title.trim()) { setMessage('Choose a video and enter its title.'); return; }
    if (pending) { setMessage('A video is already uploaded and waiting to publish. Retry publishing it first.'); return; }
    const releaseYear = Number(year);
    if (!Number.isInteger(releaseYear) || releaseYear < 1888 || releaseYear > 2200) { setMessage('Enter a valid release year.'); return; }
    setBusy(true); setProgress(0); setMessage('Preparing secure upload…');
    try {
      const { data: init, error: initError } = await supabase.functions.invoke('create-stream-upload', { body: { fileSize: file.size, fileName: file.name, maxDurationSeconds: contentType === 'clip' ? 60 : 14400 } });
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
      const item = { videoUid: init.videoUid, title: title.trim(), description: contentType === 'clip' && fullMovieTitle.trim() ? description.trim() + '\\nFULL_MOVIE_TITLE: ' + fullMovieTitle.trim() : description.trim(), year: releaseYear, genre: contentType === 'clip' ? 'Movie Clip' : genre.trim(), posterUrl: posterUrl.trim() };
      setPending(item);
      try { window.localStorage.setItem(PENDING_KEY, JSON.stringify(item)); } catch {}
      setProgress(100);
      setMessage('Upload complete. Checking whether Cloudflare has finished processing…');
      setBusy(false);
      await publish(item);
    } catch (error) {
      setMessage(error.message || 'Upload failed. Please try again.');
      setBusy(false);
    }
  };

  const retryPublish = () => {
    if (pending) publish(pending);
  };

  return <section className="section" style={{ maxWidth: 850, margin: '0 auto' }}>
    <div className="eyebrow">AI FLIX CREATOR TOOLS</div>
    <h1 style={{ fontSize: 'clamp(30px, 5vw, 46px)', marginTop: 0 }}>Video Studio</h1>
    <p className="description">Upload films and short movie clips directly from your phone. Clips are displayed in the Movie Clips section at the top of the homepage and are limited to 60 seconds.</p>
    <div style={{ display: 'grid', gap: 14, background: '#14161d', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
      <div style={{ display: 'grid', gap: 10, padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
        <strong style={{ color: '#fff', fontSize: 14 }}>Import existing Cloudflare video</strong>
        <p style={{ margin: 0, color: '#aaa', fontSize: 12, lineHeight: 1.5 }}>Use this for a video already uploaded and marked Ready in Cloudflare. It will not upload the file again.</p>
        <input value={existingUid} onChange={e => setExistingUid(e.target.value.trim())} placeholder="Cloudflare Video ID (UID)" disabled={busy} />
        <button className="primary" onClick={() => {
          if (!existingUid.trim() || !title.trim()) { setMessage('Enter the Cloudflare Video ID and film title first.'); return; }
          const releaseYear = Number(year);
          if (!Number.isInteger(releaseYear) || releaseYear < 1888 || releaseYear > 2200) { setMessage('Enter a valid release year.'); return; }
          publish({ videoUid: existingUid.trim(), title: title.trim(), description: contentType === 'clip' && fullMovieTitle.trim() ? description.trim() + '\\nFULL_MOVIE_TITLE: ' + fullMovieTitle.trim() : description.trim(), year: releaseYear, genre: contentType === 'clip' ? 'Movie Clip' : genre.trim(), posterUrl: posterUrl.trim() });
        }} disabled={busy || !existingUid.trim() || !title.trim()}>Import and publish existing video</button>
      </div>
      {pending && <div style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
        <p style={{ margin: '0 0 10px', color: '#ddd', fontSize: 13 }}>An uploaded video is waiting to be published. Retrying will not upload it again.</p>
        <button className="primary" onClick={retryPublish} disabled={busy}>{busy ? 'Checking…' : 'Retry publishing existing upload'}</button>
      </div>}
      <label style={{ display: 'grid', gap: 8, color: '#ddd', fontSize: 13 }}>Video file<input type="file" accept="video/*,.mkv,.mov,.mp4,.webm" onChange={e => setFile(e.target.files?.[0] || null)} disabled={busy || !!pending} /></label>
      {file && <p style={{ margin: 0, color: '#aaa', fontSize: 12 }}>{file.name} · {(file.size / 1048576).toFixed(1)} MB</p>}
      <label style={{ display: 'grid', gap: 8, color: '#ddd', fontSize: 13 }}>Content type
        <select value={contentType} onChange={e => { setContentType(e.target.value); if (e.target.value === 'clip') setGenre('Movie Clip'); else if (genre === 'Movie Clip') setGenre('Original Cinema'); }} disabled={busy || !!pending} style={{ minHeight: 44, padding: 10, color: '#f5f5f7', background: '#0d0f15', border: '1px solid #30323d', borderRadius: 6 }}>
          <option value="film">Full film / music video</option>
          <option value="clip">Movie clip (maximum 60 seconds)</option>
        </select>
      </label>
      <input value={title} onChange={e => setTitle(e.target.value)} placeholder={contentType === 'clip' ? 'Clip title (e.g. The Final Confrontation)' : 'Film title'} disabled={busy || !!pending} />
      <input value={year} onChange={e => setYear(e.target.value)} type="number" placeholder="Release year" disabled={busy || !!pending} />
      <input value={genre} onChange={e => setGenre(e.target.value)} placeholder="Genre" disabled={busy || !!pending || contentType === 'clip'} />
      {contentType !== 'clip' && <input value={posterUrl} onChange={e => setPosterUrl(e.target.value)} placeholder="Poster image URL (optional)" disabled={busy || !!pending} />}
      {contentType === 'clip' && <p style={{ margin: 0, color: '#999', fontSize: 12 }}>No cover upload needed. AI FLIX will generate the clip preview from the video itself.</p>}
      {contentType === 'clip' && <input value={fullMovieTitle} onChange={e => setFullMovieTitle(e.target.value)} placeholder="Full movie title (must match catalogue title)" disabled={busy || !!pending} />}
      <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder={contentType === 'clip' ? 'Short clip description (optional)' : 'Film description (optional)'} rows={4} disabled={busy || !!pending} />
      {busy && <div style={{ height: 8, background: '#30323a', borderRadius: 20, overflow: 'hidden' }}><div style={{ height: '100%', width: progress + '%', background: 'var(--red)' }} /></div>}
      {busy && <p style={{ margin: 0, color: '#ddd', fontSize: 13 }}>{progress}% uploaded</p>}
      {message && <p role="status" style={{ margin: 0, color: '#ddd', fontSize: 13, lineHeight: 1.6 }}>{message}</p>}
      <button className="primary" onClick={upload} disabled={busy || !!pending || !file || !title.trim()}>{busy ? 'Uploading…' : contentType === 'clip' ? 'Upload and Publish Clip' : 'Upload and Publish Film'}</button>
      <p style={{ margin: 0, color: '#858792', fontSize: 11, lineHeight: 1.6 }}>Only the AI FLIX administrator account can complete uploads. Keep this screen open during transfer. Cloudflare may need additional time to process the video.</p>
    </div>
  </section>;
}
