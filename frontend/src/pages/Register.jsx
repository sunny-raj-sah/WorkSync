import { useNavigate } from 'react-router-dom';
import { Brand } from '../components/Layout.jsx';
import { RegisterForm } from '../components/AuthForms.jsx';
import { roleHome } from '../utils/format.js';

export default function Register() {
  const navigate = useNavigate();
  return (
    <div className="auth-wrap">
      <div className="auth-card col gap-l">
        <Brand />
        <RegisterForm onSuccess={(user) => navigate(roleHome(user.role), { replace: true })} />
      </div>
    </div>
  );
}
