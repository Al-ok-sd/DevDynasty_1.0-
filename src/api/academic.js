import { api } from './client.js';

export const getAcademicSnapshot = async () => (await api('/academic')).data;

export const runAcademicAction = async (action, args, revision) =>
  (await api(`/academic/actions/${encodeURIComponent(action)}`, {
    method: 'POST',
    body: { args, revision },
  })).data;
