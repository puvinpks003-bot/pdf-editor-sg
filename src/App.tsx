import React, { useEffect } from 'react';
import { useEditorStore } from './store/useEditorStore';
import { LandingScreen } from './components/Landing/LandingScreen';
import { TopToolbar } from './components/Toolbar/TopToolbar';
import { BottomFloatingBar } from './components/Toolbar/BottomFloatingBar';
import { ThumbnailSidebar } from './components/Sidebar/ThumbnailSidebar';
import { Workspace } from './components/PageCanvas/Workspace';
import { SignModal } from './components/Modals/SignModal';
import { FindReplacePanel } from './components/Modals/FindReplacePanel';
import { ExportModal } from './components/Modals/ExportModal';

export const App: React.FC = () => {
  const hasDocument = useEditorStore((s) => s.hasDocument);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const state = useEditorStore.getState();
      if (!state.hasDocument) return;

      const target = e.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const isMod = e.ctrlKey || e.metaKey;

      if (isMod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        state.setFindReplaceOpen(true);
        return;
      }

      if (isMod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (!isTypingField) {
          e.preventDefault();
          state.undo();
        }
        return;
      }

      if (
        (isMod && e.key.toLowerCase() === 'y') ||
        (isMod && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        if (!isTypingField) {
          e.preventDefault();
          state.redo();
        }
        return;
      }

      if (e.key === 'Escape') {
        state.setSelectedElementId(null);
        state.setPendingImageData(null);
        state.setPendingSignature(null);
        state.setActiveTool('select');
        return;
      }

      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        !isTypingField &&
        state.selectedElementId
      ) {
        e.preventDefault();
        state.deleteElement(state.selectedElementId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (!hasDocument) {
    return <LandingScreen />;
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#f3f4f6]">
      <TopToolbar />
      <div className="flex flex-1 overflow-hidden">
        <ThumbnailSidebar />
        <Workspace />
      </div>
      <BottomFloatingBar />
      <SignModal />
      <FindReplacePanel />
      <ExportModal />
    </div>
  );
};

export default App;
