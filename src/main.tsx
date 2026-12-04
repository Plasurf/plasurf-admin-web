import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { MantineProvider, createTheme } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import { createQueryClient } from './app/queryClient';
import { router } from './app/router';
import { ClientProvider } from './clients/ClientProvider';
import { createClients } from './clients';

const theme = createTheme({ primaryColor: 'indigo' });
const queryClient = createQueryClient();
const clients = createClients();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme}>
      <Notifications position="top-right" />
      <QueryClientProvider client={queryClient}>
        <ClientProvider clients={clients}>
          <RouterProvider router={router} />
        </ClientProvider>
      </QueryClientProvider>
    </MantineProvider>
  </StrictMode>,
);
