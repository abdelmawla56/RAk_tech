import { createApiHandler, getProviders } from '../apps/api/dist/index.js';

const handler = createApiHandler(getProviders(process.env));

export default async function vercelHandler(request: Request): Promise<Response> {
  return handler(request);
}

export const config = {
  runtime: 'nodejs',
};
