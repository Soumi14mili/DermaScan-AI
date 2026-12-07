import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import type { ReactNode } from 'react'
import { AuthProvider, useAuth } from '@/context/AuthContext'
import AppShell from '@/layouts/AppShell'
import Landing from '@/pages/Landing'
import Admin from '@/pages/Admin'
import Auth from '@/pages/Auth'
import Compare from '@/pages/Compare'
import ForgotPassword from '@/pages/ForgotPassword'
import Dashboard from '@/pages/Dashboard'
import HistoryPage from '@/pages/History'
import Ingredients from '@/pages/Ingredients'
import ProductDetail from '@/pages/ProductDetail'
import ProductsCatalog from '@/pages/Products'
import Profile from '@/pages/Profile'
import Progress from '@/pages/Progress'
import Recommendations from '@/pages/Recommendations'
import Report from '@/pages/Report'
import Routine from '@/pages/Routine'
import ScanPage from '@/pages/Scan'

function ProtectedRoute({ children, adminOnly = false }: { children: ReactNode; adminOnly?: boolean }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-bone font-mono text-xs uppercase tracking-widest text-muted">
        Loading session…
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (adminOnly && user.role !== 'admin') return <Navigate to="/dashboard" replace />
  return <AppShell>{children}</AppShell>
}

function AnalysisAliasRedirect() {
  const { id } = useParams()
  return <Navigate to={id ? `/analysis/${id}` : '/analysis'} replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Auth mode="login" />} />
          <Route path="/register" element={<Auth mode="register" />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/products" element={<ProductsCatalog />} />
          <Route path="/products/:id" element={<ProductDetail />} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/scan" element={<ProtectedRoute><ScanPage /></ProtectedRoute>} />
          <Route path="/analysis" element={<ProtectedRoute><Report /></ProtectedRoute>} />
          <Route path="/analysis/:id" element={<ProtectedRoute><Report /></ProtectedRoute>} />
          <Route path="/recommendations" element={<ProtectedRoute><Recommendations /></ProtectedRoute>} />
          <Route path="/routine" element={<ProtectedRoute><Routine /></ProtectedRoute>} />
          <Route path="/progress" element={<ProtectedRoute><Progress /></ProtectedRoute>} />
          <Route path="/history" element={<ProtectedRoute><HistoryPage /></ProtectedRoute>} />
          <Route path="/compare" element={<ProtectedRoute><Compare /></ProtectedRoute>} />
          <Route path="/ingredients" element={<ProtectedRoute><Ingredients /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute adminOnly><Admin /></ProtectedRoute>} />
          {/* Compatibility aliases */}
          <Route path="/app" element={<Navigate to="/dashboard" replace />} />
          <Route path="/app/scan" element={<Navigate to="/scan" replace />} />
          <Route path="/app/report" element={<Navigate to="/analysis" replace />} />
          <Route path="/app/report/:id" element={<AnalysisAliasRedirect />} />
          <Route path="/app/products" element={<Navigate to="/recommendations" replace />} />
          <Route path="/app/routine" element={<Navigate to="/routine" replace />} />
          <Route path="/app/progress" element={<Navigate to="/progress" replace />} />
          <Route path="/app/history" element={<Navigate to="/history" replace />} />
          <Route path="/app/compare" element={<Navigate to="/compare" replace />} />
          <Route path="/app/ingredients" element={<Navigate to="/ingredients" replace />} />
          <Route path="/app/profile" element={<Navigate to="/profile" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
