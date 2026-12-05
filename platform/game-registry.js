// The same active modules own their page, public assets and room namespace.
export function gameRegistry(modules, options, sharedAssets, sitePaths) {
  const articles = new Map(), pages = new Map(), assets = new Map(sharedAssets), rooms = new Map(), engines = new Map();
  const paths = new Set([...assets.keys(), ...sitePaths]);
  function claim(path) {
    if (paths.has(path) || path.startsWith('/api/') || path.startsWith('/auth/')) throw new Error(`Путь уже занят: ${path}`);
    paths.add(path);
  }

  for (const module of modules) {
    if (![module.id, module.api].every(value => /^[a-z][a-z0-9-]*$/.test(value ?? '')) || module.api === 'me') {
      throw new Error(`Недопустимый идентификатор игры или API: ${module.id}/${module.api}`);
    }
    if (engines.has(module.id) || rooms.has(module.api)) throw new Error(`Игра уже зарегистрирована: ${module.id}/${module.api}`);
    claim(module.path);
    pages.set(module.path, module);
    for (const [path, article] of Object.entries(module.articles ?? {})) {
      claim(path);
      articles.set(path, article);
    }
    for (const asset of module.assets) {
      claim('/' + asset);
      assets.set('/' + asset, new URL(asset, module.publicDir));
    }
    const engine = module.create(options);
    rooms.set(module.api, {module, engine});
    engines.set(module.id, engine);
  }
  return {articles, pages, assets, rooms, engines};
}
