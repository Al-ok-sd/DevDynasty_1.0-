import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { getHealth } from '../../src/controllers/health.controller.js';

const requestHealth = async (readyState) => {
  const originalReadyState = mongoose.connection.readyState;
  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  try {
    mongoose.connection.readyState = readyState;
    await getHealth({}, response, (error) => { throw error; });
  } finally {
    mongoose.connection.readyState = originalReadyState;
  }
  return response;
};

describe('database readiness health endpoint', () => {
  it('reports unavailable when MongoDB is disconnected', async () => {
    const response = await requestHealth(0);
    assert.equal(response.statusCode, 503);
    assert.deepEqual(response.body, {
      success: false,
      message: 'CampusSpace API is unavailable',
      data: { database: 'disconnected' },
    });
  });

  it('reports operational only when MongoDB is connected', async () => {
    const response = await requestHealth(1);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, {
      success: true,
      message: 'CampusSpace API is operational',
      data: { database: 'connected' },
    });
  });
});
