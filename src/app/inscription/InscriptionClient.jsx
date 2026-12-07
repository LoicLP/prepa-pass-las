'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { getAuthErrorMessage } from '@/utils/auth-errors';
import { FACS } from '@/data/facs';
import { VOIES } from '@/lib/profile';
import { AuthShell, GoogleButton, Divider, Notice, EyeToggle, SubmitButton, INPUT, LABEL } from '@/components/auth/AuthUI';

const PERKS = [
  ['50 QCM corrigés par jour', 'Par matière, par fiche ou sur un thème, avec la correction détaillée.'],
  ['Ton premier cours offert', 'Importe-le en photo ou en PDF, avec ses QCM et ses fiches mémo.'],
  ['Toutes les fiches de révision', 'Les 9 UE du tronc commun, sans limite de temps.'],
  ['Sans carte bancaire', 'Rien à payer pour t’inscrire, aucun engagement.'],
];

export default function InscriptionPage() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fac, setFac] = useState('');
  const [voie, setVoie] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { signUp, signInWithGoogle } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!firstName.trim()) {
      setError('Entre ton prénom.');
      return;
    }
    if (!lastName.trim()) {
      setError('Entre ton nom.');
      return;
    }
    if (!fac) {
      setError('Choisis ta faculté.');
      return;
    }
    if (!voie) {
      setError('Indique si tu es en PASS ou en LAS.');
      return;
    }
    if (password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Les mots de passe ne correspondent pas.');
      return;
    }

    setLoading(true);
    try {
      const displayName = `${firstName.trim()} ${lastName.trim()}`;
      await signUp(displayName, email, password, { fac, voie });
      // Envoyer l'email de bienvenue (sans bloquer la redirection si ça échoue)
      fetch('/api/welcome-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: displayName, email }),
      }).catch(() => {});
      router.push('/dashboard');
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    try {
      await signInWithGoogle();
      // Pas de router.push : signInWithGoogle() gère la navigation via window.location.href
    } catch (err) {
      setError(getAuthErrorMessage(err));
    }
  };

  const mismatch = confirmPassword && confirmPassword !== password;
  const strength = password.length < 6 ? 0 : password.length < 8 ? 1 : (password.length >= 10 && /[A-Z]/.test(password) && /[0-9]/.test(password)) ? 3 : 2;

  const aside = (
    <div className="rounded-[28px] p-6 md:p-8" style={{ background: 'linear-gradient(rgba(79,70,229,.07),rgba(79,70,229,.07)), #fff', boxShadow: 'inset 0 0 0 1px rgba(79,70,229,.14)' }}>
      <p className="m-0 font-jakarta text-[20px] font-extrabold tracking-[-0.02em] text-slate-900">Dès ton inscription</p>
      <ul className="m-0 p-0 mt-5 flex flex-col gap-4 list-none">
        {PERKS.map(([b, d]) => (
          <li key={b} className="flex gap-3">
            <span className="w-6 h-6 rounded-full bg-[#141414] text-white grid place-items-center shrink-0 mt-0.5" aria-hidden="true">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
            </span>
            <span className="text-[14.5px] leading-relaxed text-slate-500"><strong className="block text-slate-900 font-semibold">{b}</strong>{d}</span>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <AuthShell
      kicker="Inscription"
      title="Crée ton compte."
      subtitle="Trente secondes, et tu commences à t’entraîner."
      aside={aside}
      footer={<>Déjà un compte ?{' '}<Link href="/connexion" className="font-bold text-slate-900 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-900">Se connecter</Link></>}
    >
      {error && <Notice>{error}</Notice>}

      <GoogleButton onClick={handleGoogleSignIn} />
      <Divider />

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="firstName" className={LABEL}>Prénom</label>
            <input id="firstName" type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} required autoComplete="given-name" placeholder="Jean" className={INPUT} />
          </div>
          <div>
            <label htmlFor="lastName" className={LABEL}>Nom</label>
            <input id="lastName" type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} required autoComplete="family-name" placeholder="Dupont" className={INPUT} />
          </div>
        </div>

        <div>
          <label htmlFor="fac" className={LABEL}>Faculté</label>
          <select id="fac" value={fac} onChange={(e) => setFac(e.target.value)} required className={`${INPUT} pr-10 appearance-none bg-no-repeat ${fac ? 'text-slate-900' : 'text-slate-400'}`}
            style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%2394a3b8' stroke-width='2.4'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' d='m19.5 8.25-7.5 7.5-7.5-7.5'/%3E%3C/svg%3E\")", backgroundSize: '16px', backgroundPosition: 'right 14px center' }}>
            <option value="">Choisir ma faculté…</option>
            {FACS.map((f) => (
              <option key={f.id} value={f.id}>{f.name}{f.city ? ` — ${f.city}` : ''}</option>
            ))}
          </select>
        </div>

        <div>
          <span className={LABEL}>Voie</span>
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Voie">
            {VOIES.map((v) => {
              const on = voie === v.id;
              return (
                <button key={v.id} type="button" role="radio" aria-checked={on} onClick={() => setVoie(v.id)}
                  className={`px-4 py-3 rounded-[14px] text-left transition-colors ${on ? 'bg-[#141414] text-white' : 'bg-white ring-1 ring-inset ring-slate-200 hover:ring-slate-400'}`}>
                  <span className={`block text-[15px] font-bold ${on ? 'text-white' : 'text-slate-900'}`}>{v.label}</span>
                  <span className={`block text-[12px] ${on ? 'text-white/60' : 'text-slate-500'}`}>{v.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="email" className={LABEL}>Adresse e-mail</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="ton@email.com" className={INPUT} />
        </div>

        <div>
          <label htmlFor="password" className={LABEL}>Mot de passe</label>
          <div className="relative">
            <input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" placeholder="6 caractères minimum" className={`${INPUT} pr-12`} />
            <EyeToggle shown={showPassword} onClick={() => setShowPassword(!showPassword)} />
          </div>
          {password.length > 0 && (
            <div className="mt-2 flex items-center gap-3">
              <div className="flex-1 flex gap-1">
                {[1, 2, 3].map((n) => (
                  <span key={n} className="h-1 flex-1 rounded-full" style={{ background: strength === 0 && n === 1 ? '#fda4af' : strength >= n ? '#10b981' : '#e2e8f0' }} />
                ))}
              </div>
              <span className="text-[12px] text-slate-500 w-16 text-right">{strength === 0 ? 'Trop court' : strength === 1 ? 'Correct' : 'Fort'}</span>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="confirmPassword" className={LABEL}>Confirmer le mot de passe</label>
          <input id="confirmPassword" type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required autoComplete="new-password" placeholder="Retape ton mot de passe"
            className={`${INPUT} ${mismatch ? 'ring-rose-300 bg-rose-50/40' : ''}`} />
          {mismatch && <p className="m-0 mt-1.5 text-[12.5px] text-rose-600">Les mots de passe ne correspondent pas.</p>}
        </div>

        <div className="pt-2">
          <SubmitButton loading={loading} loadingLabel="Création en cours…">Créer mon compte</SubmitButton>
        </div>
      </form>
    </AuthShell>
  );
}
