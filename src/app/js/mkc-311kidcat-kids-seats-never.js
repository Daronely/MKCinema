
/* 3.1.1 kids seats never see adult add-on catalogs. Cards were already hidden (kidSafe fails closed), but a catalog's
   row title showed while it loaded and its name could appear in catalog lists. On a kids seat, engine.catalogs() now
   keeps only movie and series catalogs from add-ons not marked adult, with no adult word in the add-on or catalog
   name, id or type; fetchCatalog answers nothing for any other. Every place that lists catalogs goes through these. */
const KidCats = {
  BAD: /porn|xxx|nsfw|hentai|erotic|adult|sex|18\s*\+|onlyfans|jav\b|camgirl|nude|playboy/i,
  ok(c) {
    if (!c || !c.addon || !c.addon.manifest) return false;
    const m = c.addon.manifest;
    if (m.behaviorHints && m.behaviorHints.adult) return false;
    if (!/^(movie|series)$/.test(String(c.type || ''))) return false;
    return ![m.id, m.name, c.id, c.name, c.type].some((x) => this.BAD.test(String(x || '')));
  },
  init() {
    try { if (typeof Seats === 'undefined' || !Seats.kids() || typeof engine === 'undefined') return; } catch (e) { return; }
    const cats = engine.catalogs.bind(engine), fetchCat = engine.fetchCatalog.bind(engine);
    engine.catalogs = (o) => cats(o).filter((c) => KidCats.ok(c));
    engine.fetchCatalog = (cat, extra) => (KidCats.ok(cat) ? fetchCat(cat, extra) : Promise.resolve([]));
  },
};
KidCats.init();
