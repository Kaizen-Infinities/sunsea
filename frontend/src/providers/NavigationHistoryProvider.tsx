import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { NavigationType, useLocation, useNavigate, useNavigationType } from "react-router-dom";

const STORAGE_KEY = "sunsea_nav_history_stack";
const DASHBOARD_PATH = "/dashboard";
const PUBLIC_PATHS = new Set(["/login", "/reset-password", "/force-password-reset", "/unauthorized"]);

function normalizeDashboardPath(pathname: string, search: string): string {
  if (!pathname || pathname === "/" || pathname === DASHBOARD_PATH) {
    return DASHBOARD_PATH;
  }
  return `${pathname}${search}`;
}

export function isDashboardRoute(pathname: string): boolean {
  return !pathname || pathname === "/" || pathname === DASHBOARD_PATH;
}

function readStoredStack(): string[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((x) => typeof x === "string")) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return [DASHBOARD_PATH];
}

function writeStoredStack(stack: string[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stack));
  } catch {
    // ignore storage errors
  }
}

interface NavigationHistoryContextValue {
  /** Navigate one step backward in the recorded route stack, stopping cleanly at /dashboard. */
  goBack: () => boolean;
  /** Whether the user is currently on the Dashboard anchor route. */
  isAtDashboard: boolean;
}

const NavigationHistoryContext = createContext<NavigationHistoryContextValue | null>(null);

// Module-level bridge so non-hook utilities (e.g. discardAndLeave) can invoke the same safe back.
let globalSafeBack: (() => boolean) | null = null;

export function triggerSafeBack(): boolean {
  if (globalSafeBack) return globalSafeBack();
  return false;
}

export const NavigationHistoryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();

  const stackRef = useRef<string[]>(readStoredStack());
  const pendingBackTargetRef = useRef<string | null>(null);

  const fullPath = useMemo(
    () => normalizeDashboardPath(location.pathname, location.search),
    [location.pathname, location.search]
  );

  // Keep ordered stack synchronized with React Router location transitions
  useEffect(() => {
    const pathname = location.pathname;

    // Dashboard and auth pages anchor/reset the stack to ["/dashboard"]
    if (isDashboardRoute(pathname) || PUBLIC_PATHS.has(pathname)) {
      pendingBackTargetRef.current = null;
      stackRef.current = [DASHBOARD_PATH];
      writeStoredStack(stackRef.current);
      return;
    }

    // If goBack() just mutated stackRef and navigated with replace:true, don't re-mutate
    if (pendingBackTargetRef.current === fullPath) {
      pendingBackTargetRef.current = null;
      return;
    }

    const stack = [...stackRef.current];
    const currentTop = stack[stack.length - 1];

    if (navigationType === NavigationType.Pop) {
      const existingIdx = stack.lastIndexOf(fullPath);
      if (existingIdx !== -1) {
        stackRef.current = stack.slice(0, existingIdx + 1);
      } else if (stack.length === 0) {
        stackRef.current = [DASHBOARD_PATH, fullPath];
      } else {
        stackRef.current = [...stack, fullPath];
      }
      writeStoredStack(stackRef.current);
      return;
    }

    if (navigationType === NavigationType.Replace) {
      if (currentTop === fullPath) return;
      if (stack.length === 0) {
        stackRef.current = [DASHBOARD_PATH, fullPath];
      } else {
        stack[stack.length - 1] = fullPath;
        stackRef.current = stack;
      }
      writeStoredStack(stackRef.current);
      return;
    }

    // NavigationType.Push
    if (currentTop !== fullPath) {
      // Collapse form-save return loops: e.g. /customers -> /customers/create -> /customers
      if (
        stack.length >= 2 &&
        stack[stack.length - 2] === fullPath &&
        /\/(create|edit|new|add)(\/|$)/i.test(currentTop || "")
      ) {
        stackRef.current = stack.slice(0, stack.length - 1);
      } else {
        stackRef.current = [...stack, fullPath];
      }
      writeStoredStack(stackRef.current);
    }
  }, [fullPath, location.pathname, navigationType]);

  const goBack = useCallback((): boolean => {
    // Hard stop at Dashboard (or auth screens): never navigate behind Dashboard
    if (isDashboardRoute(location.pathname) || PUBLIC_PATHS.has(location.pathname)) {
      pendingBackTargetRef.current = null;
      stackRef.current = [DASHBOARD_PATH];
      writeStoredStack(stackRef.current);
      return false;
    }

    // Ignore duplicate goBack calls within the same commit while navigation is already in flight
    if (pendingBackTargetRef.current !== null && pendingBackTargetRef.current !== fullPath) {
      return true;
    }

    const stack = [...stackRef.current];
    if (stack.length > 0 && stack[stack.length - 1] === fullPath) {
      stack.pop();
    } else if (stack.length > 1) {
      stack.pop();
    }

    const target = stack.length > 0 ? stack[stack.length - 1] : DASHBOARD_PATH;
    stackRef.current = target === DASHBOARD_PATH ? [DASHBOARD_PATH] : stack;
    writeStoredStack(stackRef.current);

    pendingBackTargetRef.current = target;
    navigate(target, { replace: true });
    return true;
  }, [fullPath, location.pathname, navigate]);

  useEffect(() => {
    globalSafeBack = goBack;
    return () => {
      if (globalSafeBack === goBack) {
        globalSafeBack = null;
      }
    };
  }, [goBack]);

  const isAtDashboard = isDashboardRoute(location.pathname);

  const value = useMemo(
    () => ({ goBack, isAtDashboard }),
    [goBack, isAtDashboard]
  );

  return (
    <NavigationHistoryContext.Provider value={value}>
      {children}
    </NavigationHistoryContext.Provider>
  );
};

/**
 * Returns a `goBack()` callback that walks back sequentially through visited routes
 * and stops permanently when it reaches `/dashboard`.
 */
export function useSafeBack(): NavigationHistoryContextValue {
  const ctx = useContext(NavigationHistoryContext);
  const navigate = useNavigate();
  const location = useLocation();

  const fallbackGoBack = useCallback((): boolean => {
    if (isDashboardRoute(location.pathname) || PUBLIC_PATHS.has(location.pathname)) {
      return false;
    }
    navigate(-1);
    return true;
  }, [location.pathname, navigate]);

  return ctx ?? { goBack: fallbackGoBack, isAtDashboard: isDashboardRoute(location.pathname) };
}
