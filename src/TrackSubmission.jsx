import React, { useState } from 'react';
import { supabase } from './supabase';

const labels = {
  new: 'New Submission',
  initial_screening: 'Initial Screening',
  awaiting_documents: 'Awaiting Documents',
  ready_for_founder_review: 'Ready for Founder Review',
  under_review: 'Under Review',
  accepted: 'Accepted',
  on_hold: 'On Hold',
  declined: 'Declined',
  agreement_pending: 'Agreement Pending',
  ready_to_publish: 'Ready to Publish',
  published: 'Published'
};

export default function TrackSubmission() {
  const [reference, setReference] = useState('');
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const check = async (event) => {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    setMessage('');
    const { data, error } = await supabase.functions.invoke('notify-film-submission', {
      body: {
        action: 'track',
        referenceCode: reference.trim().toUpperCase(),
        filmmakerEmail: email.trim().toLowerCase()
      }
    });
    setBusy(false);
    if (error || data?.error) {
      let detail = data?.error || error?.message || 'Unable to check your submission right now.';
      if (error?.context) {
        try {
          const body = await error.context.clone().json();
          detail = body?.error || detail;
        } catch {}
      }
      setMessage(detail);
      return;
    }
    setResult(data);
  };

  return (
    <section className="section submitPage">
      <div className="sectionHead">
        <div>
          <div className="eyebrow">AI FLIX · INDEPENDENT CINEMA</div>
          <h1>Track Your Submission</h1>
          <p className="adminIntro">Check the progress of your film submission using your reference number and the email address you submitted with.</p>
        </div>
      </div>
      <form className="submissionForm" onSubmit={check}>
        <h2>Submission Status</h2>
        <label>Reference number</label>
        <input value={reference} onChange={e => setReference(e.target.value)} placeholder="AIF-XXXXXXXXXX" required autoComplete="off" />
        <label>Email address</label>
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="The email used for your submission" required autoComplete="email" />
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Check Status'}</button>
        {message && <p className="authError" role="alert">{message}</p>}
        {result && (
          <div className="authMessage" role="status" style={{marginTop:18}}>
            <div style={{fontSize:10,letterSpacing:2,color:'#ff5365',fontWeight:700}}>AI FLIX INDEPENDENT CINEMA</div>
            <h3 style={{margin:'10px 0',color:'#fff'}}>{result.filmTitle}</h3>
            <p style={{margin:'8px 0',color:'#d4d4da'}}>Reference: <strong>{result.reference}</strong></p>
            <p style={{margin:'8px 0',color:'#d4d4da'}}>Current status: <strong style={{color:'#fff'}}>{labels[result.status] || 'In Progress'}</strong></p>
            <p style={{margin:'8px 0',color:'#aaa',fontSize:12}}>Submitted: {new Date(result.submittedAt).toLocaleDateString()}</p>
            <p style={{margin:'12px 0 0',color:'#aaa',fontSize:12}}>For updates or requests for further information, please check your email.</p>
          </div>
        )}
      </form>
    </section>
  );
}
