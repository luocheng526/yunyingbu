const { randomUUID } = require('node:crypto');
const { createReadStream } = require('node:fs');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { pipeline } = require('node:stream');

async function prepareMacUpdate({ autoUpdater, file, update }) {
  const prefix = '/' + randomUUID();
  let origin;
  const server = createServer((request, response) => {
    if (request.method !== 'GET' || request.headers.host !== new URL(origin).host) {
      response.writeHead(404).end();
      return;
    }
    if (request.url === prefix + '/feed') {
      const payload = {
        version: update.version,
        url: origin + prefix + '/update.zip',
        size: update.size,
        sha256: update.sha256,
      };
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify({
        currentRelease: update.version,
        releases: [{ version: update.version, updateTo: payload }],
      }));
    } else if (request.url === prefix + '/update.zip') {
      response.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': update.size });
      pipeline(createReadStream(file), response, () => {});
    } else {
      response.writeHead(404).end();
    }
  });

  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = 'http://127.0.0.1:' + server.address().port;
    await new Promise((resolve, reject) => {
      const complete = () => finish();
      const missing = () => finish(new Error('无法准备安装此更新'));
      const failed = error => finish(error);
      const timer = setTimeout(() => finish(new Error('准备安装超时，请重试')), 120_000);
      function finish(error) {
        clearTimeout(timer);
        autoUpdater.off('update-downloaded', complete);
        autoUpdater.off('update-not-available', missing);
        autoUpdater.off('error', failed);
        if (error) reject(error);
        else resolve();
      }
      autoUpdater.once('update-downloaded', complete);
      autoUpdater.once('update-not-available', missing);
      autoUpdater.once('error', failed);
      try {
        autoUpdater.setFeedURL({ url: origin + prefix + '/feed', serverType: 'json' });
        autoUpdater.checkForUpdates();
      } catch (error) {
        finish(error);
      }
    });
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

module.exports = { prepareMacUpdate };
