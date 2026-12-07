'use client';

import { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

const AuthContext = createContext();

/**
 * Normalise l'objet user Supabase pour garder la même API que Firebase
 * → user.displayName, user.email restent accessibles partout
 */
function normalizeUser(supabaseUser) {
  if (!supabaseUser) return null;
  return {
    ...supabaseUser,
    displayName: supabaseUser.user_metadata?.full_name || null,
    email: supabaseUser.email,
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accessToken, setAccessToken] = useState(null);

  useEffect(() => {
    // Si Supabase n'est pas configuré (clés manquantes), on skip
    if (!supabase) {
      setLoading(false);
      return;
    }

    // Récupérer la session initiale
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(normalizeUser(session?.user ?? null));
      setAccessToken(session?.access_token ?? null);
      setLoading(false);
    });

    // Écouter les changements d'état auth
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setUser(normalizeUser(session?.user ?? null));
        setAccessToken(session?.access_token ?? null);
        setLoading(false);
        // Analytics Hub : identifier l'utilisateur connecté
        if (event === 'SIGNED_IN' && session?.user && window.ahub) {
          window.ahub.identify({
            email: session.user.email,
            name: session.user.user_metadata?.full_name,
          });
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (name, email, password, profile = null) => {
    if (!supabase) throw new Error('Supabase non configuré');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name, ...(profile ? { profile } : {}) },
      },
    });
    if (error) throw error;
    // Mettre à jour immédiatement avec le displayName
    if (data.user) {
      setUser(normalizeUser(data.user));
    }
  };

  const signIn = async (email, password) => {
    if (!supabase) throw new Error('Supabase non configuré');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signInWithGoogle = async () => {
    if (!supabase) throw new Error('Supabase non configuré');
    const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '';

    // skipBrowserRedirect: true → on récupère l'URL sans redirection automatique
    // puis on navigue manuellement pour éviter l'interception iOS AutoFill
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error) throw error;
    if (data?.url) {
      window.location.href = data.url;
    }
  };

  const logOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, loading, accessToken, signUp, signIn, signInWithGoogle, logOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
