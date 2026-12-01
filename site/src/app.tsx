import { Route, Routes } from 'react-router';
import { TooltipProvider } from './components/ui/tooltip';
import { AgentPage } from './pages/agent-page';
import { HomePage } from './pages/home-page';
import { NotFoundPage } from './pages/not-found-page';

export function App() {
  return (
    <TooltipProvider>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/agent/:id" element={<AgentPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </TooltipProvider>
  );
}
