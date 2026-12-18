import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';

const STATUSES = [
  ['new', 'New Submission'],
  ['initial_screening', 'Initial Screening'],
  ['awaiting_documents', 'Awaiting Documents'],
  ['ready_for_founder_review', 'Ready for Founder Review'],
  ['under_review', 'Under Review'],
  ['accepted', 'Accepted'],
  ['on_hold', 'On Hold'],
  ['declined', 'Declined'],
  ['agreement_pending', 'Agreement Pending'],
  ['ready_to_publish', 'Ready to Publish'],
  ['published', 'Published']
];

const CRITERIA = [
  ['story', 'Story & originality', 25],
  ['direction', 'Direction & storytelling', 20],
  ['performance', 'Acting / performance', 15],
  ['visuals', 'Cinematography & visuals', 15],
  ['sound', 'Sound & editing', 10],
  ['impact', 'Overall impact & audience appeal', 15]
];

const blankReview = () => ({
  story: '', direction: '', performance: '', visuals: '', sound: '', impact: '', notes: ''
});

const styles = {
  page: { maxWidth: 1100, margin: '0 auto', padding: '48px 5% 80px', color: '#f4f4f6' },
  muted: { color: '#a8aab4', lineHeight: 1.7, fontSize: 13 },
  panel: { background: '#12141b', border: '1px solid #30323d', borderRadius: 12, padding: 20, marginTop: 18 },
  button: { border: 0, borderRadius: 7, padding: '11px 16px', background: '#e50920', color: '#fff', fontWeight: 700, cursor: 'pointer' },
  input: { width: '100%', boxSizing: 'border-box', background: '#0d0f15', border: '1px solid #383b46', borderRadius: 7, padding: 10, color: '#fff' },
  label: { display: 'grid', gap: 7, color: '#c9cad1', fontSize: 12, fontWeight: 600 }
};

