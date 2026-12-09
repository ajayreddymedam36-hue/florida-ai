import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  isSupabaseClientConfigured,
  supabaseClient,
} from '../services/supabaseClient.js';
import {
  fetchCurrentUserProfile,
  loginWithToken,
  registerUserAccount,
  updateCurrentUserProfile,
} from '../services/apiClient.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(isSupabaseClientConfigured);
  const [authError, setAuthError] = useState('');

  const syncProfileFromBackend = useCallback(async (activeSession) => {
    if (!activeSession?.access_token) {
      setUserProfile(null);
      return null;
    }
    const res = await fetchCurrentUserProfile(activeSession.access_token);
    setUserProfile(res.user);
    return res.user;
  }, []);

  useEffect(() => {
    if (!isSupabaseClientConfigured || !supabaseClient) {
      setLoading(false);
      return undefined;
    }

    let mounted = true;

    supabaseClient.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        const activeSession = data?.session || null;
        setSession(activeSession);
        if (activeSession) {
          try {
            await syncProfileFromBackend(activeSession);
          } catch (err) {
            if (err.code !== 'USER_PROFILE_NOT_FOUND') {
              setAuthError(err.message);
            }
          }
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabaseClient.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession || null);
      setAuthError('');

      if (!nextSession) {
        setUserProfile(null);
        setLoading(false);
        return;
      }

      try {
        await syncProfileFromBackend(nextSession);
      } catch (err) {
        if (err.code !== 'USER_PROFILE_NOT_FOUND') {
          setAuthError(err.message);
        }
      } finally {
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, [syncProfileFromBackend]);

  const register = async ({ fullName, email, password, phone, country, city }) => {
    if (!isSupabaseClientConfigured || !supabaseClient) {
      throw new Error(
        'Supabase client credentials are not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env.'
      );
    }

    setAuthError('');
    // Create auth user + profile on backend (auto-confirmed for smooth onboarding)
    await registerUserAccount({ fullName, email, password, phone, country, city });

    // Sign in to obtain client session JWT
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error || !data?.session) {
      throw new Error(error?.message || 'Account created, but automatic sign-in failed.');
    }

    setSession(data.session);
    const res = await fetchCurrentUserProfile(data.session.access_token);
    setUserProfile(res.user);
    return res.user;
  };

  const login = async ({ email, password }) => {
    if (!isSupabaseClientConfigured || !supabaseClient) {
      throw new Error(
        'Supabase client credentials are not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env.'
      );
    }

    setAuthError('');
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error || !data?.session) {
      throw new Error(error?.message || 'Invalid email or password.');
    }

    setSession(data.session);
    const res = await loginWithToken(data.session.access_token);
    setUserProfile(res.user);
    return res.user;
  };

  const logout = async () => {
    if (supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    setSession(null);
    setUserProfile(null);
    setAuthError('');
  };

  const updateProfile = async (updates) => {
    const token = await getIdToken();
    if (!token) {
      throw new Error('You must be signed in to update your profile.');
    }
    const res = await updateCurrentUserProfile(token, updates);
    setUserProfile(res.user);
    return res.user;
  };

  const getIdToken = useCallback(async () => {
    if (!supabaseClient) return null;
    const { data } = await supabaseClient.auth.getSession();
    return data?.session?.access_token || session?.access_token || null;
  }, [session?.access_token]);

  const value = {
    session,
    userProfile,
    loading,
    authError,
    isAuthenticated: Boolean(session && userProfile),
    isAdmin: userProfile?.role === 'admin',
    supabaseConfigured: isSupabaseClientConfigured,
    register,
    login,
    logout,
    updateProfile,
    getIdToken,
    refreshProfile: () => syncProfileFromBackend(session),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
