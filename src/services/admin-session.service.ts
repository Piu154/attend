import { Injectable } from '@nestjs/common';

@Injectable()
export class AdminSessionService {
  private sessions = new Map<string, any>();

  create(sessionId: string, admin: any) {
    console.log('Creating session:', sessionId);

    this.sessions.set(sessionId, {
      admin,
      isAdmin: true,
    });

    console.log('Total sessions:', this.sessions.size);
  }

  async validate(sessionId: string) {
    console.log('Validating session:', sessionId);
    console.log('Available sessions:', [...this.sessions.keys()]);

    const session = this.sessions.get(sessionId);

    console.log('Session found:', !!session);

    return session || null;
  }

  destroy(sessionId: string) {
    this.sessions.delete(sessionId);
  }
}