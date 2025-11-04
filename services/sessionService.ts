
import { Session, SessionData } from '../types';

const STORAGE_KEY = 'ai_text_analyzer_sessions';

export const getSessions = (): Session[] => {
  try {
    const savedSessions = localStorage.getItem(STORAGE_KEY);
    if (savedSessions) {
      const sessions = JSON.parse(savedSessions) as Session[];
      // Sort sessions from newest to oldest
      return sessions.sort((a, b) => b.id - a.id);
    }
    return [];
  } catch (error) {
    console.error("Failed to retrieve sessions from local storage:", error);
    return [];
  }
};

export const saveSession = (sessionData: SessionData): void => {
  try {
    const sessions = getSessions();
    const newSession: Session = {
      ...sessionData,
      id: Date.now(),
    };
    const updatedSessions = [...sessions, newSession];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedSessions));
  } catch (error) {
    console.error("Failed to save session to local storage:", error);
  }
};

export const deleteSession = (sessionId: number): void => {
  try {
    const sessions = getSessions();
    const updatedSessions = sessions.filter(session => session.id !== sessionId);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedSessions));
  } catch (error) {
    console.error("Failed to delete session from local storage:", error);
  }
};
