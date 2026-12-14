import React, { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from './hooks/reduxHooks';
import { initializeAuth } from './features/auth/authSlice';
import AppRoutes from './routes/AppRoutes';
import CommonLoader from './components/ui/Loader/CommonLoader';
import { SocketProvider } from './providers/SocketProvider';
import { NavigationHistoryProvider } from './providers/NavigationHistoryProvider';
import { focusPreviousFormField, shouldBackspaceMoveBackward } from './utils/focusNavigation';
// import ErrorBoundary from './components/common/ErrorBoundary';

const App: React.FC = () => {
  const dispatch = useAppDispatch();
  const { isInitialized } = useAppSelector((state) => state.auth);

  useEffect(() => {
    dispatch(initializeAuth());
  }, [dispatch]);

  // Global Backspace -> previous field fallback for forms/modals without useFormKeyboardNav
  useEffect(() => {
    const handleGlobalBackspace = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== "Backspace" || e.ctrlKey || e.altKey || e.metaKey) return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (!activeEl || activeEl === document.body) return;
      if (!activeEl.closest("form, [role='dialog']")) return;
      if (activeEl.closest("[data-busy-table], [aria-expanded='true'], [data-dropdown-open='true']")) return;
      if (!shouldBackspaceMoveBackward(activeEl)) return;

      if (focusPreviousFormField(activeEl)) {
        e.preventDefault();
      }
    };

    document.addEventListener("keydown", handleGlobalBackspace);
    return () => document.removeEventListener("keydown", handleGlobalBackspace);
  }, []);

  if (!isInitialized) {
    return (
      <CommonLoader text="Loading..." />
    );
  }

  return (
    // <ErrorBoundary>
      <NavigationHistoryProvider>
        <SocketProvider>
          <AppRoutes />
        </SocketProvider>
      </NavigationHistoryProvider>
    // </ErrorBoundary>
  );
};

export default App;