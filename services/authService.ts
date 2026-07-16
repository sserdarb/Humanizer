// services/authService.ts
// This tool has no server of its own, so identity comes entirely from the
// shared PPG toolbox-auth SSO session (set by the PPG panel's SSO redirect
// before this app loads). There is no local login here — call
// checkSsoSession() once on mount to learn who is using the tool.

export interface ToolboxUser {
  email: string;
  name: string;
  role: string;
}

export const checkSsoSession = async (): Promise<ToolboxUser | null> => {
  try {
    const res = await fetch('/toolbox/auth/me', { credentials: 'include' });
    if (!res.ok) return null;
    const data = await res.json();
    return { email: data.email, name: data.name || data.email, role: data.role || 'User' };
  } catch {
    return null;
  }
};
