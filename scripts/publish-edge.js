#!/usr/bin/env node
// Uploads a ZIP to Microsoft Edge Add-ons and sends it for review, through the Edge Add-ons
// API (v1.1). Used by the "Publish to stores" workflow.
//
//   EDGE_PRODUCT_ID=… EDGE_CLIENT_ID=… EDGE_API_KEY=… node scripts/publish-edge.js <zip> [notes]
//
// The product ID, client ID and API key come from Partner Center → Microsoft Edge → Publish API.
const fs = require('fs');

const API = 'https://api.addons.microsoftedge.microsoft.com';

function readConfig(env = process.env) {
    const missing = ['EDGE_PRODUCT_ID', 'EDGE_CLIENT_ID', 'EDGE_API_KEY'].filter(name => !env[name]);
    if (missing.length) {
        throw new Error(`Missing ${missing.join(', ')}. Add them in the repository's Settings → Secrets and variables → Actions.`);
    }
    return { productId: env.EDGE_PRODUCT_ID.trim(), clientId: env.EDGE_CLIENT_ID.trim(), apiKey: env.EDGE_API_KEY.trim() };
}

function headers(config, extra = {}) {
    return { Authorization: `ApiKey ${config.apiKey}`, 'X-ClientID': config.clientId, ...extra };
}

// The API answers 202 with the operation's ID in the Location header.
async function startOperation(response, what) {
    if (response.status !== 202) {
        const body = await response.text().catch(() => '');
        const hint = response.status === 401 || response.status === 403
            ? ' Check EDGE_CLIENT_ID and EDGE_API_KEY (API keys expire; make a new one in Partner Center → Publish API).'
            : response.status === 404 ? ' Check EDGE_PRODUCT_ID (Partner Center → the extension → Product ID).' : '';
        throw new Error(`${what} failed: HTTP ${response.status} ${body.slice(0, 500)}${hint}`);
    }
    const location = response.headers.get('location');
    if (!location) throw new Error(`${what}: the API gave no operation ID`);
    return location.split('/').pop();
}

// Asks for the operation's status until it has finished.
async function waitFor(url, config, what, { fetchImpl, sleep, tries = 60, interval = 5000 }) {
    for (let attempt = 1; attempt <= tries; attempt += 1) {
        const response = await fetchImpl(url, { headers: headers(config) });
        if (!response.ok) throw new Error(`${what}: status check failed with HTTP ${response.status}`);
        const result = await response.json();
        if (result.status === 'Succeeded') return result;
        if (result.status === 'Failed') {
            const details = [result.message, ...(result.errors || []).map(error => error.message)].filter(Boolean).join(' ');
            throw new Error(`${what} failed${result.errorCode ? ` (${result.errorCode})` : ''}: ${details || 'no details'}`);
        }
        await sleep(interval);
    }
    throw new Error(`${what}: still in progress after ${Math.round((tries * interval) / 1000)} s`);
}

async function publish(zipPath, notes, {
    config = readConfig(),
    fetchImpl = fetch,
    sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
    log = console.log,
    interval
} = {}) {
    const zip = fs.readFileSync(zipPath);
    const product = `${API}/v1/products/${encodeURIComponent(config.productId)}`;
    const wait = { fetchImpl, sleep, ...(interval !== undefined ? { interval } : {}) };

    log(`Uploading ${zipPath} (${Math.round(zip.length / 1024)} KB) to Edge Add-ons…`);
    const upload = await startOperation(await fetchImpl(`${product}/submissions/draft/package`, {
        method: 'POST',
        headers: headers(config, { 'Content-Type': 'application/zip' }),
        body: zip
    }), 'Upload');
    await waitFor(`${product}/submissions/draft/package/operations/${upload}`, config, 'Upload', wait);
    log('Uploaded. Sending it for review…');

    const submit = await startOperation(await fetchImpl(`${product}/submissions`, {
        method: 'POST',
        headers: headers(config, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ notes: notes || '' })
    }), 'Submission');
    const result = await waitFor(`${product}/submissions/operations/${submit}`, config, 'Submission', wait);
    log(`Sent for review. ${result.message || ''}`.trim());
    return result;
}

module.exports = { publish, readConfig };

if (require.main === module) {
    const [zipPath, notes] = process.argv.slice(2);
    if (!zipPath) {
        console.error('Usage: node scripts/publish-edge.js <zip> [notes for the reviewers]');
        process.exit(2);
    }
    publish(zipPath, notes).catch(error => {
        console.error(error.message);
        process.exit(1);
    });
}
