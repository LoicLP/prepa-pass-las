'use client';

/* Page « Mon compte » dans le langage « Fiches et cours » : en-tête, capsule d'identité teintée,
   profil de révision (faculté, voie), identifiants, abonnement et zone de suppression. */

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { getProfile, VOIES, baremeById } from '@/lib/profile';
import { FACS, mccFor } from '@/data/facs';

const AC_HEX = '#4f46e5';
const AC_RGB = '79,70,229';
const tint = (rgb, a) => `linear-gradient(rgba(${rgb},${a}),rgba(${rgb},${a})), hsl(0 0% 95%)`;

const Icon = ({ d, size = 18, sw = 2 }) => (
  <svg width={size} height={size} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={sw} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>
);
const I = {
  cap: 'M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342',
  route: 'M3 7.5 7.5 3m0 0L12 7.5M7.5 3v13.5m13.5 0L16.5 21m0 0L12 16.5m4.5 4.5V7.5',
  mail: 'M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75',
  lock: 'M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z',
  spark: 'M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z',
  trash: 'm14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0',
  warn: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z',
  check: 'm4.5 12.75 6 6 9-13.5',
  chev: 'm19.5 8.25-7.5 7.5-7.5-7.5',
  search: 'm21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z',
  arrow: 'M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3',
};

const inputCls = 'w-full h-12 px-4 rounded-2xl bg-white text-[15px] text-[#0d0d0d] placeholder:text-[#a0a0a8] outline-none transition-shadow focus:shadow-[inset_0_0_0_2px_rgba(79,70,229,.55)]';
const inputRing = { boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.09)' };
const labelCls = 'block text-[12.5px] font-bold text-[#45454d] mb-1.5';
const pillDark = 'h-11 px-5 rounded-full bg-[#141414] text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-black/80 transition-colors disabled:opacity-40 disabled:cursor-not-allowed';

function Feedback({ error, success }) {
  if (!error && !success) return null;
  return error
    ? <p className="m-0 text-[13px] font-semibold text-red-600">{error}</p>
    : <p className="m-0 inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700"><Icon d={I.check} size={14} sw={2.6} /> {success}</p>;
}

/* Liste déroulante sur mesure : bouton + panneau (rôle listbox) avec recherche, sous-titres,
   navigation clavier (flèches, Entrée, Échap) et fermeture au clic dehors. */
