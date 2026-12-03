/** @jest-environment node */
import { NextRequest } from 'next/server';
import { GET } from './route';
import { ACCESS_COOKIE, apiBaseUrl } from '@/lib/auth/serverSession';

const originalFetch = global.fetch;
const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
});

afterEach(() => { global.fetch = originalFetch; });

it.each([
  ['modelos-inspecao/publicados', '/api/modelos-inspecao/publicados'],
  ['modelos-inspecao/42', '/api/modelos-inspecao/42'],
  ['inspecoes', '/api/v1/inspecoes'],
  ['inspecoes/42/snapshot', '/api/v1/inspecoes/42/snapshot'],
])('encaminha %s para o caminho correto do backend', async (path, backendPath) => {
  fetchMock.mockResolvedValueOnce(Response.json([]));
  const request = new NextRequest(`http://localhost/api/v1/${path}?page=0&size=10`, {
    headers: { cookie: `${ACCESS_COOKIE}=test-token` },
  });

  const response = await GET(request, { params: Promise.resolve({ path: path.split('/') }) });

  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [target, options] = fetchMock.mock.calls[0];
  expect(new URL(target).pathname).toBe(backendPath);
  expect(new URL(target).origin).toBe(new URL(apiBaseUrl).origin);
  expect(new URL(target).search).toBe('?page=0&size=10');
  expect(options.headers.get('Authorization')).toBe('Bearer test-token');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual([]);
});

it('preserva o 404 do backend sem apresentar uma lista vazia', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ message: 'Rota indisponível.' }, { status: 404 }));
  const request = new NextRequest('http://localhost/api/v1/modelos-inspecao/publicados', {
    headers: { cookie: `${ACCESS_COOKIE}=test-token` },
  });

  const response = await GET(request, { params: Promise.resolve({ path: ['modelos-inspecao', 'publicados'] }) });

  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ message: 'Rota indisponível.' });
});

it('encaminha a foto autenticada preservando os bytes e o tipo de imagem', async () => {
  const bytes = new Uint8Array([255, 216, 255, 224, 1, 2, 3]);
  fetchMock.mockResolvedValueOnce(new Response(bytes, { headers: {
    'content-type': 'image/jpeg', 'content-disposition': 'inline; filename="foto.jpg"',
  } }));
  const response = await GET(new NextRequest('http://localhost/api/v1/inspecoes/42/fotos/3/arquivo', {
    headers: { cookie: `${ACCESS_COOKIE}=test-token` },
  }), { params: Promise.resolve({ path: ['inspecoes', '42', 'fotos', '3', 'arquivo'] }) });
  expect(fetchMock.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer test-token');
  expect(response.headers.get('content-type')).toBe('image/jpeg');
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
});

it('não consulta fotos sem sessão autenticada', async () => {
  const response = await GET(new NextRequest('http://localhost/api/v1/inspecoes/42/fotos/3/arquivo'), {
    params: Promise.resolve({ path: ['inspecoes', '42', 'fotos', '3', 'arquivo'] }),
  });
  expect(response.status).toBe(401);
  expect(fetchMock).not.toHaveBeenCalled();
});
