/** `npm run start:api`: fala com a API real do protheus-queue-bridge via proxy. */
export const environment = {
  modo: 'api' as 'simulado' | 'api',
  apiUrl: '/v1',
};
