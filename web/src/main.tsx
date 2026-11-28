import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { UserApp } from './user/UserApp.tsx';
import { AdminApp } from './admin/AdminApp.tsx';
import './styles.css';

const basePath = document.querySelector('base')?.getAttribute('href') ?? '/';
const isAdmin = window.location.pathname.startsWith(`${basePath}admin`);

createRoot(document.getElementById('root')!).render(<StrictMode>{isAdmin ? <AdminApp /> : <UserApp />}</StrictMode>);
