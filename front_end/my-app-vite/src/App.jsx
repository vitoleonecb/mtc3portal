import './App.css';
import { lazy, Suspense } from 'react';
import { RouterProvider, createBrowserRouter, createRoutesFromElements, Route } from "react-router-dom";

import { HomePage } from './pages/HomePage.jsx';
import { Root } from './layout/Root';
import { DropDown } from './Buttons';
import { ProgressProvider } from './context/ProgressContext';
import { OverlayProvider } from './context/OverlayContext.jsx';
import { StripeProvider } from './context/StripeContext.jsx';

const lazyNamed = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })));

const WorkshopPromptsEditor = lazyNamed(() => import('./pages/WorkshopsPromptsEditor'), 'WorkshopPromptsEditor');
const WorkshopMaterialsEditor = lazyNamed(() => import('./pages/WorkshopMaterialsEditor.jsx'), 'WorkshopMaterialsEditor');
const WorkshopMaterialsViewer = lazyNamed(() => import('./pages/WorkshopMaterialsViewer.jsx'), 'WorkshopMaterialsViewer');
const NavPage = lazyNamed(() => import('./pages/NavPage'), 'NavPage');
const DocumentationPage = lazyNamed(() => import('./pages/DocumentationPage'), 'DocumentationPage');
const Analytics = lazyNamed(() => import('./pages/Analytics'), 'Analytics');
const Settings = lazyNamed(() => import('./pages/Settings'), 'Settings');
const RegistrationPage = lazyNamed(() => import('./pages/RegistrationPage'), 'RegistrationPage');
const LogInPage = lazyNamed(() => import('./pages/LogInPage'), 'LogInPage');
const ResetPasswordPage = lazyNamed(() => import('./pages/ResetPasswordPage'), 'ResetPasswordPage');
const ConfirmEmailPage = lazyNamed(() => import('./pages/ConfirmEmailPage'), 'ConfirmEmailPage');
const WorkshopPromptsPage = lazyNamed(() => import('./pages/WorkshopPromptsPage'), 'WorkshopPromptsPage');
const WorkshopModules = lazyNamed(() => import('./pages/WorkshopModules'), 'WorkshopModules');
const WorkshopCreateForm = lazyNamed(() => import('./pages/WorkshopCreateForm'), 'WorkshopCreateForm');
const CycleConfigPage = lazyNamed(() => import('./pages/CycleConfigPage'), 'CycleConfigPage');
const ShowcasesPage = lazyNamed(() => import('./pages/ShowcasesPage'), 'ShowcasesPage');
const ShowcaseDetailPage = lazyNamed(() => import('./pages/ShowcaseDetailPage'), 'ShowcaseDetailPage');
const ShowcaseTicketViewPage = lazyNamed(() => import('./pages/ShowcaseTicketViewPage'), 'ShowcaseTicketViewPage');
const MembershipPage = lazyNamed(() => import('./pages/MembershipPage'), 'MembershipPage');
const TicketPurchasePage = lazyNamed(() => import('./pages/TicketPurchasePage'), 'TicketPurchasePage');
const RSVP = lazyNamed(() => import('./EdgePages'), 'RSVP');
const RsvpCheckinPage = lazyNamed(() => import('./pages/RsvpCheckinPage.jsx'), 'RsvpCheckinPage');
const RsvpScanner = lazyNamed(() => import('./pages/RsvpScanner.jsx'), 'RsvpScanner');
const CharacterStudio = lazyNamed(() => import('./pages/CharacterStudio.jsx'), 'CharacterStudio');
const ActivityPage = lazyNamed(() => import('./pages/ActivityPage.jsx'), 'ActivityPage');

function App() {
  const router = createBrowserRouter(
    createRoutesFromElements(
      <>
      <Route path="/character-studio" element={<CharacterStudio />} />
      <Route path="/" element={<Root />}>
        <Route path="workshops/:workshopId/modules" element={ <WorkshopModules /> } />
        <Route path="workshops/:workshopId/modules/:moduleId/prompts/:promptId" element={ <WorkshopPromptsPage /> } />
        <Route path="workshops/:workshopId/modules/:moduleId/prompts/edit" element={ <WorkshopPromptsEditor /> } />
        <Route path="workshops/:workshopId/materials" element={ <WorkshopMaterialsViewer /> } />
        <Route path="workshops/:workshopId/materials/edit" element={ <WorkshopMaterialsEditor /> } />
        <Route path="login" element={ <LogInPage /> } />
        <Route path="register" element={ <RegistrationPage /> } />
        <Route path="reset-password" element={ <ResetPasswordPage /> } />
        <Route path="confirm-email" element={ <ConfirmEmailPage /> } />
        <Route path="workshops/:workshopId/rsvp/:userId" element={ <RSVP /> } />
        <Route path="rsvp/checkin/:token" element={ <RsvpCheckinPage /> } />
        <Route path="admin/rsvp-scan" element={ <RsvpScanner /> } />
        <Route path="admin/cycle" element={ <CycleConfigPage /> } />
        <Route path="admin/activity" element={ <ActivityPage /> } />
        <Route path="showcases/:showcaseId/ticket" element={ <TicketPurchasePage /> } />
        <Route path="showcases/:showcaseId/ticket/view" element={ <ShowcaseTicketViewPage /> } />
        <Route path="showcases/:showcaseId" element={ <ShowcaseDetailPage /> } />
        <Route path="showcases" element={ <ShowcasesPage /> } />
        <Route path="membership" element={ <MembershipPage /> } />
        <Route path="workshops/create" element={ <WorkshopCreateForm /> } />
        <Route index element={<HomePage />} />
        <Route path="profile" element={ <Settings /> } />
        <Route path="analytics" element={ <Analytics /> } />
        <Route path="nav" element={ <NavPage /> } />
        <Route path="documentation" element={ <DocumentationPage /> } />
        <Route path="dropdown" element={ <DropDown options={['drag and drop','multiple choice','checkbox','annotation']} /> } />
      </Route>
      </>
  ));

  return (
    <ProgressProvider>
      <OverlayProvider>
        <StripeProvider>
          <Suspense fallback={<div className="appLoading" role="status">Loading…</div>}>
            <RouterProvider router={router} />
          </Suspense>
        </StripeProvider>
      </OverlayProvider>
    </ProgressProvider>
  );
}

export default App;
