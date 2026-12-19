const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { publish, readConfig } = require('../scripts/publish-edge');

const config = { productId: 'prod-1', clientId: 'client-1', apiKey: 'key-1' };

function zipFile() {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'edge-')), 'a.zip');
    fs.writeFileSync(file, 'PK fake');
    return file;
}

function reply(status, body = {}, location) {
    return {
        status,
        ok: status >= 200 && status < 300,
        headers: { get: name => (name === 'location' ? location : null) },
        json: async () => body,
        text: async () => JSON.stringify(body)
    };
}

test('missing secrets are named', () => {
    assert.throws(() => readConfig({ EDGE_PRODUCT_ID: 'x' }), /EDGE_CLIENT_ID, EDGE_API_KEY/);
});

test('uploads the ZIP, waits for it, then sends it for review with the notes', async () => {
    const calls = [];
    let uploadChecks = 0;
    const fetchImpl = async (url, options = {}) => {
        calls.push({ url, method: options.method || 'GET', headers: options.headers, body: options.body });
        if (url.endsWith('/submissions/draft/package')) return reply(202, {}, 'op-upload');
        if (url.endsWith('/draft/package/operations/op-upload')) {
            uploadChecks += 1;
            return reply(200, { status: uploadChecks < 2 ? 'InProgress' : 'Succeeded' });
        }
        if (url.endsWith('/submissions')) return reply(202, {}, 'op-submit');
        if (url.endsWith('/submissions/operations/op-submit')) return reply(200, { status: 'Succeeded', message: 'In review' });
        throw new Error(`unexpected ${url}`);
    };
    const result = await publish(zipFile(), 'Release 9.9.9', { config, fetchImpl, sleep: async () => {}, log: () => {} });
    assert.equal(result.message, 'In review');
    const upload = calls[0];
    assert.equal(upload.url, 'https://api.addons.microsoftedge.microsoft.com/v1/products/prod-1/submissions/draft/package');
    assert.equal(upload.method, 'POST');
    assert.equal(upload.headers.Authorization, 'ApiKey key-1');
    assert.equal(upload.headers['X-ClientID'], 'client-1');
    assert.equal(upload.headers['Content-Type'], 'application/zip');
    assert.equal(uploadChecks, 2);
    const submit = calls.find(call => call.url.endsWith('/submissions') && call.method === 'POST');
    assert.deepEqual(JSON.parse(submit.body), { notes: 'Release 9.9.9' });
});

test('a rejected key and a failed check give clear errors', async () => {
    const denied = async () => reply(401, { message: 'Unauthorized' });
    await assert.rejects(publish(zipFile(), '', { config, fetchImpl: denied, sleep: async () => {}, log: () => {} }), /HTTP 401.*API keys expire/);

    const failing = async url => url.endsWith('/draft/package')
        ? reply(202, {}, 'op')
        : reply(200, { status: 'Failed', errorCode: 'InvalidPackage', errors: [{ message: 'manifest.json is missing' }] });
    await assert.rejects(publish(zipFile(), '', { config, fetchImpl: failing, sleep: async () => {}, log: () => {} }), /InvalidPackage.*manifest.json is missing/);
});
