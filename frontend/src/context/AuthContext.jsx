import React, { createContext, useContext, useState } from 'react';
import {
  apiFetch,
  clearStoredSession,
  getStoredUser,
  setStoredSession,
} from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [authLoading, setAuthLoading] = useState(false);

  async function login(username, password) {
    setAuthLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setStoredSession(data.access_token, data.user);
      setUser(data.user);
      return data.user;
    } finally {
      setAuthLoading(false);
    }
  }

  function logout() {
    clearStoredSession();
    setUser(null);
  }

  const role = user?.role || 'public';
  const canManageInfra = role === 'authority' || role === 'admin';
  const canAccessChildEye = role === 'caseworker' || role === 'admin';
  const canViewAudit = role === 'authority' || role === 'caseworker' || role === 'admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        authLoading,
        login,
        logout,
        canManageInfra,
        canAccessChildEye,
        canViewAudit,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
