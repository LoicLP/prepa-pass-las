'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { getAuthErrorMessage } from '@/utils/auth-errors';
import { AuthShell, GoogleButton, Divider, Notice, EyeToggle, SubmitButton, INPUT, LABEL } from '@/components/auth/AuthUI';

export default function ConnexionPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { signIn, signInWithGoogle } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await signIn(email, password);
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
      // Pas de router.push ici : signInWithGoogle() redirige vers Google via
      // window.location.href, puis /auth/callback redirige vers /dashboard.
      // Appeler router.push après pouvait annuler la navigation OAuth sur mobile.
    } catch (err) {
      setError(getAuthErrorMessage(err));
    }
  };

  const handleResetPassword = async () => {
    if (!email.trim()) {
      setError('Entre ton adresse e-mail pour réinitialiser ton mot de passe.');
      return;
    }
    try {
      const res = await fetch('/api/reset-password-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Erreur lors de l\'envoi.');
      }
      setResetSent(true);
      setError('');
    } catch (err) {
      setError(err.message || 'Une erreur est survenue. Réessaie.');
    }
  };

  return (
    <AuthShell
      kicker="Connexion"
      title="Content de te revoir."
      subtitle="Reprends là où tu t’étais arrêté."
      footer={<>Pas encore de compte ?{' '}<Link href="/inscription" className="font-bold text-slate-900 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-900">Créer un compte gratuit</Link></>}
    >
      {resetSent && <Notice tone="ok">E-mail de réinitialisation envoyé à <strong>{email}</strong>.</Notice>}
      {error && <Notice>{error}</Notice>}

      <GoogleButton onClick={handleGoogleSignIn} />
      <Divider />

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className={LABEL}>Adresse e-mail</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="ton@email.com" className={INPUT} />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="password" className="block text-[13px] font-semibold text-slate-700">Mot de passe</label>
            <button type="button" onClick={handleResetPassword} className="text-[13px] font-semibold text-slate-500 hover:text-slate-900 underline underline-offset-4 decoration-slate-300">Oublié ?</button>
          </div>
          <div className="relative">
            <input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" placeholder="••••••••" className={`${INPUT} pr-12`} />
            <EyeToggle shown={showPassword} onClick={() => setShowPassword(!showPassword)} />
          </div>
        </div>
        <div className="pt-2">
          <SubmitButton loading={loading} loadingLabel="Connexion en cours…">Se connecter</SubmitButton>
        </div>
      </form>
    </AuthShell>
  );
}
