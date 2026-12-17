import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { fetchCurrentUser, loginUser } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('sedms_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [logoutUnlockAt, setLogoutUnlockAt] = useState(() => {
    const saved = localStorage.getItem('sedms_logout_unlock_at');
    return saved ? Number(saved) : null;
  });
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [minimizedLiveClass, setMinimizedLiveClass] = useState(null);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('sedms_theme') === 'dark');

  const clearSession = useCallback(() => {
    localStorage.removeItem('sedms_token');
    localStorage.removeItem('sedms_user');
    localStorage.removeItem('sedms_session_expires_at');
    localStorage.removeItem('sedms_logout_unlock_at');
    setUser(null);
    setLogoutUnlockAt(null);
    setRemainingSeconds(0);
    setMinimizedLiveClass(null);
  }, []);

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem('sedms_theme', next ? 'dark' : 'light');
      return next;
    });
  };

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem('sedms_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const data = await fetchCurrentUser();
      setUser(data.user);
      setSettings(data.settings || {});
      localStorage.setItem('sedms_user', JSON.stringify(data.user));
      if (data.logoutUnlockAt) {
        setLogoutUnlockAt(data.logoutUnlockAt);
        localStorage.setItem('sedms_logout_unlock_at', String(data.logoutUnlockAt));
      } else {
        setLogoutUnlockAt(null);
        localStorage.removeItem('sedms_logout_unlock_at');
      }
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  // 6-second lock countdown for Student manual Logout (page stays logged in after 6s)
  useEffect(() => {
    if (!user || user.role !== 'student' || !logoutUnlockAt) {
      setRemainingSeconds(0);
      return;
    }

    const tick = () => {
      const diffSec = Math.max(0, Math.ceil((logoutUnlockAt - Date.now()) / 1000));
      setRemainingSeconds(diffSec);
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [user, logoutUnlockAt]);

  const login = async (credentials) => {
    const data = await loginUser(credentials);
    localStorage.setItem('sedms_token', data.token);
    localStorage.setItem('sedms_user', JSON.stringify(data.user));
    if (data.logoutUnlockAt) {
      localStorage.setItem('sedms_logout_unlock_at', String(data.logoutUnlockAt));
      setLogoutUnlockAt(data.logoutUnlockAt);
      setRemainingSeconds(Math.max(0, Math.ceil((data.logoutUnlockAt - Date.now()) / 1000)));
    } else {
      localStorage.removeItem('sedms_logout_unlock_at');
      setLogoutUnlockAt(null);
      setRemainingSeconds(0);
    }
    if (data.studentLogoutLockSeconds !== undefined) {
      setSettings((prev) => ({
        ...prev,
        student_logout_lock_seconds: String(data.studentLogoutLockSeconds),
      }));
    }
    setUser(data.user);
    return data.user;
  };

  const canLogout = user?.role !== 'student' || remainingSeconds === 0;

  const logout = () => {
    if (!canLogout) return;
    clearSession();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        settings,
        loading,
        login,
        logout,
        canLogout,
        refreshProfile,
        remainingSeconds,
        minimizedLiveClass,
        setMinimizedLiveClass,
        darkMode,
        toggleDarkMode,
      }}
    >
      <div className={darkMode ? 'theme-dark min-h-screen' : 'min-h-screen'}>
        {children}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
