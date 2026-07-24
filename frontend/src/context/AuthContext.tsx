import React, { createContext, useContext, useState } from 'react';
import { ApiClient } from '../api/client';

interface AuthContextType {
  isAuthenticated: boolean;
  token: string | null;
  username: string | null;
  login: (token: string, username: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType>({
  isAuthenticated: false,
  token: null,
  username: null,
  login: () => {},
  logout: () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setTokenState] = useState<string | null>(ApiClient.getToken());
  const [username, setUsername] = useState<string | null>(localStorage.getItem('rust_web_admin_user'));

  const login = (newToken: string, newUsername: string) => {
    ApiClient.setToken(newToken);
    localStorage.setItem('rust_web_admin_user', newUsername);
    setTokenState(newToken);
    setUsername(newUsername);
  };

  const logout = () => {
    ApiClient.setToken(null);
    localStorage.removeItem('rust_web_admin_user');
    setTokenState(null);
    setUsername(null);
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: !!token,
        token,
        username,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
