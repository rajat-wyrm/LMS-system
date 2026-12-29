import { createContext, useContext } from 'react';

export const ADMIN_SIDEBAR_STORAGE_KEY = 'admin-sidebar-collapsed';
export const SIDEBAR_WIDTH_EXPANDED = 280;
export const SIDEBAR_WIDTH_COLLAPSED = 84;

export const AdminSidebarContext = createContext(null);

export function useAdminSidebar() {
  const ctx = useContext(AdminSidebarContext);
  if (!ctx) {
    throw new Error('useAdminSidebar must be used within AdminSidebarProvider');
  }
  return ctx;
}
