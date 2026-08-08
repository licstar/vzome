import assert from 'node:assert/strict';
import test from 'node:test';

import {
  designNameFromFileName,
  persistenceFileName,
  resolvePersistenceProvider,
} from './persistence.mjs';

test( 'resolvePersistenceProvider accepts load-only and save-only providers', () =>
{
  const loader = { load() {} };
  const saver = { save() {} };
  assert.equal( resolvePersistenceProvider( loader ), loader );
  assert.equal( resolvePersistenceProvider( saver ), saver );
} );

test( 'resolvePersistenceProvider rejects unrelated global values', () =>
{
  assert.equal( resolvePersistenceProvider(), undefined );
  assert.equal( resolvePersistenceProvider( {} ), undefined );
  assert.equal( resolvePersistenceProvider( { load: true } ), undefined );
} );

test( 'persistence names consistently use the vZome extension', () =>
{
  assert.equal( persistenceFileName( 'model' ), 'model.vZome' );
  assert.equal( persistenceFileName( 'model.VZOME' ), 'model.VZOME' );
  assert.equal( designNameFromFileName( 'model.vZome' ), 'model' );
  assert.equal( designNameFromFileName( 'model' ), 'model' );
} );
