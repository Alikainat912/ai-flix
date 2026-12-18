import React, { useState } from 'react';
import { supabase } from './supabase';

const initial = {
  filmmaker_name: '', email: '', phone: '', film_title: '', production_type: 'Traditional',
  format: 'Short Film', genre: '', runtime: '', language: '', country: '', year: '',
  synopsis: '', screening_url: '', poster_url: '', trailer_url: '', ai_tools: '',
  rights_confirmed: false, privacy_confirmed: false
};

export default function SubmitFilm() {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [reference, setReference] = useState('');

  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setMessage(''); setReference('');
    const submissionId = crypto.randomUUID();
    const referenceCode = 'AIF-' + submissionId.replaceAll('-', '').slice(0, 10).toUpperCase();
    const payload = {
      id: submissionId,
      reference_code: referenceCode,
      filmmaker_name: form.filmmaker_name.trim(),
      filmmaker_email: form.email.trim().toLowerCase(),
      filmmaker_phone: form.phone.trim(),
      title: form.film_title.trim(), // legacy NOT NULL column in the existing Supabase table
      film_title: form.film_title.trim(),
      production_type: form.production_type,
      format: form.format,
      genre: form.genre,
      runtime: form.runtime,
      language: form.language,
      filmmaker_country: form.country,
      year: form.year,
      synopsis: form.synopsis.trim(),
      screening_url: form.screening_url.trim(),
      poster_url: form.poster_url.trim(),
      trailer_url: form.trailer_url.trim(),
      ai_tools: form.ai_tools.trim(),
      rights_confirmed: form.rights_confirmed,
      privacy_confirmed: form.privacy_confirmed,
      status: 'new'
    };
    try {
      const { error } = await supabase.from('film_submissions').insert(payload);
      if (error) {
        console.error('Film submission failed:', error);
        setMessage('Submission error: ' + error.message);
        return;
      }
      const { error: emailError } = await supabase.functions.invoke('notify-film-submission', {
        body: { submissionId, status: 'new' }
      });
      setReference(referenceCode);
      if (emailError) {
        let detail = emailError.message || 'Unknown email-function error';
        const response = emailError.context;
        if (response) {
          try {
            const body = await response.clone().json();
            detail = body?.error || body?.message || detail;
          } catch {
            try {
              const raw = await response.clone().text();
              if (raw) detail = raw.slice(0, 500);
            } catch {}
          }
          if (response.status) detail = 'HTTP ' + response.status + ': ' + detail;
        }
        console.error('AI FLIX confirmation email failed:', emailError, detail);
        setMessage('Your film has been submitted successfully. Reference: ' + referenceCode + '. Confirmation email error: ' + detail);
      } else {
        setMessage('Your film has been submitted successfully. A confirmation email has been sent.');
      }
      setForm(initial);
    } catch (error) {
      console.error('Film submission exception:', error);
      setMessage('Submission error: ' + (error?.message || 'Unknown network or browser error'));
    } finally {
      setBusy(false);
    }
  };

  const field = (label, key, props = {}) => (
    <label className="submissionField">{label}
      <input value={form[key]} onChange={e => update(key, e.target.value)} {...props} />
    </label>
  );

  return <section className="section" style={{maxWidth:900, margin:'0 auto', paddingTop:48, paddingBottom:72}}>
    <div className="eyebrow">AI FLIX · INDEPENDENT CINEMA</div>
    <h1 style={{fontSize:'clamp(34px,6vw,58px)', margin:'12px 0'}}>SUBMIT YOUR FILM</h1>
    <p style={{color:'#bbb', maxWidth:680, lineHeight:1.8}}>Your film. Your rights. Your opportunity. AI FLIX welcomes traditional, AI-generated and hybrid films and series from independent creators and production companies worldwide.</p>
    <div style={{background:'#15171e',border:'1px solid #30323a',borderRadius:14,padding:20,margin:'26px 0'}}>
      <h3 style={{marginTop:0}}>Free, non-exclusive submissions</h3>
      <p style={{color:'#bbb',lineHeight:1.7,marginBottom:0}}>Submitting is free and does not transfer copyright or guarantee acceptance. If selected, distribution will only begin after a separate written agreement is signed. Under our standard offer, filmmakers retain ownership and may distribute elsewhere.</p>
    </div>
    <form onSubmit={submit} style={{display:'grid',gap:16}}>
      <h2>Filmmaker details</h2>
      <div className="submissionGrid">
        {field('Full name *','filmmaker_name',{required:true,autoComplete:'name'})}
        {field('Email address *','email',{type:'email',required:true,autoComplete:'email'})}
        {field('Phone / WhatsApp','phone',{type:'tel',autoComplete:'tel'})}
      </div>
      <h2>Film details</h2>
      <div className="submissionGrid">
        {field('Film / series title *','film_title',{required:true})}
        <label className="submissionField">Production type *
          <select value={form.production_type} onChange={e=>update('production_type',e.target.value)}>
            <option>Traditional</option><option>AI-generated</option><option>Hybrid AI and traditional</option>
          </select>
        </label>
        <label className="submissionField">Format *
          <select value={form.format} onChange={e=>update('format',e.target.value)}>
            <option>Short Film</option><option>Feature Film</option><option>Documentary</option><option>Web Series</option><option>Animation</option><option>Other</option>
          </select>
        </label>
        {field('Genre','genre')}
        {field('Runtime (e.g. 18 minutes)','runtime')}
        {field('Language','language')}
        {field('Country','country')}
        {field('Year of production','year',{type:'number',min:'1900',max:'2100'})}
      </div>
      <label className="submissionField">Synopsis *
        <textarea required rows="5" value={form.synopsis} onChange={e=>update('synopsis',e.target.value)} placeholder="Tell us what your film is about."/>
      </label>
      <h2>Screening and promotional links</h2>
      <p style={{color:'#aaa',fontSize:13,lineHeight:1.6}}>Provide a private or unlisted screening link that AI FLIX can access for review. Do not send passwords in this form; provide access instructions separately if needed.</p>
      {field('Private screening link *','screening_url',{type:'url',required:true,placeholder:'https://'})}
      <div className="submissionGrid">
        {field('Poster image link','poster_url',{type:'url',placeholder:'https://'})}
        {field('Trailer link','trailer_url',{type:'url',placeholder:'https://'})}
      </div>
      <label className="submissionField">AI tools used (if applicable)
        <textarea rows="2" value={form.ai_tools} onChange={e=>update('ai_tools',e.target.value)} placeholder="List AI tools used, or write Not applicable."/>
      </label>
      <div style={{background:'#15171e',border:'1px solid #30323a',borderRadius:12,padding:16,display:'grid',gap:14}}>
        <label style={{display:'flex',gap:10,alignItems:'flex-start',lineHeight:1.6}}>
          <input type="checkbox" checked={form.rights_confirmed} onChange={e=>update('rights_confirmed',e.target.checked)} required style={{marginTop:5}}/>
          <span>I confirm that I own this film or am authorised to submit it, and that I have or will provide evidence of the necessary rights and permissions for music, performances, footage, artwork and other third-party material. *</span>
        </label>
        <label style={{display:'flex',gap:10,alignItems:'flex-start',lineHeight:1.6}}>
          <input type="checkbox" checked={form.privacy_confirmed} onChange={e=>update('privacy_confirmed',e.target.checked)} required style={{marginTop:5}}/>
          <span>I agree that AI FLIX may use my details and screening link to assess this submission and contact me about it. I understand that submission does not grant distribution rights or guarantee acceptance. *</span>
        </label>
      </div>
      <button className="primary" type="submit" disabled={busy}>{busy?'Submitting…':'Submit Film for Review'}</button>
      {message && <div role="status" style={{padding:16,borderRadius:10,background:'#17191f',color:'#eee',lineHeight:1.6}}>{message}{reference && <p><strong>Reference: {reference}</strong></p>}</div>}
    </form>
  </section>;
}
