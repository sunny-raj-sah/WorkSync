import { useLocation, useNavigate } from 'react-router-dom';
import { Brand } from '../components/Layout.jsx';
import { LoginForm } from '../components/AuthForms.jsx';
import { roleHome } from '../utils/format.js';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <div className="auth-wrap">
      <div className="auth-card col gap-l">
        <Brand />
        <LoginForm onSuccess={(user) => navigate(location.state?.from || roleHome(user.role), { replace: true })} />
      </div>
    </div>
  );
}
