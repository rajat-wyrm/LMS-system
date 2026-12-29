import { useCallback, useMemo, useState } from 'react';
import {
  ADMIN_SIDEBAR_STORAGE_KEY,
  AdminSidebarContext,
  SIDEBAR_WIDTH_COLLAPSED,
  SIDEBAR_WIDTH_EXPANDED,
} from './adminSidebarState';

function readCollapsedFromStorage() {
  try {
    return localStorage.getItem(ADMIN_SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function AdminSidebarProvider({ children }) {
  const [collapsed, setCollapsed] = useState(readCollapsedFromStorage);
  const [mobileOpen, setMobileOpen] = useState(false);
  const setCollapsedPersisted = useCallback((value) => {
    setCollapsed(value);
    try {
      localStorage.setItem(ADMIN_SIDEBAR_STORAGE_KEY, String(value));
    } catch {
      /* ignore */
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(ADMIN_SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const toggleMobileSidebar = useCallback(() => {
    setMobileOpen((prev) => !prev);
  }, []);

  const closeMobileSidebar = useCallback(() => {
    setMobileOpen(false);
  }, []);

  const sidebarWidth = collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED;

  const value = useMemo(
    () => ({
      collapsed,
      toggleCollapsed,
      setCollapsed: setCollapsedPersisted,
      sidebarWidth,
      mobileOpen,
      toggleMobileSidebar,
      closeMobileSidebar,
    }),
    [collapsed, toggleCollapsed, setCollapsedPersisted, sidebarWidth, mobileOpen, toggleMobileSidebar, closeMobileSidebar]
  );

  return (
    <AdminSidebarContext.Provider value={value}>{children}</AdminSidebarContext.Provider>
  );
}
