import test from 'node:test';
import assert from 'node:assert/strict';
import { isTeapotCredentials } from '../../../frontend/js/authScreen.js';

test('teapot credentials trigger only for the Easter egg combination', () => {
  assert.equal(isTeapotCredentials('teapot', '418'), true);
  assert.equal(isTeapotCredentials(' TEAPOT ', '418'), true);
  assert.equal(isTeapotCredentials('teapot', '419'), false);
  assert.equal(isTeapotCredentials('other', '418'), false);
});
