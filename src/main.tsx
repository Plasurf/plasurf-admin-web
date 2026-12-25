import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import './styles/global.css';
import { createQueryClient } from './app/queryClient';
import { theme } from './app/theme';
import { router } from './app/router';
import { ClientProvider } from './clients/ClientProvider';
import { loadClients } from './clients';

const queryClient = createQueryClient();
const { clients, DevPanel } = await loadClients();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme}>
      <Notifications position="top-right" />
      <QueryClientProvider client={queryClient}>
        <ClientProvider clients={clients} DevPanel={DevPanel}>
          <RouterProvider router={router} />
        </ClientProvider>
      </QueryClientProvider>
    </MantineProvider>
  </StrictMode>,
);
