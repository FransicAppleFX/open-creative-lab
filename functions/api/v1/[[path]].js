import { proxyModelBRequest } from '../../../worker/bff-proxy.js';

export async function onRequest(context) {
  const rawPath = context.params?.path;
  const subpath = Array.isArray(rawPath) ? rawPath.join('/') : String(rawPath || '');
  return proxyModelBRequest(context.request, context.env, subpath);
}
