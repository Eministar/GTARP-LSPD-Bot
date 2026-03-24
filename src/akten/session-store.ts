import { randomUUID } from 'node:crypto';
import type { WizardSession } from '../types.js';

const SESSION_TTL_MS = 30 * 60 * 1000;

export class WizardSessionStore {
  private readonly sessions = new Map<string, WizardSession>();

  public start(userId: string, caseTypeId: string, pageCount: number, panelId?: string): WizardSession {
    this.cleanup();

    const session: WizardSession = {
      id: randomUUID(),
      userId,
      caseTypeId,
      pageCount,
      values: {},
      createdAt: Date.now(),
      ...(panelId ? { panelId } : {}),
    };

    this.sessions.set(session.id, session);

    return session;
  }

  public get(sessionId: string, userId: string): WizardSession | undefined {
    this.cleanup();

    const session = this.sessions.get(sessionId);

    if (!session || session.userId !== userId) {
      return undefined;
    }

    return session;
  }

  public merge(sessionId: string, userId: string, values: Record<string, string>): WizardSession | undefined {
    const session = this.get(sessionId, userId);

    if (!session) {
      return undefined;
    }

    const nextSession: WizardSession = {
      ...session,
      values: {
        ...session.values,
        ...values,
      },
    };

    this.sessions.set(sessionId, nextSession);

    return nextSession;
  }

  public consume(sessionId: string, userId: string): WizardSession | undefined {
    const session = this.get(sessionId, userId);

    if (!session) {
      return undefined;
    }

    this.sessions.delete(sessionId);

    return session;
  }

  private cleanup(): void {
    const now = Date.now();

    for (const [sessionId, session] of this.sessions.entries()) {
      if (now - session.createdAt > SESSION_TTL_MS) {
        this.sessions.delete(sessionId);
      }
    }
  }
}
