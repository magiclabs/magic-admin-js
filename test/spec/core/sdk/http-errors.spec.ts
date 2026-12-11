import { Response } from 'node-fetch';
import { Magic, SDKError, ErrorCode } from '../../../../src';
import { fetch } from '../../../../src/utils/fetch';
import { API_KEY } from '../../../lib/constants';

jest.mock('../../../../src/utils/fetch', () => ({ fetch: jest.fn() }));

const fetchMock = jest.mocked(fetch);
const endpoint = 'https://example.com';
const retired = {
  error_code: 'LEGACY_SECRET_KEY_RETIRED',
  detail: 'This secret key has been retired. Roll your secret key in the Magic Dashboard.',
};

beforeEach(() => fetchMock.mockReset());

test.each([
  ['metadata lookup', (sdk: Magic) => sdk.users.getMetadataByIssuer('did:ethr:0x1234')],
  ['logout', (sdk: Magic) => sdk.users.logoutByIssuer('did:ethr:0x1234')],
] as const)('A rejected %s throws instead of appearing successful', async (_name, request) => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(retired), { status: 401 }));

  const error = await request(new Magic(API_KEY, { endpoint })).catch((caught) => caught);

  expect(error).toBeInstanceOf(SDKError);
  expect(error.code).toBe(ErrorCode.ServiceError);
  expect(error.data).toEqual([{ ...retired, status: 401 }]);
});

test('Initialization rejects when the client lookup fails', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ detail: 'MagicClient not found.' }), { status: 401 }));

  await expect(Magic.init(API_KEY, { endpoint })).rejects.toMatchObject({
    code: ErrorCode.ServiceError,
    data: [{ status: 401, detail: 'MagicClient not found.' }],
  });
});

test('Successful metadata still maps the API response to SDK fields', async () => {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ issuer: 'did:ethr:0x1234', public_address: '0x1234' }), { status: 200 }),
  );

  await expect(new Magic(API_KEY, { endpoint }).users.getMetadataByIssuer('did:ethr:0x1234')).resolves.toEqual({
    issuer: 'did:ethr:0x1234',
    publicAddress: '0x1234',
    email: null,
    oauthProvider: null,
    phoneNumber: null,
    username: null,
    wallets: null,
  });
});
