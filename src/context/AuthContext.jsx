import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('hms_user') || 'null');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener('hms:auth-expired', onExpired);
    return () => window.removeEventListener('hms:auth-expired', onExpired);
  }, []);

  const persistSession = (data) => {
    const accessToken = data.accessToken || data.token;
    if (accessToken) localStorage.setItem('hms_token', accessToken);
    if (data.refreshToken) localStorage.setItem('hms_refresh_token', data.refreshToken);
    localStorage.setItem('hms_user', JSON.stringify(data.user));
    setUser(data.user);
  };

  const login = async (identifier, password) => {
    const data = await api.login({ identifier, password });
    persistSession(data);
    return data.user;
  };

  const registerPatient = async (payload) => {
    const data = await api.registerPatient(payload);
    persistSession(data);
    return data.user;
  };

  const logout = () => {
    const refreshToken = localStorage.getItem('hms_refresh_token');
    if (refreshToken) {
      api.logout(refreshToken).catch(() => {});
    }
    localStorage.removeItem('hms_token');
    localStorage.removeItem('hms_refresh_token');
    localStorage.removeItem('hms_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, registerPatient, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
