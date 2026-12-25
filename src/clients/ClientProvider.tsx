import { createContext, useContext, type ComponentType, type ReactNode } from 'react';
import type { AdminClients } from './ports';

const ClientContext = createContext<AdminClients | null>(null);
const DevPanelContext = createContext<ComponentType | null>(null);

export function ClientProvider({
  clients,
  DevPanel = null,
  children,
}: {
  clients: AdminClients;
  DevPanel?: ComponentType | null;
  children: ReactNode;
}) {
  return (
    <ClientContext.Provider value={clients}>
      <DevPanelContext.Provider value={DevPanel}>{children}</DevPanelContext.Provider>
    </ClientContext.Provider>
  );
}

export function useClients(): AdminClients {
  const clients = useContext(ClientContext);
  if (!clients) throw new Error('ClientProvider 안에서 사용해야 합니다.');
  return clients;
}

/** mock 모드의 개발 패널(없으면 null) */
export function useDevPanel(): ComponentType | null {
  return useContext(DevPanelContext);
}
