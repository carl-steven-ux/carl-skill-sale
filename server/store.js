'use strict';
/**
 * Maliit na JSON-file database para sa orders. Walang external DB kailangan.
 * Safe sa sabay-sabay na write (serialized queue + atomic rename).
 */
const fs = require('fs');
const path = require('path');
const { PATHS } = require('./config');

function ensure() {
  fs.mkdirSync(PATHS.data, { recursive: true });
  fs.mkdirSync(PATHS.uploads, { recursive: true });
  fs.mkdirSync(PATHS.outbox, { recursive: true });
  if (!fs.existsSync(PATHS.orders)) fs.writeFileSync(PATHS.orders, '[]');
}

let queue = Promise.resolve();
function withLock(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

function readAll() {
  ensure();
  try {
    return JSON.parse(fs.readFileSync(PATHS.orders, 'utf8')) || [];
  } catch (e) {
    return [];
  }
}

function writeAll(list) {
  ensure();
  const tmp = PATHS.orders + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, PATHS.orders);
}

function all() {
  return readAll();
}

function get(id) {
  return readAll().find(o => o.id === id) || null;
}

function findByRef(ref) {
  if (!ref) return null;
  const norm = String(ref).replace(/\s+/g, '').toUpperCase();
  return readAll().find(o => (o.gcashRef || '').replace(/\s+/g, '').toUpperCase() === norm) || null;
}

function create(order) {
  return withLock(() => {
    const list = readAll();
    list.unshift(order);
    writeAll(list);
    return order;
  });
}

function update(id, patch) {
  return withLock(() => {
    const list = readAll();
    const idx = list.findIndex(o => o.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...patch, updatedAt: new Date().toISOString() };
    writeAll(list);
    return list[idx];
  });
}

function findOne(predicate) {
  return readAll().find(predicate) || null;
}

function stats() {
  const list = readAll();
  const by = (s) => list.filter(o => o.status === s).length;
  const revenue = list.filter(o => o.status === 'approved').reduce((a, o) => a + (o.amount || 0), 0);
  return {
    total: list.length,
    pending: by('pending'),
    approved: by('approved'),
    rejected: by('rejected'),
    revenue
  };
}

module.exports = { ensure, all, get, create, update, findOne, findByRef, stats, PATHS };
