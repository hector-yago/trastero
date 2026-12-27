'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('el service worker cubre todo lo que publica public/', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'ngsw-config.json'), 'utf8'));
  const patterns = config.assetGroups
    .flatMap((g) => g.resources.files)
    .map((p) => new RegExp('^' + p.replace(/\./g, '\\.').replace(/\*/g, '[^/]*') + '$'));
  for (const file of fs.readdirSync(path.join(root, 'public'))) {
    assert.ok(patterns.some((p) => p.test('/' + file)), `${file} queda fuera de la caché`);
  }
});
