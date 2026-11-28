import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { UserApp } from './user/UserApp.tsx';
import { AdminApp } from './admin/AdminApp.tsx';
import './styles.css';

const isAdmin = window.location.pathname.replace(/\/+$/, '').startsWith('/admin');

createRoot(document.getElementById('root')!).render(<StrictMode>{isAdmin ? <AdminApp /> : <UserApp />}</StrictMode>);
