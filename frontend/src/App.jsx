import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchMe, logout } from './features/auth/authSlice.js';
import { TOKEN_KEY } from './services/api.js';
import Layout from './components/Layout.jsx';
import ProtectedRoute, { PublicOnly, FullPageSpinner } from './components/ProtectedRoute.jsx';
import Toasts from './components/Toasts.jsx';
import { roleHome } from './utils/format.js';

// Route-level code splitting keeps the first load small.
const Landing = lazy(() => import('./pages/Landing.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const ManagerDashboard = lazy(() => import('./pages/ManagerDashboard.jsx'));
const MemberDashboard = lazy(() => import('./pages/MemberDashboard.jsx'));
const Projects = lazy(() => import('./pages/Projects.jsx'));
const ProjectForm = lazy(() => import('./pages/ProjectForm.jsx'));
const ProjectDetails = lazy(() => import('./pages/ProjectDetails.jsx'));
const TaskDetails = lazy(() => import('./pages/TaskDetails.jsx'));
const Activity = lazy(() => import('./pages/Activity.jsx'));
const MyAnalytics = lazy(() => import('./pages/MyAnalytics.jsx'));
const Tasks = lazy(() => import('./pages/Tasks.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));
const TeamMember = lazy(() => import('./pages/TeamMember.jsx'));
const Team = lazy(() => import('./pages/Team.jsx'));
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const AIInsights = lazy(() => import('./pages/AIInsights.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

function HomeRedirect() {
  const user = useSelector((s) => s.auth.user);
  return <Navigate to={roleHome(user.role)} replace />;
}

export default function App() {
  const dispatch = useDispatch();
  useEffect(() => { if (localStorage.getItem(TOKEN_KEY)) dispatch(fetchMe()); }, [dispatch]);
  useEffect(() => {
    const expired = () => dispatch(logout());
    window.addEventListener('auth:expired', expired);
    return () => window.removeEventListener('auth:expired', expired);
  }, [dispatch]);

  return (
    <>
      <Suspense fallback={<FullPageSpinner />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route element={<PublicOnly />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/dashboard" element={<HomeRedirect />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/projects/:id" element={<ProjectDetails />} />
              <Route path="/tasks/:id" element={<TaskDetails />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/activity" element={<Activity />} />
              <Route element={<ProtectedRoute role="manager" />}>
                <Route path="/manager/dashboard" element={<ManagerDashboard />} />
                <Route path="/projects/new" element={<ProjectForm />} />
                <Route path="/projects/:id/edit" element={<ProjectForm />} />
                <Route path="/team" element={<Team />} />
                <Route path="/team/:id" element={<TeamMember />} />
                <Route path="/analytics" element={<Analytics />} />
                <Route path="/ai-insights" element={<AIInsights />} />
              </Route>
              <Route element={<ProtectedRoute role="member" />}>
                <Route path="/member/dashboard" element={<MemberDashboard />} />
                <Route path="/my-analytics" element={<MyAnalytics />} />
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <Toasts />
    </>
  );
}
