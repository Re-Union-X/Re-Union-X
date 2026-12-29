'use strict';
const http = require('node:http'), assert = require('node:assert/strict');
module.exports = ({ ports, timeout = 2000 }) => {
  function call(path, data, status = 200) {
    return new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port: ports.http, path, agent: false,
        method: data ? 'POST' : 'GET', timeout }, res => {
        let result = '';
        res.on('data', b => { result += b; }).on('end', () => {
          try {
            assert.equal(res.statusCode, status, path);
            resolve(path === '/web/multi' ? result : JSON.parse(result));
          } catch (e) { reject(e); }
        });
      });
      req.on('error', reject).on('timeout', () => req.destroy()).end(data && JSON.stringify(data));
    });
  }
  async function ready() {
    const page = await call('/web/multi');
    const base = page.match(/\/web\/multi\/lobby\/[a-z0-9-]+\//)[0];
    return call(base + 'ready', {});
  }
  return { call, ready, create: () => call('/multi/create', { multiId: 7 }) };
};
