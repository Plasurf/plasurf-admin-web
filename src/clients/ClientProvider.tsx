import { createContext, useContext, type ReactNode } from 'react';
import type { AdminClients } from './ports';

const ClientContext = createContext<AdminClients | null>(null);

export function ClientProvider({ clients, children }: { clients: AdminClients; children: ReactNode }) {
  return <ClientContext.Provider value={clients}>{children}</ClientContext.Provider>;
}

export function useClients(): AdminClients {
  const clients = useContext(ClientContext);
  if (!clients) throw new Error('ClientProvider 안에서 사용해야 합니다.');
  return clients;
}