export default function AdminSubmissions({ user }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [reviews, setReviews] = useState({});
  const [saving, setSaving] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: queryError } = await supabase
      .from('film_submissions')
      .select('*')
      .order('created_at', { ascending: false });
    if (queryError) {
      setError(queryError.message);
      setRows([]);
    } else {
      setRows(data || []);
      const next = {};
      (data || []).forEach(row => {
        const saved = row.review_scores || {};
        next[row.id] = {
          story: saved.story ?? '', direction: saved.direction ?? '',
          performance: saved.performance ?? '', visuals: saved.visuals ?? '',
          sound: saved.sound ?? '', impact: saved.impact ?? '',
          notes: row.review_notes || ''
        };
      });
      setReviews(next);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => rows.filter(row => {
    const matchesStatus = filter === 'all' || (row.status || 'new') === filter;
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || [
      row.film_title, row.title, row.filmmaker_name, row.filmmaker_email,
      row.reference_code, row.genre, row.filmmaker_country
    ].some(value => String(value || '').toLowerCase().includes(term));
    return matchesStatus && matchesSearch;
  }), [rows, filter, search]);

  const changeReview = (id, key, value) => {
    setReviews(current => ({ ...current, [id]: { ...(current[id] || blankReview()), [key]: value } }));
  };

  const saveReview = async row => {
    const review = reviews[row.id] || blankReview();
    const scores = {};
    for (const [key, , max] of CRITERIA) {
      const value = review[key] === '' ? null : Number(review[key]);
      if (value !== null && (!Number.isFinite(value) || value < 0 || value > max)) {
        setNotice('Each score must be between 0 and its maximum.');
        return;
      }
      scores[key] = value;
    }
    setSaving(row.id);
    setNotice('');
    const { error: updateError } = await supabase.from('film_submissions')
      .update({ review_scores: scores, review_notes: review.notes })
      .eq('id', row.id);
    if (updateError) setNotice('Could not save review: ' + updateError.message);
    else {
      setNotice('Review saved for ' + (row.film_title || row.title) + '.');
      await load();
    }
    setSaving('');
  };

  const changeStatus = async (row, status) => {
    setSaving(row.id);
    setNotice('');
    const { error: updateError } = await supabase.from('film_submissions')
      .update({ status }).eq('id', row.id);
    if (updateError) setNotice('Could not update status: ' + updateError.message);
    else {
      const label = STATUSES.find(item => item[0] === status)?.[1] || status;
      const emailStatuses = ['awaiting_documents', 'under_review', 'accepted', 'on_hold', 'declined', 'ready_to_publish', 'published'];
      if (emailStatuses.includes(status)) {
        const { error: emailError } = await supabase.functions.invoke('notify-film-submission', {
          body: { submissionId: row.id, status }
        });
        setNotice(emailError
          ? 'Status updated to ' + label + ', but the email could not be sent: ' + emailError.message
          : 'Status updated to ' + label + '. Filmmaker email notification processed.');
      } else {
        setNotice('Status updated to ' + label + '.');
      }
      await load();
    }
    setSaving('');
  };

  if (!user || user.email?.trim().toLowerCase() !== 'alikainat912@gmail.com') {
    return <section style={styles.page}><h1>Access restricted</h1><p style={styles.muted}>This review area is available only to the authorised AI FLIX administrator.</p></section>;
  }

  const totalScore = review => CRITERIA.reduce((sum, [key]) => sum + (review?.[key] === '' || review?.[key] == null ? 0 : Number(review[key])), 0);
  const scoreMaximum = CRITERIA.reduce((sum, item) => sum + item[2], 0);

  return <section style={styles.page}>
    <div style={{ color: '#ff5365', fontSize: 10, fontWeight: 800, letterSpacing: 2 }}>AI FLIX · PRIVATE ADMIN</div>
    <h1 style={{ fontSize: 'clamp(30px,5vw,48px)', margin: '10px 0' }}>Independent Cinema Review</h1>
    <p style={styles.muted}>Private filmmaker submissions. Review every film yourself before making the final decision. Submission does not itself grant distribution rights.</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '22px 0' }}>
      <div style={styles.panel}><strong>{rows.length}</strong><div style={styles.muted}>Total submissions</div></div>
      <div style={styles.panel}><strong>{rows.filter(row => ['new','initial_screening','awaiting_documents','ready_for_founder_review','under_review'].includes(row.status || 'new')).length}</strong><div style={styles.muted}>Awaiting review</div></div>
      <div style={styles.panel}><strong>{rows.filter(row => row.status === 'accepted').length}</strong><div style={styles.muted}>Accepted</div></div>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: 12, marginBottom: 18 }}>
      <label style={styles.label}>Search submissions<input style={styles.input} value={search} onChange={e => setSearch(e.target.value)} placeholder="Title, filmmaker or reference" /></label>
      <label style={styles.label}>Filter by status<select style={styles.input} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option>{STATUSES.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <div style={{ display: 'flex', alignItems: 'end' }}><button style={styles.button} onClick={load} disabled={loading}>Refresh submissions</button></div>
    </div>
    {notice && <p role="status" style={{ ...styles.muted, color: '#b5edc4' }}>{notice}</p>}
    {error && <div style={{ ...styles.panel, color: '#ff9ca7' }}>Could not load submissions: {error}<p style={styles.muted}>Check that your signed-in account is listed in the Supabase admins table and that the admin SELECT policy is enabled.</p></div>}
    {loading ? <p style={styles.muted}>Loading private submissions…</p> : !error && visible.length === 0 ? <div style={styles.panel}><h3>No submissions found</h3><p style={styles.muted}>There are no submissions matching this filter.</p></div> : <div style={{ display: 'grid', gap: 18 }}>
      {visible.map(row => {
        const review = reviews[row.id] || blankReview();
        const total = totalScore(review);
        return <article key={row.id} style={styles.panel}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
            <div><div style={{ color: '#ff5365', fontSize: 10, letterSpacing: 1.5, fontWeight: 800 }}>{row.reference_code || 'NO REFERENCE'}</div><h2 style={{ margin: '7px 0' }}>{row.film_title || row.title || 'Untitled submission'}</h2><p style={styles.muted}>{row.filmmaker_name || 'Unknown filmmaker'} · {row.filmmaker_email || 'No email'}</p></div>
            <span style={{ alignSelf: 'start', border: '1px solid #55402a', padding: '7px 10px', borderRadius: 5, color: '#f0cc8b', fontSize: 11 }}>{STATUSES.find(item => item[0] === (row.status || 'new'))?.[1] || row.status || 'New Submission'}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 12, marginTop: 18 }}>
            {[
              ['Production type', row.production_type], ['Format', row.format], ['Genre', row.genre],
              ['Runtime', row.runtime || row.duration], ['Language', row.language], ['Country', row.filmmaker_country || row.country],
              ['Year', row.year], ['Phone', row.filmmaker_phone], ['Submitted', row.created_at ? new Date(row.created_at).toLocaleString() : '']
            ].map(([label,value]) => <div key={label}><div style={{ color: '#858894', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</div><div style={{ marginTop: 5, fontSize: 13, overflowWrap: 'anywhere' }}>{value || '—'}</div></div>)}
          </div>
          <div style={{ marginTop: 18 }}><strong style={{ fontSize: 12 }}>Synopsis</strong><p style={{ ...styles.muted, whiteSpace: 'pre-wrap' }}>{row.synopsis || row.description || '—'}</p></div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
            {row.screening_url && <a href={row.screening_url} target="_blank" rel="noreferrer" style={{ color: '#ff6878' }}>Open private screening link ↗</a>}
            {row.poster_url && <a href={row.poster_url} target="_blank" rel="noreferrer" style={{ color: '#ff6878' }}>Open poster ↗</a>}
            {row.trailer_url && <a href={row.trailer_url} target="_blank" rel="noreferrer" style={{ color: '#ff6878' }}>Open trailer ↗</a>}
          </div>
          <div style={{ marginTop: 17, padding: 14, background: '#0d0f15', borderRadius: 8 }}>
            <strong style={{ fontSize: 12 }}>Rights & AI disclosure</strong>
            <p style={styles.muted}>Rights confirmed: {row.rights_confirmed ? 'Yes' : 'No'} · Review/privacy permission: {row.privacy_confirmed ? 'Yes' : 'No'}</p>
            <p style={styles.muted}>AI tools: {row.ai_tools || 'Not specified'}</p>
          </div>
          <div style={{ marginTop: 20 }}>
            <strong>Editorial scorecard <span style={{ color: '#a8aab4', fontSize: 11 }}>({total}/{scoreMaximum})</span></strong>
            <p style={styles.muted}>Scores guide your judgement; they do not automatically accept or reject a film. Rights and safety checks take priority.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: 12, marginTop: 12 }}>
              {CRITERIA.map(([key,label,max]) => <label key={key} style={styles.label}>{label} · max {max}<input style={styles.input} type="number" min="0" max={max} value={review[key]} onChange={e => changeReview(row.id,key,e.target.value)} /></label>)}
            </div>
            <label style={{ ...styles.label, marginTop: 14 }}>Private review notes<textarea style={{ ...styles.input, minHeight: 90, resize: 'vertical' }} value={review.notes} onChange={e => changeReview(row.id,'notes',e.target.value)} placeholder="Your assessment, rights follow-up, strengths and concerns…" /></label>
            <button style={{ ...styles.button, marginTop: 12 }} disabled={saving === row.id} onClick={() => saveReview(row)}>{saving === row.id ? 'Saving…' : 'Save scorecard'}</button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 12, borderTop: '1px solid #30323d', marginTop: 20, paddingTop: 18 }}>
            <label style={{ ...styles.label, minWidth: 220, flex: 1 }}>Submission decision / workflow status<select style={styles.input} value={row.status || 'new'} disabled={saving === row.id} onChange={e => changeStatus(row,e.target.value)}>{STATUSES.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </div>
        </article>;
      })}
    </div>}
  </section>;
}
