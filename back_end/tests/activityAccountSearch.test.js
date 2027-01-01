import test from 'node:test';
import assert from 'node:assert/strict';
import { searchActivityAccounts } from '../services/activityAccountSearch.js';

test('account lookup validates and bounds queries without reading on invalid input', async () => {
  const db = { query: () => assert.fail('Invalid search reached database') };
  for (const query of [{}, { q: '' }, { q: 'a' }, { q: ['aa','bb'] }, { q: 'ab', limit: '999' }, { q: 'a'.repeat(256) }, { q: 'ab\ncd' }]) {
    await assert.rejects(searchActivityAccounts(db,query));
  }
});
test('account lookup escapes literal wildcard prefixes and only returns minimal account fields', async () => {
  let sql, params;
  const db = { query: async (statement, values) => {
    sql=statement; params=values;
    return [Array.from({length:11},(_,i)=>({ id:String(i+1), username:'Fixture', email:'fixture@example.invalid', userType:'guest', user_password:'PRIVATE', stripe_customer_id:'PRIVATE' }))];
  } };
  const result = await searchActivityAccounts(db, { q: '  audit_%!  ' });
  assert.deepEqual(params, ['audit!_!%!!%','audit!_!%!!%','audit_%!','audit_%!']);
  assert.match(sql,/LIMIT 11/);
  assert.ok(!sql.includes('audit_%!'));
  assert.equal(result.accounts.length,10); assert.equal(result.hasMore,true);
  assert.deepEqual(Object.keys(result.accounts[0]),['id','username','email','userType']);
  assert.ok(!JSON.stringify(result).includes('PRIVATE'));
});
