import { Response } from 'node-fetch';
import { fetch } from '../../../../src/utils/fetch';
import { get, post } from '../../../../src/utils/rest';
import { MagicAdminSDKError } from '../../../../src/core/sdk-exceptions';
import { ErrorCode } from '../../../../src/types';
import { API_KEY } from '../../../lib/constants';

jest.mock('../../../../src/utils/fetch', () => ({ fetch: jest.fn() }));

const fetchMock = jest.mocked(fetch);
const URL = 'https://example.com/hello/world';

beforeEach(() => fetchMock.mockReset());

test.each([get, (url: string, key: string) => post(url, key, {})])(
  'Rejects HTTP errors with the API details and authoritative HTTP status',
  async (request) => {
    const body = {
      error_code: 'LEGACY_SECRET_KEY_RETIRED',
      detail: 'Roll your secret key in the Magic Dashboard.',
      status: 200,
    };
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status: 401 }));

    await expect(request(URL, API_KEY)).rejects.toMatchObject({
      code: ErrorCode.ServiceError,
      data: [{ ...body, status: 401 }],
    });
  },
);

test.each([400, 403, 404, 429, 500, 503])('Rejects HTTP %i even with an empty JSON object', async (status) => {
  fetchMock.mockResolvedValue(new Response('{}', { status }));

  await expect(get(URL, API_KEY)).rejects.toMatchObject({
    code: ErrorCode.ServiceError,
    data: [{ status }],
  });
});

test.each(['<html>Bad gateway</html>', ''])(
  'Preserves the HTTP status when an error body is not JSON: %p',
  async (body) => {
    fetchMock.mockResolvedValue(new Response(body, { status: 502, statusText: 'Bad Gateway' }));

    await expect(get(URL, API_KEY)).rejects.toMatchObject({
      code: ErrorCode.ServiceError,
      data: [{ status: 502, detail: 'Bad Gateway' }],
    });
  },
);

test.each(['denied', ['denied'], false, 0, null].map((body) => ({ body })))(
  'Handles a non-object JSON error body: $body',
  async ({ body }) => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status: 403, statusText: 'Forbidden' }));

    await expect(get(URL, API_KEY)).rejects.toMatchObject({
      code: ErrorCode.ServiceError,
      data: [{ status: 403, detail: body ?? 'Forbidden' }],
    });
  },
);

test.each([{}, { error: 'This field does not determine the HTTP status.' }])(
  'Keeps successful JSON responses unchanged: %p',
  async (body) => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));

    await expect(get(URL, API_KEY)).resolves.toEqual(body);
  },
);

test('Wraps a network error once in the existing SDK error type', async () => {
  const cause = new Error('Connection failed');
  fetchMock.mockRejectedValue(cause);

  const error = await get(URL, API_KEY).catch((caught) => caught);

  expect(error).toBeInstanceOf(MagicAdminSDKError);
  expect(error.code).toBe(ErrorCode.ServiceError);
  expect(error.data).toEqual([cause]);
});

test('Still rejects malformed JSON in a successful response', async () => {
  fetchMock.mockResolvedValue(new Response('not json', { status: 200 }));

  await expect(get(URL, API_KEY)).rejects.toMatchObject({
    code: ErrorCode.ServiceError,
    data: [expect.any(Error)],
  });
});
