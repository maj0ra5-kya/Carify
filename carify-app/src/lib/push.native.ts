// Su iPhone/Android l'app nativa programma i promemoria direttamente sul telefono (vedi notifications.ts).
export interface PushJob {
  key: string;
  when: number;
  title: string;
  body: string;
  url: string;
}
export const PUSH_SERVER = '';
export const pushCapable = false;
export const needsInstall = false;
export async function syncPush(_jobs: PushJob[], _enabled: boolean) {}
export type TestPushResult = 'ok' | 'permission' | 'not-registered' | 'too-soon' | 'error';
export async function sendTestPush(_jobs: PushJob[]): Promise<TestPushResult> {
  return 'error';
}
export function setIconBadge(_count: number) {}
