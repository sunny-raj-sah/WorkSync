import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { roleHome } from '../utils/format.js';
import { Spinner } from './ui.jsx';

export const FullPageSpinner = () => <div style={{ height: '100vh', display: 'grid', placeItems: 'center' }} role="status" aria-label="Loading"><Spinner size={32} /></div>;

export default function ProtectedRoute({ role }) {
  const { user, initializing } = useSelector((s) => s.auth);
  const location = useLocation();
  if (initializing) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (role && user.role !== role) return <Navigate to={roleHome(user.role)} replace />;
  return <Outlet />;
}

export function PublicOnly() {
  const { user, initializing } = useSelector((s) => s.auth);
  if (initializing) return <FullPageSpinner />;
  return user ? <Navigate to={roleHome(user.role)} replace /> : <Outlet />;
}
