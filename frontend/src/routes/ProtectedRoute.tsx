import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { RefreshCw } from 'lucide-react';

export const ProtectedRoute: React.FC = () => {
  const location = useLocation();
  const { isAuthenticated, checkedSession } = useAuthStore();

  if (!checkedSession) {
    return (
      <div className="min-h-screen bg-neutral-950 flex justify-center items-center">
        <RefreshCw className="w-8 h-8 text-indigo-500 animate-spin" />
      </div>
    );
  }

  return isAuthenticated ? <Outlet /> : <Navigate to="/login" replace state={{ returnTo: location.pathname + location.search + location.hash }} />;
};
