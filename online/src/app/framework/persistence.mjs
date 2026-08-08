const isFunction = value => typeof value === 'function';

export const resolvePersistenceProvider = candidate =>
{
  if ( !candidate || typeof candidate !== 'object' )
    return undefined;
  if ( !isFunction( candidate.load ) && !isFunction( candidate.save ) )
    return undefined;
  return candidate;
}

export const browserPersistenceProvider = () =>
  resolvePersistenceProvider( globalThis.vZomePersistenceProvider );

export const persistenceFileName = name =>
{
  const value = ( name || 'untitled' ) .trim();
  return value .toLowerCase() .endsWith( '.vzome' ) ? value : `${value}.vZome`;
}

export const designNameFromFileName = name =>
{
  const value = ( name || 'untitled' ) .trim();
  return value .toLowerCase() .endsWith( '.vzome' )
    ? value .substring( 0, value.length - 6 )
    : value;
}
