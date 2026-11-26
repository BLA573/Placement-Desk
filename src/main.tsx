import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { DemoProvider } from './store';
import { Layout } from './components/layout';
import { Dashboard } from './pages/dashboard';
import { NotFound } from './pages/not-found';
import './styles.css';

const CasesPage = lazy(() => import('./pages/cases').then(module => ({ default: module.CasesPage })));
const CaseForm = lazy(() => import('./pages/case-form').then(module => ({ default: module.CaseForm })));
const DocumentIntake = lazy(() => import('./pages/document-intake').then(module => ({ default: module.DocumentIntake })));
const CaseProfile = lazy(() => import('./pages/case-profile').then(module => ({ default: module.CaseProfile })));
const RemindersPage = lazy(() => import('./pages/reminders').then(module => ({ default: module.RemindersPage })));

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><DemoProvider><Suspense fallback={<main className="recovery" role="status">Opening the workspace…</main>}><Routes><Route element={<Layout />}><Route index element={<Dashboard />} /><Route path="cases" element={<CasesPage />} /><Route path="cases/new" element={<CaseForm />} /><Route path="cases/new/documents" element={<DocumentIntake />} /><Route path="cases/:caseId/documents" element={<DocumentIntake />} /><Route path="cases/:caseId" element={<CaseProfile />} /><Route path="cases/:caseId/edit" element={<CaseForm />} /><Route path="reminders" element={<RemindersPage />} /><Route path="*" element={<NotFound />} /></Route></Routes></Suspense></DemoProvider></BrowserRouter></StrictMode>);