function FancySelect({ value, onChange, placeholder = 'Choisir…', icon, options = [], searchable = false }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(-1);
  const ref = useRef(null); const listRef = useRef(null); const searchRef = useRef(null);
  const selected = options.find(o => o.value === value) || null;
  const norm = (t) => (t || '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const visible = q ? options.filter(o => norm(`${o.label} ${o.sub || ''}`).includes(norm(q))) : options;
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, [open]);
  useEffect(() => {
    if (!open) { setQ(''); setHi(-1); return; }
    setHi(Math.max(0, visible.findIndex(o => o.value === value)));
    setTimeout(() => searchRef.current?.focus(), 0);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open || hi < 0 || !listRef.current) return;
    listRef.current.children[hi]?.scrollIntoView({ block: 'nearest' });
  }, [hi, open]);
  const pick = (o) => { onChange(o.value); setOpen(false); };
  const onKey = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen(true); return; }
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(visible.length - 1, h + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (visible[hi]) pick(visible[hi]); }
  };
  return (
    <div ref={ref} className="relative" onKeyDown={onKey}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open}
        className="w-full h-12 flex items-center gap-2.5 pl-4 pr-3.5 rounded-2xl bg-white text-[15px] text-left outline-none"
        style={{ boxShadow: open ? `inset 0 0 0 2px rgba(${AC_RGB},.55)` : 'inset 0 0 0 1px rgba(0,0,0,.09)' }}>
        {icon && <span className="shrink-0" style={{ color: selected ? AC_HEX : '#a0a0a8' }}><Icon d={icon} size={17} sw={1.8} /></span>}
        <span className={`flex-1 min-w-0 truncate ${selected ? 'font-semibold text-[#0d0d0d]' : 'text-[#a0a0a8]'}`}>{selected ? selected.label : placeholder}</span>
        <span className={`shrink-0 text-[#8a8a93] transition-transform ${open ? 'rotate-180' : ''}`}><Icon d={I.chev} size={16} sw={2.2} /></span>
      </button>
      {open && (
        <div className="absolute z-40 left-0 right-0 mt-2 rounded-[20px] bg-white overflow-hidden" style={{ minWidth: 280, boxShadow: '0 18px 50px rgba(15,16,32,.16), inset 0 0 0 1px rgba(0,0,0,.06)' }}>
          {searchable && (
            <div className="relative" style={{ borderBottom: '1px solid rgba(0,0,0,.06)' }}>
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#a0a0a8]"><Icon d={I.search} size={15} /></span>
              <input ref={searchRef} value={q} onChange={e => { setQ(e.target.value); setHi(0); }} placeholder="Rechercher…" className="w-full h-11 pl-10 pr-3 text-sm text-[#0d0d0d] placeholder:text-[#a0a0a8] outline-none bg-white" />
            </div>
          )}
          <ul ref={listRef} role="listbox" className="max-h-64 overflow-y-auto p-1.5 m-0 list-none">
            {visible.length === 0 && <li className="px-3 py-3 text-sm text-[#8a8a93]">Aucun r&eacute;sultat</li>}
            {visible.map((o, i) => {
              const isSel = o.value === value;
              return (
                <li key={o.value || '_'} role="option" aria-selected={isSel} onMouseEnter={() => setHi(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl cursor-pointer text-sm"
                  style={i === hi ? { background: `rgba(${AC_RGB},.08)` } : undefined}>
                  <span className="flex-1 min-w-0">
                    <span className="block truncate font-semibold" style={{ color: isSel ? AC_HEX : '#0d0d0d' }}>{o.label}</span>
                    {o.sub && <span className="block text-[12px] text-[#6b6b73] leading-snug">{o.sub}</span>}
                  </span>
                  {isSel && <span style={{ color: AC_HEX }}><Icon d={I.check} size={15} sw={2.6} /></span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/* Carte blanche posée sur la capsule, avec une pastille d'icône. */
function Card({ icon, rgb = AC_RGB, title, sub, right, children }) {
  return (
    <section className="rounded-[24px] bg-white px-5 py-5 sm:px-6 sm:py-6 flex flex-col gap-4" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.07)' }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-9 h-9 shrink-0 rounded-[11px] grid place-items-center text-white" style={{ background: `rgb(${rgb})` }}><Icon d={icon} size={17} /></span>
          <div className="min-w-0">
            <h2 className="m-0 font-jakarta text-[17px] font-extrabold tracking-[-0.02em]">{title}</h2>
            {sub && <p className="m-0 text-[13px] text-[#6b6b73]">{sub}</p>}
          </div>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export default function AccountPage({ user, tier, accessToken }) {
  const { logOut } = useAuth();
  const router = useRouter();

  const isPaidTier = tier === 'essentiel' || tier === 'premium+';
  const isOAuth = user?.app_metadata?.provider === 'google' ||
    (user?.identities?.length > 0 && user.identities.every(id => id.provider !== 'email'));
  const name = user?.displayName || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Étudiant';
  const since = user?.created_at ? new Date(user.created_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : null;

  /* Profil de révision */
  const initialProfile = getProfile(user);
  const [prof, setProf] = useState({ fac: initialProfile.fac || '', voie: initialProfile.voie || '' });
  const [saved, setSaved] = useState({ fac: initialProfile.fac || '', voie: initialProfile.voie || '' });
  const [profSaving, setProfSaving] = useState(false);
  const [profMsg, setProfMsg] = useState(null);
  const mcc = mccFor(prof.fac);
  const facBar = mcc?.bareme ? baremeById(mcc.bareme) : null;
  const facLabel = FACS.find(f => f.id === saved.fac)?.name || null;
  const voieLabel = VOIES.find(v => v.id === saved.voie)?.label || null;
  const profDirty = prof.fac !== saved.fac || prof.voie !== saved.voie;
  const saveProfile = async () => {
    setProfSaving(true); setProfMsg(null);
    try {
      const profile = { ...initialProfile, fac: prof.fac || null, voie: prof.voie || null };
      const { error } = await supabase.auth.updateUser({ data: { profile } });
      if (error) throw error;
      setSaved(prof);
      setProfMsg({ ok: true, t: 'Profil enregistré.' });
    } catch (e) { setProfMsg({ ok: false, t: e.message || 'Erreur' }); } finally { setProfSaving(false); }
  };

  /* Identifiants, abonnement, suppression */
  const [emailForm, setEmailForm] = useState({ email: user?.email || '', loading: false, success: '', error: '' });
  const [pwForm, setPwForm] = useState({ password: '', confirm: '', loading: false, success: '', error: '' });
  const [portalLoading, setPortalLoading] = useState(false);
  const [portalError, setPortalError] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const handleEmailUpdate = async (e) => {
    e.preventDefault();
    if (!emailForm.email || emailForm.email === user?.email) return;
    setEmailForm(f => ({ ...f, loading: true, success: '', error: '' }));
    const { error } = await supabase.auth.updateUser({ email: emailForm.email });
    setEmailForm(f => ({ ...f, loading: false, error: error?.message || '', success: error ? '' : 'Un lien de confirmation a été envoyé à ta nouvelle adresse.' }));
  };

  const handlePasswordUpdate = async (e) => {
    e.preventDefault();
    if (!pwForm.password || pwForm.password !== pwForm.confirm) { setPwForm(f => ({ ...f, error: 'Les mots de passe ne correspondent pas.', success: '' })); return; }
    if (pwForm.password.length < 8) { setPwForm(f => ({ ...f, error: 'Le mot de passe doit contenir au moins 8 caractères.', success: '' })); return; }
    setPwForm(f => ({ ...f, loading: true, success: '', error: '' }));
    const { error } = await supabase.auth.updateUser({ password: pwForm.password });
    setPwForm(f => ({ ...f, loading: false, error: error?.message || '', success: error ? '' : 'Mot de passe mis à jour.', password: error ? f.password : '', confirm: error ? f.confirm : '' }));
  };

  const handlePortal = async () => {
    setPortalLoading(true); setPortalError(null);
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } });
      const d = await res.json();
      if (d.url) { window.location.href = d.url; return; }
      setPortalError(d.error || 'Erreur lors de la redirection.');
    } catch { setPortalError('Erreur de connexion. Réessaie.'); }
    setPortalLoading(false);
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirm !== 'SUPPRIMER') return;
    setDeleteLoading(true); setDeleteError(null);
    try {
      const res = await fetch('/api/delete-account', { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Échec de la suppression.');
      await logOut();
      router.push('/');
    } catch (e) { setDeleteError(e.message || 'Erreur.'); setDeleteLoading(false); }
  };

  useEffect(() => {
    if (!deleteOpen) return;
    const onEsc = (e) => { if (e.key === 'Escape' && !deleteLoading) setDeleteOpen(false); };
    document.addEventListener('keydown', onEsc); return () => document.removeEventListener('keydown', onEsc);
  }, [deleteOpen, deleteLoading]);

  const chips = [
    { t: isPaidTier ? 'Premium' : 'Plan gratuit', strong: isPaidTier },
    facLabel && { t: facLabel },
    voieLabel && { t: voieLabel },
    { t: isOAuth ? 'Connexion Google' : 'Connexion par e-mail' },
  ].filter(Boolean);

  return (
    <div className="max-w-[1000px] mx-auto flex flex-col gap-[22px] text-[#0d0d0d] pb-12">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5 min-w-0">
          <p className="text-[13px] font-medium text-[#6b6b73] m-0">{since ? `Membre depuis ${since}` : 'Ton espace personnel'}</p>
          <h1 className="font-jakarta text-[30px] md:text-[40px] font-extrabold tracking-[-0.035em] leading-tight m-0">Mon <span style={{ color: AC_HEX }}>compte</span></h1>
        </div>
        <span className="h-11 px-4 rounded-full inline-flex items-center gap-2 text-sm font-bold bg-white"
          style={{ color: isPaidTier ? '#b45309' : '#45454d', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)' }}>
          <Icon d={I.spark} size={16} /> {isPaidTier ? 'Premium actif' : 'Plan gratuit'}
        </span>
      </div>

      {/* Capsule : identité + profil de révision */}
      <section className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-5 sm:px-9 sm:pt-8 sm:pb-8 flex flex-col gap-6"
        style={{ background: tint(AC_RGB, 0.10), boxShadow: `inset 0 0 0 1px rgba(${AC_RGB},.12)` }}>
        <div className="flex items-center gap-4 sm:gap-5 min-w-0">
          <span className="w-16 h-16 sm:w-[76px] sm:h-[76px] shrink-0 rounded-[22px] grid place-items-center font-jakarta text-[28px] sm:text-[32px] font-extrabold text-white" style={{ background: AC_HEX }}>
            {name[0].toUpperCase()}
          </span>
          <div className="min-w-0 flex flex-col gap-2">
            <div className="min-w-0">
              <h2 className="m-0 font-jakarta text-[22px] sm:text-[28px] font-extrabold tracking-[-0.03em] leading-tight truncate">{name}</h2>
              <p className="m-0 text-sm text-[#45454d] truncate">{user?.email}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {chips.map(c => (
                <span key={c.t} className="h-7 px-3 rounded-full inline-flex items-center text-[12px] font-bold"
                  style={c.strong ? { background: '#d97706', color: '#fff' } : { background: 'rgba(255,255,255,.75)', color: '#45454d', boxShadow: `inset 0 0 0 1px rgba(${AC_RGB},.14)` }}>{c.t}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-[22px] bg-white/75 px-4 py-4 sm:px-5 sm:py-5 flex flex-col gap-4" style={{ boxShadow: `inset 0 0 0 1px rgba(${AC_RGB},.14)` }}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="m-0 font-jakarta text-[16px] font-extrabold tracking-[-0.02em]">Ma facult&eacute;</h3>
              <p className="m-0 text-[13px] text-[#6b6b73]">La notation des QCM et des examens blancs est la m&ecirc;me pour tous.</p>
            </div>
            {prof.fac && prof.fac !== 'autre' && (
              <Link href={`/facs/${prof.fac}`} className="text-[13px] font-bold inline-flex items-center gap-1.5 hover:underline" style={{ color: AC_HEX }}>Fiche de la fac <Icon d={I.arrow} size={13} /></Link>
            )}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div><label className={labelCls}>Facult&eacute;</label>
              <FancySelect value={prof.fac} onChange={fac => setProf(p => ({ ...p, fac }))} placeholder="Choisir ma faculté…" searchable icon={I.cap}
                options={FACS.map(f => ({ value: f.id, label: f.name, sub: f.city || undefined }))} /></div>
            <div><label className={labelCls}>Voie</label>
              <FancySelect value={prof.voie} onChange={voie => setProf(p => ({ ...p, voie }))} placeholder="PASS ou LAS ?" icon={I.route}
                options={VOIES.map(v => ({ value: v.id, label: v.label, sub: v.desc }))} /></div>
          </div>
          {(facBar || (prof.fac && prof.fac !== 'autre')) && (
            <p className="m-0 text-[12.5px] text-[#6b6b73] leading-snug">
              {facBar
                ? <>Pour information, bar&egrave;me de ta fac : <strong className="text-[#0d0d0d]">{facBar.label}</strong> ({mcc.confidence === 'officiel' ? 'MCC officielles' : 'source étudiante'} {mcc.year}, <a href={mcc.source} target="_blank" rel="noreferrer" className="font-semibold hover:underline" style={{ color: AC_HEX }}>source</a>). Il n&apos;est pas appliqu&eacute; &agrave; tes notes sur le site.</>
                : <>Bar&egrave;me non publi&eacute; par cette facult&eacute;.</>}
            </p>
          )}
          <div className="flex items-center gap-3 flex-wrap">
            <button type="button" onClick={saveProfile} disabled={profSaving || !profDirty} className={pillDark}>{profSaving ? 'Enregistrement…' : 'Enregistrer'}</button>
            {profMsg && (profMsg.ok ? <Feedback success={profMsg.t} /> : <Feedback error={profMsg.t} />)}
          </div>
        </div>
      </section>

      {/* Identifiants */}
      <div className="grid lg:grid-cols-2 gap-[18px] items-start">
        <Card icon={I.mail} rgb="47,111,237" title="Adresse e-mail" sub="Un lien de confirmation part sur la nouvelle adresse.">
          <form onSubmit={handleEmailUpdate} className="flex flex-col gap-3">
            <div>
              <label className={labelCls} htmlFor="acc-email">Nouvelle adresse</label>
              <input id="acc-email" type="email" value={emailForm.email} onChange={e => setEmailForm(f => ({ ...f, email: e.target.value }))} className={inputCls} style={inputRing} placeholder="nouvelle@adresse.com" required />
            </div>
            <Feedback error={emailForm.error} success={emailForm.success} />
            <div><button type="submit" disabled={emailForm.loading || emailForm.email === user?.email} className={pillDark}>{emailForm.loading ? 'Mise à jour…' : "Mettre à jour l'e-mail"}</button></div>
          </form>
        </Card>

        <Card icon={I.lock} rgb="5,150,105" title="Mot de passe" sub={isOAuth ? null : '8 caractères minimum.'}>
          {isOAuth ? (
            <p className="m-0 text-sm text-[#45454d] leading-relaxed">Tu te connectes avec Google : ton mot de passe se g&egrave;re depuis ton compte Google.</p>
          ) : (
            <form onSubmit={handlePasswordUpdate} className="flex flex-col gap-3">
              <div>
                <label className={labelCls} htmlFor="acc-pw">Nouveau mot de passe</label>
                <input id="acc-pw" type="password" autoComplete="new-password" value={pwForm.password} onChange={e => setPwForm(f => ({ ...f, password: e.target.value }))} className={inputCls} style={inputRing} placeholder="8 caractères minimum" required />
              </div>
              <div>
                <label className={labelCls} htmlFor="acc-pw2">Confirmer le mot de passe</label>
                <input id="acc-pw2" type="password" autoComplete="new-password" value={pwForm.confirm} onChange={e => setPwForm(f => ({ ...f, confirm: e.target.value }))} className={inputCls} style={inputRing} placeholder="Répète le mot de passe" required />
              </div>
              <Feedback error={pwForm.error} success={pwForm.success} />
              <div><button type="submit" disabled={pwForm.loading} className={pillDark}>{pwForm.loading ? 'Mise à jour…' : 'Changer le mot de passe'}</button></div>
            </form>
          )}
        </Card>
      </div>

      {/* Abonnement */}
      {isPaidTier ? (
        <section className="rounded-[24px] px-5 py-5 sm:px-6 flex flex-wrap items-center gap-4 sm:gap-5" style={{ background: tint('217,119,6', 0.10), boxShadow: 'inset 0 0 0 1px rgba(217,119,6,.14)' }}>
          <span className="w-[60px] h-[60px] shrink-0 rounded-[18px] grid place-items-center text-white" style={{ background: '#d97706' }}><Icon d={I.spark} size={28} sw={1.8} /></span>
          <div className="flex-1 min-w-[200px]">
            <p className="m-0 font-jakarta text-[18px] font-extrabold tracking-[-0.02em]">Abonnement <span style={{ color: '#b45309' }}>Premium</span> actif</p>
            <p className="m-0 text-[13px] text-[#45454d]">QCM illimit&eacute;s, examens blancs, cours complets, progression et objectifs.</p>
            {portalError && <p className="m-0 mt-1 text-[13px] font-semibold text-red-600">{portalError}</p>}
          </div>
          <button type="button" onClick={handlePortal} disabled={portalLoading} className={pillDark}>
            {portalLoading ? 'Ouverture…' : <>G&eacute;rer mon abonnement <Icon d={I.arrow} size={15} /></>}
          </button>
        </section>
      ) : (
        <section className="rounded-[24px] px-5 py-5 sm:px-6 flex flex-wrap items-center gap-4 sm:gap-5" style={{ background: tint('124,58,237', 0.10), boxShadow: 'inset 0 0 0 1px rgba(124,58,237,.14)' }}>
          <span className="w-[60px] h-[60px] shrink-0 rounded-[18px] grid place-items-center text-white" style={{ background: '#7c3aed' }}><Icon d={I.spark} size={28} sw={1.8} /></span>
          <div className="flex-1 min-w-[200px]">
            <p className="m-0 font-jakarta text-[18px] font-extrabold tracking-[-0.02em]">Tu es en <span style={{ color: '#7c3aed' }}>plan gratuit</span></p>
            <p className="m-0 text-[13px] text-[#45454d]">D&eacute;bloque les QCM illimit&eacute;s, les examens blancs, les cours complets et le suivi de progression.</p>
          </div>
          <Link href="/tarifs" className={pillDark}>Passer au Premium <Icon d={I.arrow} size={15} /></Link>
        </section>
      )}

      {/* Zone sensible */}
      <section className="rounded-[24px] px-5 py-4 sm:px-6 flex flex-wrap items-center justify-between gap-3" style={{ boxShadow: 'inset 0 0 0 1px rgba(220,38,38,.18)' }}>
        <div className="min-w-0">
          <p className="m-0 text-[14px] font-bold">Supprimer mon compte</p>
          <p className="m-0 text-[13px] text-[#6b6b73]">Ton historique, tes objectifs et ta progression seront effac&eacute;s d&eacute;finitivement.</p>
        </div>
        <button type="button" onClick={() => { setDeleteConfirm(''); setDeleteError(null); setDeleteOpen(true); }}
          className="h-10 px-4 rounded-full bg-white text-red-600 text-[13px] font-bold inline-flex items-center gap-2 hover:bg-red-600 hover:text-white transition-colors"
          style={{ boxShadow: 'inset 0 0 0 1px rgba(220,38,38,.3)' }}>
          <Icon d={I.trash} size={15} /> Supprimer
        </button>
      </section>

      {deleteOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[10000] grid place-items-center p-4" style={{ background: 'rgba(15,16,32,0.45)', backdropFilter: 'blur(3px)' }} onClick={() => !deleteLoading && setDeleteOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="acc-del-title" onClick={e => e.stopPropagation()}
            className="w-[min(440px,100%)] rounded-[28px] bg-white px-6 py-7 text-center flex flex-col items-center gap-3 text-[#0d0d0d]" style={{ boxShadow: '0 30px 80px rgba(15,16,32,.25)' }}>
            <span className="w-14 h-14 rounded-[18px] grid place-items-center text-red-600" style={{ background: 'rgba(220,38,38,.1)' }}><Icon d={I.warn} size={26} sw={1.8} /></span>
            <h3 id="acc-del-title" className="m-0 font-jakarta text-[22px] font-extrabold tracking-[-0.03em]">Supprimer ton compte ?</h3>
            <p className="m-0 text-sm text-[#45454d] leading-relaxed">
              Cette action est <strong className="text-red-600">d&eacute;finitive</strong> : ton historique, tes objectifs et ta progression seront effac&eacute;s. Tape{' '}
              <strong className="text-[#0d0d0d]">SUPPRIMER</strong> pour confirmer.
            </p>
            <input type="text" value={deleteConfirm} onChange={e => setDeleteConfirm(e.target.value)} placeholder="SUPPRIMER" className={`${inputCls} text-center`} style={inputRing} autoFocus />
            {deleteError && <p className="m-0 text-[13px] font-semibold text-red-600">{deleteError}</p>}
            <div className="w-full flex gap-2.5 mt-1">
              <button type="button" onClick={() => setDeleteOpen(false)} disabled={deleteLoading} className="flex-1 h-11 rounded-full bg-white text-sm font-bold hover:bg-black/[0.03] disabled:opacity-50" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.12)' }}>Annuler</button>
              <button type="button" onClick={handleDeleteAccount} disabled={deleteLoading || deleteConfirm !== 'SUPPRIMER'} className="flex-1 h-11 rounded-full bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-40">
                {deleteLoading ? 'Suppression…' : 'Oui, supprimer'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
