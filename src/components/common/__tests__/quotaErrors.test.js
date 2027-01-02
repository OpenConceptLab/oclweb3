import test from 'node:test'
import assert from 'node:assert/strict'
import { loadModule } from '../../../common/__tests__/loadComponent.js'

const { getQuotaError } = loadModule('components/common/quotaErrors')

const REFUSAL = {detail: 'Over the limit.', error_code: 'clone_resources_per_call_limit_reached', limit: 40, requested: 41}

test('a refusal keeps the limit that refused, however the request was made', () => {
  [REFUSAL, {data: REFUSAL}, {response: {data: REFUSAL}}].forEach(value =>
    assert.deepEqual(getQuotaError(value), {meter: 'clone_resources', kind: 'limit', errorCode: REFUSAL.error_code, notice: null, limit: 40})
  )
})

test('anything else is not a limit refusal', () => {
  assert.equal(getQuotaError({error_code: 'validation_error', limit: 40}), null)
  assert.equal(getQuotaError(undefined), null)
})
