'use client';
import { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

const TIERS = ['gratuit', 'essentiel', 'premium+'];

const PremiumContext = createContext();

export function PremiumProvider({ children }) {
  const { user } = useAuth();
  const [tier, setTier] = useState('gratuit');
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    if (!user || !supabase) {
      setTier('gratuit');
      setIsLoaded(true);
      return;
    }

    const loadProfile = async () => {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('tier')
        .eq('id', user.id)
        .single();

      if (error || !data) {
        // Créer le profil s'il n'existe pas
        await supabase.from('user_profiles').insert({ id: user.id, tier: 'gratuit' });
        setTier('gratuit');
      } else {
        setTier(TIERS.includes(data.tier) ? data.tier : 'gratuit');
      }
      setIsLoaded(true);
    };

    loadProfile();
  }, [user]);

  // Plus d'essai Premium offert depuis décembre 2026 (c'était 7 jours) : TRIAL_HOURS = 0 désactive l'essai
  // sans toucher au reste du code. Basé sur user.created_at → aucune écriture en base.
  const TRIAL_HOURS = 0;
  const trialEndsAt = TRIAL_HOURS > 0 && user?.created_at
    ? new Date(new Date(user.created_at).getTime() + TRIAL_HOURS * 3600 * 1000)
    : null;
  const trialActive = tier === 'gratuit' && !!trialEndsAt && trialEndsAt > new Date();

  // Un seul Premium : tout tier payant (historique « essentiel » inclus) débloque tout ;
  // l'essai de bienvenue donne le même accès complet.
  const isPaid = tier === 'essentiel' || tier === 'premium+';
  const isEssentiel = isPaid || trialActive;
  const isPremiumPlus = isPaid || trialActive;
  const isPremium = isPremiumPlus;
  // Jours d'essai restants, arrondis vers le haut (un essai qui finit dans 3 h affiche « 1j »).
  const trialDaysLeft = trialActive ? Math.max(1, Math.ceil((trialEndsAt - new Date()) / 86400000)) : 0;

  const setSubscription = async (newTier) => {
    if (!TIERS.includes(newTier)) return;
    setTier(newTier);
    if (user && supabase) {
      await supabase
        .from('user_profiles')
        .upsert({ id: user.id, tier: newTier, updated_at: new Date().toISOString() });
    }
  };

  const togglePremium = (value) => {
    const newVal = typeof value === 'boolean' ? value : !isPremium;
    setSubscription(newVal ? 'premium+' : 'gratuit');
  };

  return (
    <PremiumContext.Provider value={{ tier, isPaid, isEssentiel, isPremiumPlus, isPremium, trialActive, trialEndsAt, trialDaysLeft, setSubscription, togglePremium, isLoaded }}>
      {children}
    </PremiumContext.Provider>
  );
}

export function usePremium() {
  return useContext(PremiumContext);
}
