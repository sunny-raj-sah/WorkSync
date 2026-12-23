import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '../components/ui.jsx';

export default function NotFound() {
  return <div className="auth-wrap"><EmptyState icon={Compass} title="Page not found" text="The page you are looking for does not exist or was moved." action={<Link className="btn primary" to="/">Go home</Link>} /></div>;
}
