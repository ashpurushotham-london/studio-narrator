import { DEFAULT_HOST_CODE, handle, type ApiRequest } from '../../maprollrun/src/shared/api';
import { blobsStore } from '../../maprollrun/src/shared/blobsStore';

// Map, Roll & Run API: one endpoint, rooms stored in Netlify Blobs.
// Reached at /api/maprollrun (see the redirect in netlify.toml).
export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return Response.json({ error: 'POST only' }, { status: 405 });
  let body: ApiRequest;
  try {
    body = (await req.json()) as ApiRequest;
  } catch {
    return Response.json({ error: 'Bad request' }, { status: 400 });
  }
  const res = await handle(blobsStore(), body, Date.now(), Math.random, process.env.MAPROLLRUN_HOST_CODE || DEFAULT_HOST_CODE);
  return Response.json(res.json, { status: res.status, headers: { 'cache-control': 'no-store' } });
};
